# 示例代码

本页示例全部基于随货工作空间 `~/lings_ws` 的实际话题与接口，可在 RDK X5 板端或同网段 PC 上运行。运行前先进入相机所在的 DDS 域：

```bash
source ~/lings_ws/src/lings_env.sh
```

!!! note "话题名带本机后缀"
    示例统一从环境变量 `LINGS_IP_SUFFIX` 拼出话题名（如 `/StereoNetNode12/stereonet_depth`），单板未设后缀时也能正常工作。手动写死话题名前先执行 `bash ~/lings_ws/src/lings_env.sh --print` 确认。

## 示例清单

| 示例 | 语言 | 说明 | 依赖 |
| --- | --- | --- | --- |
| 1. 订阅深度与点云 | Python | 读取 `stereonet_depth` 与 `stereonet_pointcloud2` | `rclpy`、`numpy` |
| 2. 实时测距 | Python | 取深度图中心区域中位数并平滑 | `rclpy`、`numpy` |
| 3. 简易避障 | Python | 左 / 中 / 右分区取最近距离并分级 | `rclpy`、`numpy` |
| 4. 保存点云 | Python | 订阅点云保存为 PLY | `rclpy`、`open3d` |
| 5. 控制台 HTTP API | Python | 登录、查状态、启停相机 | 标准库 |
| 6. 批量保存结果 | Shell | 用 `ros2 param set` 批量落盘 | ROS 2 CLI |
| 7. 录制数据集 | Shell | `ros2 bag record` 录制双目 + 深度 | ROS 2 CLI |
| 8. C++ 订阅节点 | C++ | 自定义 TROS 节点订阅深度图 | TROS、OpenCV |

## 示例 1：订阅深度图与点云

```python
import os
import numpy as np
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Image, PointCloud2
import sensor_msgs_py.point_cloud2 as pc2

SFX = os.environ.get("LINGS_IP_SUFFIX", "")
NS = f"/StereoNetNode{SFX}"

class DepthViewer(Node):
    def __init__(self):
        super().__init__("depth_viewer")
        self.create_subscription(Image, f"{NS}/stereonet_depth", self.on_depth, 5)
        self.create_subscription(PointCloud2, f"{NS}/stereonet_pointcloud2", self.on_pcd, 5)

    def on_depth(self, msg):
        depth = np.frombuffer(msg.data, dtype=np.uint16).reshape(msg.height, msg.width)
        valid = depth[depth > 0]
        if valid.size:
            print(f"depth {msg.width}x{msg.height} 有效 {valid.size/depth.size*100:.1f}% "
                  f"中位数 {np.median(valid):.0f} mm")

    def on_pcd(self, msg):
        pts = np.array([[p[0], p[1], p[2]] for p in pc2.read_points(
            msg, field_names=("x", "y", "z"), skip_nans=True)])
        print("点云点数:", len(pts))

rclpy.init()
node = DepthViewer()
rclpy.spin(node)
```

## 示例 2：实时测距

对深度图中心 40 × 40 区域取中位数，再对连续 15 帧取中位数抑制抖动：

```python
import os
from collections import deque
import numpy as np
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Image

SFX = os.environ.get("LINGS_IP_SUFFIX", "")
TOPIC = f"/StereoNetNode{SFX}/stereonet_depth"

class Ruler(Node):
    def __init__(self):
        super().__init__("ruler")
        self.hist = deque(maxlen=15)
        self.create_subscription(Image, TOPIC, self.on_depth, 5)

    def on_depth(self, msg):
        depth = np.frombuffer(msg.data, dtype=np.uint16).reshape(msg.height, msg.width)
        h, w = depth.shape
        cx, cy, half = w // 2, h // 2, 20
        patch = depth[cy - half:cy + half, cx - half:cx + half]
        good = patch[(patch > 100) & (patch < 15000)]
        if good.size > 50:
            self.hist.append(float(np.median(good)))
        if self.hist:
            z = float(np.median(self.hist))
            print(f"中心距离: {z/1000:.3f} m")

rclpy.init()
rclpy.spin(Ruler())
```

!!! tip "为什么用中位数而不是均值"
    深度图存在离群点，均值会被少量错误匹配拉偏。取区域中位数，再对连续多帧取中位数，可以得到稳定的读数。

## 示例 3：简易避障

将深度图分成左 / 中 / 右三块，输出每块最近距离并分级：

```python
import os
import numpy as np
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import Image

SFX = os.environ.get("LINGS_IP_SUFFIX", "")
TOPIC = f"/StereoNetNode{SFX}/stereonet_depth"
WARN, STOP = 800, 400          # mm

class Avoid(Node):
    def __init__(self):
        super().__init__("avoid")
        self.create_subscription(Image, TOPIC, self.on_depth, 5)

    @staticmethod
    def zone_min(depth, x0, x1):
        roi = depth[:, x0:x1]
        valid = roi[(roi > 100) & (roi < 8000)]
        return float(np.percentile(valid, 5)) if valid.size > 100 else float("inf")

    def on_depth(self, msg):
        depth = np.frombuffer(msg.data, dtype=np.uint16).reshape(msg.height, msg.width)
        h, w = depth.shape
        zones = {
            "left":  self.zone_min(depth, 0, w // 3),
            "mid":   self.zone_min(depth, w // 3, 2 * w // 3),
            "right": self.zone_min(depth, 2 * w // 3, w),
        }
        nearest = min(zones.values())
        cmd = "STOP" if nearest < STOP else ("SLOW" if nearest < WARN else "GO")
        print({k: (f"{v/1000:.2f}m" if v != float("inf") else "inf")
               for k, v in zones.items()}, "->", cmd)

rclpy.init()
rclpy.spin(Avoid())
```

| 距离 | 动作 | 说明 |
| --- | --- | --- |
| < 0.4 m | STOP | 立即停车 |
| 0.4 ~ 0.8 m | WARN → SLOW | 降速 30 % |
| > 0.8 m | GO | 正常行驶 |

!!! warning "避障阈值需按机体验证"
    上表为参考值。实际阈值应结合机身尺寸、制动距离与地面摩擦实测确定，**不可直接用于载人设备**。

## 示例 4：保存点云为 PLY

```python
import os
import numpy as np
import open3d as o3d
import rclpy
from rclpy.node import Node
from sensor_msgs.msg import PointCloud2
import sensor_msgs_py.point_cloud2 as pc2

SFX = os.environ.get("LINGS_IP_SUFFIX", "")
TOPIC = f"/StereoNetNode{SFX}/stereonet_pointcloud2"

class Saver(Node):
    def __init__(self):
        super().__init__("ply_saver")
        self.done = False
        self.create_subscription(PointCloud2, TOPIC, self.cb, 10)

    def cb(self, msg):
        if self.done:
            return
        pts = np.array([[p[0], p[1], p[2]] for p in pc2.read_points(
            msg, field_names=("x", "y", "z"), skip_nans=True)])
        pcd = o3d.geometry.PointCloud()
        pcd.points = o3d.utility.Vector3dVector(pts)
        o3d.io.write_point_cloud("cloud.ply", pcd)
        print("已保存 cloud.ply，点数:", len(pts))
        self.done = True

rclpy.init()
node = Saver()
while rclpy.ok() and not node.done:
    rclpy.spin_once(node, timeout_sec=0.1)
rclpy.shutdown()
```

点云裁剪、降采样与体积测量代码见 [深度感知与点云](depth.md#三点云)。

## 示例 5：调用控制台 HTTP API

不经过网页也能脚本化启停相机、读取状态：

```python
import json, urllib.request

BASE = "http://192.168.0.12"          # 改成板子 IP
PASSWORD = "root"                      # 改成实际密码

def api(path, data=None, token=None):
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    body = json.dumps(data).encode() if data is not None else None
    req = urllib.request.Request(BASE + path, data=body, headers=headers,
                                 method="POST" if data is not None else "GET")
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.loads(resp.read())

token = api("/api/login", {"password": PASSWORD})["token"]
print("状态:", api("/api/status", token=token)["state"])
print("启动项:", [o["id"] for o in api("/api/options", token=token)["options"]])

# 切到 640x352 启动项
print(api("/api/start", {"id": "imx219_640x352"}, token=token)["msg"])

# 热切换图像增强
print(api("/api/enhance", {"on": False}, token=token)["msg"])

# 停止相机
print(api("/api/stop", {}, token=token)["msg"])
```

完整接口清单见 [API 参考 · 控制台 HTTP API](api.md#控制台-http-api)。

## 示例 6：批量保存结果

StereoNet 节点支持运行期修改保存参数（输出目录默认 `./result`，相对启动目录）：

```bash
source ~/lings_ws/src/lings_env.sh
NODE=/StereoNetNode${LINGS_IP_SUFFIX}

ros2 param set $NODE save_dir ./online_batch
ros2 param set $NODE save_total 10
ros2 param set $NODE save_freq 1
ros2 param set $NODE save_stereo_flag true
ros2 param set $NODE save_depth_flag true
ros2 param set $NODE save_disp_flag true
ros2 param set $NODE save_visual_flag true
ros2 param set $NODE save_result_flag true
```

保存完成后记得关掉：`ros2 param set $NODE save_result_flag false`。各输出开关说明见 [时间同步与诊断 · 保存与回放](diagnostics.md#保存与回放)。

## 示例 7：录制数据集

用于具身智能 / 多传感器融合数据采集，用 `ros2 bag record` 统一时间戳录制：

```bash
source ~/lings_ws/src/lings_env.sh
SFX=${LINGS_IP_SUFFIX}
NS=/StereoNetNode${SFX}

ros2 bag record -o dataset_001 \
  /image_combine_raw${SFX} \
  $NS/stereonet_depth \
  $NS/stereonet_pointcloud2 \
  $NS/stereonet_visual \
  --max-cache-size 100000000
```

回放：

```bash
ros2 bag play dataset_001
```

!!! tip "采集建议"
    - 长时间录制注意 SD 卡写入速度，建议用 U3 / V30 以上卡或外接 SSD
    - 需要原图对时，可从 `/image_combine_raw` 按上下半幅拆出左右目（`vertical` 拼接），或另录 `/sub_image_left_raw<后缀>`、`/sub_image_right_raw<后缀>`
    - 多传感器融合时建议同时录制 IMU / 激光雷达话题，并保证板端时钟同步

## 示例 8：C++ 订阅节点

```cpp
#include <rclcpp/rclcpp.hpp>
#include <sensor_msgs/msg/image.hpp>
#include <opencv2/opencv.hpp>

class DepthSub : public rclcpp::Node {
 public:
  DepthSub() : Node("depth_sub") {
    std::string sfx = std::getenv("LINGS_IP_SUFFIX") ? std::getenv("LINGS_IP_SUFFIX") : "";
    std::string topic = "/StereoNetNode" + sfx + "/stereonet_depth";
    sub_ = create_subscription<sensor_msgs::msg::Image>(
        topic, 5, std::bind(&DepthSub::onDepth, this, std::placeholders::_1));
  }

 private:
  void onDepth(const sensor_msgs::msg::Image::SharedPtr msg) {
    cv::Mat depth(msg->height, msg->width, CV_16UC1,
                  const_cast<uint8_t*>(msg->data.data()));
    double min_v, max_v;
    cv::minMaxLoc(depth, &min_v, &max_v);
    RCLCPP_INFO(get_logger(), "depth %ux%u max=%0.f mm",
                msg->width, msg->height, max_v);
  }
  rclcpp::Subscription<sensor_msgs::msg::Image>::SharedPtr sub_;
};

int main(int argc, char** argv) {
  rclcpp::init(argc, argv);
  rclcpp::spin(std::make_shared<DepthSub>());
  rclcpp::shutdown();
  return 0;
}
```

编译时在 `CMakeLists.txt` 中链接 `rclcpp`、`sensor_msgs` 与 OpenCV，`colcon build` 后 `source install/setup.bash` 再运行。

## 常见报错

| 报错 | 原因 | 处理 |
| --- | --- | --- |
| 订阅不到任何消息 | 未 source `lings_env.sh`，DDS 域或话题后缀不一致 | `source ~/lings_ws/src/lings_env.sh` 后重跑 |
| 话题存在但 `hz` 为 0 | `mipi_cam` 认为订阅者为 0，或相机未启动 | 先确认控制台启动项运行中，再跑 `diag_stereo.sh` |
| 深度全 0 | 标定文件未加载 / 启动项选错 | 检查启动脚本 `stereo_calib_file_path` 与日志 |
| 点云数量为 0 | 深度裁剪范围过滤掉全部点 | 调整 `pointcloud_depth_max`、`pointcloud_height_min/max` |
| HTTP 401 | token 过期或未带 `Authorization` 头 | 重新登录拿 token |
| HTTP 请求超时 | 切换启动项要等旧进程退出 | 把客户端超时设大（nginx 为 180 s） |
