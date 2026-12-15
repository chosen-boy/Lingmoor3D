# 示例代码

所有示例随 SDK 一起分发，源码位于 `lingmou-sdk/examples/`。运行前请先完成 [相机标定](calibration.md)，确保 `/opt/lingmou/calib/stereo_calib.yaml` 存在。

!!! note "分辨率说明"
    示例按 SC132GS 的 `1280×1080` 编写。使用默认 **IMX219** 时，请把代码里的 `width=1280, height=1080` 改为 `1920×1080`（或 `3280×2464`），并同步重新标定。

## 示例清单

| 目录 | 语言 | 说明 | 依赖 |
| --- | --- | --- | --- |
| `01_preview` | Python | 左右目实时预览 | OpenCV |
| `02_capture_pair` | Python | 保存一对同步双目图像 | OpenCV |
| `03_distance` | Python | 画面中心 / 指定点测距 | OpenCV, NumPy |
| `04_obstacle` | Python | 最近障碍物检测与分级告警 | OpenCV, NumPy |
| `05_pointcloud` | Python | 点云生成与 PLY 保存 | Open3D |
| `06_volume` | Python | 基于点云的包围盒体积测量 | Open3D |
| `07_dataset` | Python | 双目 + IMU 数据采集（具身智能数据集） | OpenCV, NumPy |
| `08_ros2_node` | C++ | TROS 节点：发布深度图与点云 | TROS, OpenCV |
| `09_trigger` | C | 外触发主从模式配置 | SDK |

## 示例 3：实时测距

对画面中心 40 × 40 区域取深度中位数，叠加显示在画面上：

```python
import cv2, time
from collections import deque

def open_cam(dev):
    return cv2.VideoCapture(
        f"v4l2src device={dev} io-mode=dmabuf ! "
        "video/x-raw,width=1280,height=1080,framerate=30/1 ! "
        "videoconvert ! appsink", cv2.CAP_GSTREAMER)

left, right = open_cam("/dev/video0"), open_cam("/dev/video2")
time.sleep(1.5)

import numpy as np
calib = np.load("stereo_calib.npz")
K1, D1, K2, D2, R, T = (calib[k] for k in ("K1", "D1", "K2", "D2", "R", "T"))
h, w = 1080, 1280
R1, R2, P1, P2, Q, _, _ = cv2.stereoRectify(K1, D1, K2, D2, (w, h), R, T, alpha=0)
m1 = cv2.initUndistortRectifyMap(K1, D1, R1, P1, (w, h), cv2.CV_16SC2)
m2 = cv2.initUndistortRectifyMap(K2, D2, R2, P2, (w, h), cv2.CV_16SC2)

sgbm = cv2.StereoSGBM_create(
    minDisparity=0, numDisparities=256, blockSize=5,
    P1=200, P2=800, disp12MaxDiff=1, uniquenessRatio=10,
    speckleWindowSize=100, speckleRange=2, preFilterCap=63)

f_px, baseline = P1[0, 0], abs(T[0][0])
hist = deque(maxlen=15)                       # 滑动中值，抑制抖动

while True:
    ok1, fl = left.read()
    ok2, fr = right.read()
    if not (ok1 and ok2):
        break

    rl = cv2.remap(fl, *m1, cv2.INTER_LINEAR)
    rr = cv2.remap(fr, *m2, cv2.INTER_LINEAR)
    disp = sgbm.compute(rl, rr).astype(np.float32) / 16.0

    # 中心区域
    cx, cy, half = w // 2, h // 2, 20
    patch = disp[cy - half:cy + half, cx - half:cx + half]
    good = patch[patch > 0]
    if good.size > 50:
        d = float(np.median(good))
        z_mm = f_px * baseline / d
        hist.append(z_mm)

    if hist:
        z = float(np.median(hist))
        txt = f"{z/1000:.3f} m"
        color = (0, 0, 255) if z < 500 else (0, 200, 0)
        cv2.rectangle(rl, (cx - half, cy - half), (cx + half, cy + half), color, 2)
        cv2.putText(rl, txt, (cx - 60, cy - 30),
                    cv2.FONT_HERSHEY_SIMPLEX, 1.0, color, 2)

    cv2.imshow("distance", rl)
    if cv2.waitKey(1) == 27:
        break

left.release(); right.release(); cv2.destroyAllWindows()
```

!!! tip "为什么用中位数而不是均值"
    视差图存在离群点，均值会被少量错误匹配拉偏。取 40 × 40 区域的中位数，再对连续 15 帧取中位数，可以得到亚毫米级稳定的读数。

## 示例 4：简易避障

将画面分成左 / 中 / 右三块，输出每块最近距离并分级：

```python
import cv2, numpy as np, time

# 复用示例 3 的相机与校正代码，此处省略初始化 ...

WARN, STOP = 800, 400        # mm

def zone_min(depth_map, x0, x1):
    roi = depth_map[:, x0:x1]
    valid = roi[(roi > 100) & (roi < 8000)]
    return float(np.percentile(valid, 5)) if valid.size > 100 else float("inf")

while True:
    # ... 取帧、校正、算视差 ...
    depth = np.zeros_like(disp)
    v = disp > 0
    depth[v] = f_px * baseline / disp[v]

    zones = {
        "left":  zone_min(depth, 0, w // 3),
        "mid":   zone_min(depth, w // 3, 2 * w // 3),
        "right": zone_min(depth, 2 * w // 3, w),
    }
    nearest = min(zones.values())

    if nearest < STOP:
        cmd = "STOP"
    elif nearest < WARN:
        cmd = "SLOW"
    else:
        cmd = "GO"
    print({k: f"{v/1000:.2f}m" for k, v in zones.items()}, "->", cmd)
```

| 距离 | 动作 | 说明 |
| --- | --- | --- |
| < 0.4 m | STOP | 立即停车 |
| 0.4 ~ 0.8 m | SLOW | 降速 30 % |
| > 0.8 m | GO | 正常行驶 |

!!! warning "避障阈值需按机体验证"
    上表为参考值。实际阈值应结合机身尺寸、制动距离与地面摩擦实测确定，**不可直接用于载人设备**。

## 示例 6：体积测量

```python
import open3d as o3d, numpy as np

pcd = o3d.io.read_point_cloud("cloud.ply")

# 1. 裁剪到托盘范围（按现场调整）
pcd = pcd.crop(o3d.geometry.AxisAlignedBoundingBox(
    (-0.4, -0.4, 0.3), (0.4, 0.4, 1.2)))

# 2. 去除托盘平面（RANSAC）
plane, inliers = pcd.segment_plane(
    distance_threshold=0.005, ransac_n=3, num_iterations=1000)
obj = pcd.select_by_index(inliers, invert=True)

# 3. 聚类去噪
obj, _ = obj.remove_statistical_outlier(nb_neighbors=20, std_ratio=2.0)

# 4. 计算包围盒
aabb = obj.get_axis_aligned_bounding_box()
extent = aabb.get_extent() * 100          # cm
volume = extent[0] * extent[1] * extent[2]

print(f"尺寸: {extent[0]:.1f} × {extent[1]:.1f} × {extent[2]:.1f} cm")
print(f"包围盒体积: {volume:.0f} cm³")
o3d.visualization.draw_geometries([obj, aabb])
```

!!! note "精度预期"
    体积测量误差主要来自点云稀疏与遮挡面缺失。对规则纸箱类物体，1 m 距离下尺寸误差约 ±5 mm，体积误差约 ±3 %。精密计量场景建议增加侧面相机或使用结构光。

## 示例 7：数据集采集

用于具身智能 / VLA 训练数据的双目 + IMU 同步采集：

```python
import cv2, os, time, json, numpy as np

ROOT = "datasets/session_001"
os.makedirs(f"{ROOT}/left", exist_ok=True)
os.makedirs(f"{ROOT}/right", exist_ok=True)

# ... 相机初始化（略）...

meta = {"fps": 15, "width": 1280, "height": 1080,
        "baseline_mm": 80.0, "calib": "stereo_calib.yaml", "frames": []}

idx, t0 = 0, time.time()
while idx < 1500:                              # 100 秒 @ 15 fps
    ok1, fl = left.read()
    ok2, fr = right.read()
    if not (ok1 and ok2):
        continue
    ts = time.time() - t0
    cv2.imwrite(f"{ROOT}/left/{idx:06d}.png", fl)
    cv2.imwrite(f"{ROOT}/right/{idx:06d}.png", fr)
    meta["frames"].append({"idx": idx, "t": round(ts, 4)})
    idx += 1
    time.sleep(max(0, idx / 15.0 - (time.time() - t0)))

with open(f"{ROOT}/meta.json", "w") as f:
    json.dump(meta, f, indent=2)
print("采集完成:", idx, "帧")
```

!!! tip "采集建议"
    - 优先用 **PNG** 保存（无损），避免 JPEG 压缩破坏视差匹配
    - 每段数据配一段动作标注（`actions.json`），便于后续训练
    - 长时间采集注意 SD 卡写入速度，建议用 U3 / V30 以上卡或外接 SSD

## 示例 8：TROS 节点（C++）

```cpp
#include <rclcpp/rclcpp.hpp>
#include <sensor_msgs/msg/image.hpp>
#include <opencv2/opencv.hpp>
#include "lingmou/camera.hpp"

class DepthNode : public rclcpp::Node {
 public:
  DepthNode() : Node("lingmou_depth") {
    pub_ = create_publisher<sensor_msgs::msg::Image>(
        "/lingmou/depth", 10);
    cam_.open(lingmou::CameraConfig{1280, 1080, 30});
    timer_ = create_wall_timer(std::chrono::milliseconds(33),
                               std::bind(&DepthNode::tick, this));
  }

 private:
  void tick() {
    lingmou::FramePair pair;
    if (!cam_.grab(pair)) return;

    cv::Mat depth = lingmou::compute_depth(pair, cam_.calib());
    auto msg = cv_bridge_like(depth);          // 按项目实际转换
    pub_->publish(msg);
  }

  lingmou::Camera cam_;
  rclcpp::Publisher<sensor_msgs::msg::Image>::SharedPtr pub_;
  rclcpp::TimerBase::SharedPtr timer_;
};

int main(int argc, char** argv) {
  rclcpp::init(argc, argv);
  rclcpp::spin(std::make_shared<DepthNode>());
  rclcpp::shutdown();
  return 0;
}
```

完整工程（含 `CMakeLists.txt` 与 `package.xml`）见 `examples/08_ros2_node/`。

## 编译与运行

```bash
cd lingmou-sdk/examples
python3 03_distance.py

# C++ 示例
cd 08_ros2_node
colcon build --packages-select lingmou_depth
source install/setup.bash
ros2 run lingmou_depth depth_node
```

## 常见报错

| 报错 | 原因 | 处理 |
| --- | --- | --- |
| `cv2.error: CAP_GSTREAMER` | 未装 gstreamer 插件 | `sudo apt install gstreamer1.0-plugins-good` |
| `无法打开 /dev/video2` | 节点号变化 | `v4l2-ctl --list-devices` 重新确认 |
| `AssertionError: 取帧失败` | 相机被其他进程占用 | `fuser -k /dev/video0` |
| 深度全 0 | 标定文件未加载 | 检查 `LM_CALIB_FILE` 与文件路径 |
| 点云数量为 0 | `skip_nans` 过滤掉全部点 | 检查视差范围是否覆盖实际距离 |
