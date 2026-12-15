# 深度感知与点云

灵眸 3D 的深度能力由两部分组成：**相机驱动提供双目图像**，**RDK X5 的 BPU 运行 StereoNet 双目匹配网络**。本页介绍数据链路、参数调优、点云导出与同步采集。

## 数据链路

![灵眸双目相机系统框图](assets/images/system-arch.svg){ .doc-figure }

```
IMX219 / SC132GS ×2 ──MIPI CSI-2──→ mipi_cam 驱动
                                      │  /image_combine_raw<后缀>（上下拼接）
                                      ▼
                              StereoNet（BPU 推理）
                                      │
        ┌───────────────┬─────────────┼──────────────┬───────────────┐
        ▼               ▼             ▼              ▼               ▼
 stereonet_depth  stereonet_pointcloud2  stereonet_visual  rectify_*  origin_*
```

| 环节 | 载体 | 说明 |
| --- | --- | --- |
| 图像采集 | `mipi_cam` 节点（本仓库修改版） | 双目采集、软件时间同步、子码流、图像增强 |
| 深度推理 | `hobot_stereonet`（`StereoNetNode<后缀>`） | 输出深度图、点云、可视化与校正图 |
| 网页预览 | `hobot_codec` + `websocket` | 8000 端口实时画面，4 路通道 |
| 点云查看 | `pointcloud_web_viewer` | 8081 端口 WebGL 点云 |

## 一、启动深度节点

推荐在 [网页控制台](web-console.md) 的「启动项」里直接启动，默认项 `imx219_1280_704_plus` 已包含完整链路。手动启动：

```bash
cd ~/lings_ws
source /opt/tros/humble/setup.bash

# 先停掉控制台里的相机，避免抢占 MIPI 通道
bash src/run_stereo_imx219_1280_704_plus_raw.sh
```

该脚本等价于调用：

```bash
ros2 launch hobot_stereonet stereonet_model_web_visual_v2.4_int16_1280_704.launch.py \
  stereo_node_name:=$LINGS_STEREO_NODE_NAME \
  stereo_image_topic:=$LINGS_STEREO_IMAGE_TOPIC \
  calib_method:=custom \
  stereo_calib_file_path:=/home/sunrise/lings_ws/src/hobot_mipi_cam/config/x5/imx219_1280x704_stereonet.yaml
```

### 主要话题

话题名带本机后缀（`StereoNetNode<后缀>`、`/image_combine_raw<后缀>`），先 `source ~/lings_ws/src/lings_env.sh` 再查看：

| 话题 | 类型 | 说明 |
| --- | --- | --- |
| `/image_combine_raw<后缀>` | `sensor_msgs/Image` | 双目上下拼接图，StereoNet 输入 |
| `/sub_image_left_raw<后缀>`、`/sub_image_right_raw<后缀>` | `sensor_msgs/Image` | 子码流左右眼 1632 × 1232 @ 10 fps |
| `/StereoNetNode<后缀>/stereonet_depth` | `sensor_msgs/Image`（`16UC1`） | 深度图，单位 mm |
| `/StereoNetNode<后缀>/stereonet_pointcloud2` | `sensor_msgs/PointCloud2` | 点云，单位 m |
| `/StereoNetNode<后缀>/stereonet_visual` | `sensor_msgs/Image` | 深度伪彩可视化 |
| `/StereoNetNode<后缀>/rectify_left_image`、`rectify_right_image` | `sensor_msgs/Image` | 极线校正后的左右图 |
| `/StereoNetNode<后缀>/origin_left_image`、`origin_right_image` | `sensor_msgs/Image` | 主码流拆出的左右眼 1280 × 704 |

```bash
source ~/lings_ws/src/lings_env.sh
NS=/StereoNetNode${LINGS_IP_SUFFIX}

ros2 topic hz $NS/stereonet_depth
ros2 topic echo $NS/stereonet_depth --once | head -20
```

### 可视化

| 方式 | 地址 / 命令 | 说明 |
| --- | --- | --- |
| 网页预览 | `http://<板子IP>:8000/` | 深度伪彩、点云、4 路原图，左上角选路数 4 |
| 点云查看器 | `http://<板子IP>:8081/` | 控制台「附加服务」启停 |
| 板端 rqt | `ros2 run rqt_image_view rqt_image_view` | 需接 HDMI |
| PC 端 rviz2 | Fixed Frame 设 `camera_link` | 订阅 `stereonet_pointcloud2` |

## 二、深度参数调优

参数在启动脚本里以 `--参数名 值` 覆盖，或启动后用 `ros2 param set` 运行时修改：

| 参数 | 默认值 | 作用 | 调优建议 |
| --- | --- | --- | --- |
| `uncertainty_th` | `-0.10` | 置信度阈值 | 噪点多调高，空洞多调低 |
| `render_max_disp` | `80` | 可视化最大视差 | 只影响显示，不影响深度数值 |
| `speckle_filter_enable` | `False` | 斑点滤波开关 | 噪点密集时开启 |
| `max_speckle_size` | `100` | 斑点最大连通面积 | 噪点块大时增大 |
| `max_disp_diff` | `1.0` | 斑点内最大视差差 | 默认即可 |
| `pointcloud_height_min` / `max` | `-5.0` / `5.0` | 点云高度裁剪（m） | 按安装高度调整 |
| `pointcloud_depth_max` | `5.0` | 点云最大深度（m） | 只保留关心的距离 |
| `pcl_filter_enable` | `False` | 点云体素滤波 | 点数过多时开启 |
| `grid_size` | `0.1` | 体素边长（m） | 越小越精细 |
| `grid_min_point_count` | `5` | 体素内最少点数 | 去稀疏噪点 |
| `infer_thread_num` | `2` | 推理线程数 | CPU 紧张可降到 1 |

!!! tip "精度与空洞的取舍"
    双目深度天然存在**遮挡区空洞**（左目可见、右目被挡）。对避障等实时任务，建议在后处理里用形态学闭运算 + 中值滤波填补小空洞，而不是一味降低阈值。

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
import rclpy, numpy as np, open3d as o3d, os
from rclpy.node import Node
from sensor_msgs.msg import PointCloud2
import sensor_msgs_py.point_cloud2 as pc2

sfx = os.environ.get("LINGS_IP_SUFFIX", "")
topic = f"/StereoNetNode{sfx}/stereonet_pointcloud2"

class Saver(Node):
    def __init__(self):
        super().__init__("ply_saver")
        self.done = False
        self.create_subscription(PointCloud2, topic, self.cb, 10)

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

运行前先 `source ~/lings_ws/src/lings_env.sh`，让脚本与相机处于同一 DDS 域。

### 点云裁剪与降采样

```python
import open3d as o3d

pcd = o3d.io.read_point_cloud("cloud.ply")
# 只保留 0.2 ~ 5 m 内的点
bbox = o3d.geometry.AxisAlignedBoundingBox((-5, -5, 0.2), (5, 5, 5))
pcd = pcd.crop(bbox)
# 体素降采样，1 cm
pcd = pcd.voxel_down_sample(voxel_size=0.01)
o3d.io.write_point_cloud("cloud_filtered.ply", pcd)
print(pcd)
```

## 四、同步采集

双目立体匹配要求左右目**同一时刻**曝光，两类传感器能力不同：

| 方式 | 适用 | 原理 | 参数 |
| --- | --- | --- | --- |
| 硬件同步（LPWM 外触发） | SC132GS（`run_stereo.sh`） | 两颗 sensor 共用同一触发脉冲 | `mipi_lpwm_enable=True` |
| 软件时间同步 | IMX219（默认启动项） | 驱动统一时间戳 + 并发启动 + 周期 relock | `mipi_sw_ts_sync_enable=True`、`mipi_lpwm_enable=False` |

### 方案 A：硬件外触发

SC132GS 模组引出了同步引脚，启动脚本设置 `lpwm_enable=True` 即可由 RDK X5 输出触发脉冲，左右目在同一触发沿曝光。IMX219 双目模组没有同步引脚，必须保持 `mipi_lpwm_enable=False`。

### 方案 B：软件时间同步

IMX219 默认启动项已开启 `mipi_sw_ts_sync_enable=True`：左右目配对后 `/image_left_raw`、`/image_right_raw`、`/image_combine_raw` 使用同一时间戳与 frame_id，并发启动两路 vflow 把曝光相位差从约 34 ms 压到约 1.3 ms。原理、参数与验证方法见 [时间同步与诊断](diagnostics.md)。

### 方案 C：与 IMU / 激光雷达联合录制

使用 `ros2 bag record` 统一录制，靠时间戳离线对齐：

```bash
source ~/lings_ws/src/lings_env.sh
NS=/StereoNetNode${LINGS_IP_SUFFIX}

ros2 bag record -o dataset_001 \
  /image_combine_raw${LINGS_IP_SUFFIX} \
  $NS/stereonet_depth $NS/stereonet_pointcloud2 \
  /imu/data /scan \
  --max-cache-size 100000000
```

!!! warning "时间戳来源"
    多传感器同步的关键是**同一时钟源**。建议板端启用 PTP/NTP 同步，并确认驱动使用统一时间戳（`mipi_frame_ts_type=realtime`），否则融合时会引入数毫秒抖动。

## 五、精度影响因素

| 因素 | 影响 | 缓解方法 |
| --- | --- | --- |
| 标定误差 | 系统性偏差，深度整体缩放 | 高质量标定，重投影 < 0.3 px |
| 基线越长越准 | δZ ∝ 1/B | 80 mm 已属中等基线，远距离可换长基线型号 |
| 纹理缺失 | 大面积空洞 | 增加环境光、投射纹理光、使用 IR 版本 + 红外补光 |
| 强光/逆光 | 过曝导致匹配失败 | 降低曝光、加遮光罩、使用 HDR 模式 |
| 温度漂移 | 长时间工作后精度下降 | 预热 10 分钟后再标定/使用，避免剧烈温变 |
| 镜头脏污 | 局部模糊，深度错误 | 定期用无水乙醇 + 镜头纸清洁 |
| 同步误差 | 运动物体深度失真 | 使用硬件触发（SC132GS），或提高帧率减少位移 |

## 六、性能参考

| 启动项 | 主码流 | 深度帧率 | BPU 占用 | 内存占用 |
| --- | --- | --- | --- | --- |
| `imx219_1280_704_plus` | 1280 × 704 | 30 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |
| `imx219_640x352` | 640 × 352 | 30 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |
| `sc123_1280x704` | 1280 × 704 | 30 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |

可用 `hrut_somstatus` 查看实时 BPU / CPU / 内存占用，或在控制台「系统信息」卡片查看：

```bash
hrut_somstatus -n 10 -d 1
```
