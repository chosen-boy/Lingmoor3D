# 深度感知与点云

灵眸 S80 的深度能力由两部分组成：**相机提供严格同步的双目图像**，**RDK X5 的 BPU 运行双目匹配网络**。本页介绍数据链路、参数调优与常见问题处理。

## 数据链路

![灵眸双目相机系统框图](assets/images/system-arch.svg){ .doc-figure }

```
左目 SC132GS ─┐                        ┌─→ /image_left_raw   ─┐
              ├─ MIPI CSI-2 (4-lane) ──┤                      ├─→ 双目匹配(BPU) ─→ 深度图 ─→ 点云
右目 SC132GS ─┘         ↓              └─→ /image_right_raw  ─┘         ↑
                   RDK X5 ISP                                     标定文件 stereo_calib.yaml
                        ↓
                   IMU (选配) ─→ /imu/data ──────────────────→ VIO / SLAM 融合
```

| 环节 | 载体 | 说明 |
| --- | --- | --- |
| 图像采集 | `mipi_cam` 节点 | 单连接器双路，硬件同步曝光 |
| 极线校正 | ISP / VPAC | 使用标定文件中的 R1、P1 |
| 双目匹配 | BPU（`hobot_stereonet`） | 输出视差图，1280 × 1080 约 30 fps |
| 深度换算 | 后处理 | Z = f · B / d，单位 mm |
| 点云生成 | 后处理 | 由 Q 矩阵反投影 |

## 一、启动深度节点

```bash
# 终端 1：双目采集
source /opt/tros/humble/setup.bash
ros2 launch mipi_cam mipi_cam.launch.py \
  mipi_image_width:=1280 \
  mipi_image_height:=1080 \
  mipi_dual_channel:=True \
  mipi_framerate:=30

# 终端 2：深度估计
ros2 launch hobot_stereonet hobot_stereonet.launch.py \
  stereo_calib_file:=/opt/lingmou/calib/stereo_calib.yaml
```

### 主要话题

| 话题 | 类型 | 说明 |
| --- | --- | --- |
| `/image_left_raw` | `sensor_msgs/Image` | 左目原始图（bayer/raw） |
| `/image_right_raw` | `sensor_msgs/Image` | 右目原始图 |
| `/image_left_rect` | `sensor_msgs/Image` | 左目极线校正后图像 |
| `/StereoNetNode/stereonet_depth` | `sensor_msgs/Image` | 深度图，`16UC1`，单位 mm |
| `/StereoNetNode/stereonet_pointcloud2` | `sensor_msgs/PointCloud2` | 点云，单位 m |
| `/StereoNetNode/stereonet_confidence` | `sensor_msgs/Image` | 置信度图（0~255） |
| `/imu/data` | `sensor_msgs/Imu` | IMU（选配） |

### 可视化

```bash
# 板端直接看（需接 HDMI）
ros2 run rqt_image_view rqt_image_view /StereoNetNode/stereonet_depth

# PC 端 rviz2：Fixed Frame 设为 camera_link，
# 添加 Image 显示深度图，添加 PointCloud2 显示点云
```

## 二、深度参数调优

| 参数 | 默认值 | 作用 | 调优建议 |
| --- | --- | --- | --- |
| `min_disparity` | 0 | 最小视差 | 近距离场景保持 0 |
| `num_disparities` | 256 | 视差搜索范围 | 决定最近测距：Z<sub>min</sub> = f·B/256 ≈ 0.18 m |
| `block_size` | 5 | 匹配窗口 | 纹理弱 → 调到 9~11；细节多 → 保持 3~5 |
| `uniqueness_ratio` | 10 | 唯一性约束 | 空洞多 → 降到 5；噪点多 → 升到 15 |
| `speckle_window` | 100 | 斑点滤除窗口 | 噪点密集时增大到 200 |
| `confidence_thresh` | 0 | 置信度阈值 | 只保留高置信区域可设为 100 |
| `lr_check` | true | 左右一致性检查 | 遮挡边缘伪影多时保持开启 |

!!! tip "精度与空洞的取舍"
    双目深度天然存在**遮挡区空洞**（左目可见、右目被挡）。对避障等实时任务，建议用形态学闭运算 + 中值滤波填补小空洞，而不是一味降低 `uniqueness_ratio`。

### 深度后处理示例

```python
import cv2, numpy as np

depth = cv2.imread("depth.png", cv2.IMREAD_UNCHANGED).astype(np.float32)  # mm
invalid = (depth <= 0) | (depth > 15000)

# 1. 中值滤波去椒盐噪声
depth = cv2.medianBlur(depth.astype(np.uint16), 5).astype(np.float32)

# 2. 闭运算填补小空洞
k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
depth = cv2.morphologyEx(depth, cv2.MORPH_CLOSE, k)

# 3. 统计有效区域
valid_ratio = (depth > 0).mean() * 100
print(f"有效像素占比: {valid_ratio:.1f}%")
print(f"深度中位数  : {np.median(depth[depth>0]):.1f} mm")
```

## 三、点云

### 订阅并保存为 PLY

```python
import rclpy, numpy as np, open3d as o3d
from rclpy.node import Node
from sensor_msgs.msg import PointCloud2
import sensor_msgs_py.point_cloud2 as pc2

class Saver(Node):
    def __init__(self):
        super().__init__("ply_saver")
        self.done = False
        self.create_subscription(
            PointCloud2, "/StereoNetNode/stereonet_pointcloud2", self.cb, 10)

    def cb(self, msg):
        if self.done:
            return
        pts = np.array([[p[0], p[1], p[2]] for p in pc2.read_points(
            msg, field_names=("x", "y", "z"), skip_nans=True)])
        print("点数:", len(pts))
        pcd = o3d.geometry.PointCloud()
        pcd.points = o3d.utility.Vector3dVector(pts)
        o3d.io.write_point_cloud("cloud.ply", pcd)
        self.done = True

rclpy.init()
n = Saver()
while rclpy.ok() and not n.done:
    rclpy.spin_once(n, timeout_sec=0.1)
rclpy.shutdown()
```

### 点云裁剪与降采样

```python
import open3d as o3d

pcd = o3d.io.read_point_cloud("cloud.ply")
# 只保留 0.2 ~ 5 m 内的点
bbox = o3d.geometry.AxisAlignedBoundingBox(
    (-5, -5, 0.2), (5, 5, 5))
pcd = pcd.crop(bbox)
# 体素降采样，1 cm
pcd = pcd.voxel_down_sample(voxel_size=0.01)
o3d.io.write_point_cloud("cloud_filtered.ply", pcd)
print(pcd)
```

## 四、同步采集

### 方案 A：硬件外触发（推荐）

由 RDK X5 输出 30 Hz 方波到相机 `TRIG_IN`，相机进入从模式，左右目在同一触发沿曝光：

```bash
# 使用 SDK 配置为从模式
lm_config --trigger slave --fps 30 --pulse-width 100
```

### 方案 B：ROS 2 时间同步

```python
import message_filters
from sensor_msgs.msg import Image

sub_l = message_filters.Subscriber(self, Image, "/image_left_raw")
sub_r = message_filters.Subscriber(self, Image, "/image_right_raw")
sync = message_filters.ApproximateTimeSynchronizer(
    [sub_l, sub_r], queue_size=10, slop=0.005)   # 允许 5 ms 偏差
sync.registerCallback(self.pair_cb)
```

### 方案 C：与 IMU / 激光雷达联合

使用 `ros2 bag record` 统一录制，靠时间戳离线对齐：

```bash
ros2 bag record -o dataset_001 \
  /image_left_raw /image_right_raw /imu/data /scan \
  --max-cache-size 100000000
```

!!! warning "时间戳来源"
    多传感器同步的关键是**同一时钟源**。建议板端启用 PTP/NTP 同步，并确认相机驱动使用硬件时间戳（`V4L2_BUF_FLAG_TIMESTAMP_MONOTONIC`），否则时间戳会有数毫秒抖动。

## 五、精度影响因素

| 因素 | 影响 | 缓解方法 |
| --- | --- | --- |
| 标定误差 | 系统性偏差，深度整体缩放 | 高质量标定，重投影 < 0.3 px |
| 基线越长越准 | δZ ∝ 1/B | 80 mm 已属中等基线，远距离可换长基线型号 |
| 纹理缺失 | 大面积空洞 | 增加环境光、投射纹理光、使用 IR 版本 + 红外补光 |
| 强光/逆光 | 过曝导致匹配失败 | 降低曝光、加遮光罩、使用 HDR 模式 |
| 温度漂移 | 长时间工作后精度下降 | 预热 10 分钟后再标定/使用，避免剧烈温变 |
| 镜头脏污 | 局部模糊，深度错误 | 定期用无水乙醇 + 镜头纸清洁 |
| 同步误差 | 运动物体深度失真 | 使用硬件触发，或提高帧率减少位移 |

## 六、性能参考

| 分辨率 | 深度帧率 | BPU 占用 | 内存占用 |
| --- | --- | --- | --- |
| 1280 × 1080 | 30 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |
| 1280 × 720 | 60 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |
| 640 × 480 | 120 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |

可用 `hrut_somstatus` 查看实时 BPU / CPU / 内存占用：

```bash
hrut_somstatus -n 10 -d 1
```
