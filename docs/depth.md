# 深度感知与点云

灵眸 3D 的深度能力由两部分组成：**相机驱动提供双目图像**，**RDK X5 的 BPU 运行 StereoNet 双目匹配网络**。本页介绍算法流程、模型版本、参数调优、极线校正检查、点云导出、同步采集与性能测试。

## 数据链路

![灵眸双目相机系统框图](assets/images/system-arch.svg){ .doc-figure }

```
IMX219 / SC132GS ×2 ──MIPI CSI-2──→ mipi_cam 驱动
                                      │  /image_combine_raw<后缀>（上下拼接）
                                      ▼
                        极线校正 / 对齐（按标定文件）
                                      ▼
                          StereoNet（BPU 推理，输出视差）
                                      ▼
                   后处理（不确定性过滤 / 斑点滤波 / 视差转深度）
                                      │
        ┌───────────────┬─────────────┼──────────────┬───────────────┐
        ▼               ▼             ▼              ▼               ▼
 stereonet_depth  stereonet_pointcloud2  stereonet_visual  rectify_*  origin_*
```

| 环节 | 载体 | 说明 |
| --- | --- | --- |
| 图像采集 | `mipi_cam` 节点（本仓库修改版） | 双目采集、软件时间同步、子码流、图像增强 |
| 深度推理 | `hobot_stereonet`（`StereoNetNode<后缀>`） | 极线校正、视差推理、深度/点云/可视化输出 |
| 网页预览 | `hobot_codec` + `websocket` | 8000 端口实时画面，按启动项输出 1 / 2 / 4 路 |
| 点云查看 | `pointcloud_web_viewer` | 8081 端口 WebGL 点云 |

## 一、算法与处理流程

### 处理流程

StereoNet 节点收到拼接图后按以下步骤处理，典型帧率 **15 ~ 25 fps**（随模型版本、输入分辨率与同时运行的其它 BPU 任务变化）：

1. **图像输入**：订阅 `/image_combine_raw<后缀>`，上下拼接时上半幅为左目、下半幅为右目
2. **极线校正与对齐**：按标定文件做畸变校正与立体校正，并把校正后的图像缩放到模型输入尺寸
3. **BPU 推理**：网络输出视差图（部分模型同时输出不确定性图）
4. **后处理**：可选的不确定性过滤与斑点滤波 → 视差转深度 `Z = fx · B / (d + doffs)` → 点云生成、高度/深度裁剪、降采样与体素滤波
5. **输出**：发布深度图、点云、可视化图、校正图与原图左右眼；按需落盘

### 模型版本

`stereonet_version` 决定加载哪个模型包装 launch（`stereonet_model_web_visual_<版本>.launch.py`），模型文件位于 `config/DStereo*.bin`：

| 模型版本（`stereonet_version`） | 说明 |
| --- | --- |
| `v2.4_int16_1280_704` | **默认启动项使用**，适配 1280 × 704 主码流 |
| `v2.4_int16` | 通用 int16 版本，适配 640 × 352 等中小分辨率启动项 |
| `v2.4_int16_640_480` / `v2.4_int16_320_256` | 指定输入分辨率的变体，适合低算力或远距离场景 |
| `v2.4_int16_uncertainty` | 带不确定性输出的模型，可配合 `uncertainty_th` 过滤边缘与坏点 |
| `v2.4_int8` / `v2.4_int8_544_448` / `v2.4_int8_544_448_96` | int8 量化版本，算力与内存占用更低，适合与检测 / 分割模型并行 |
| `v2.5_int16` / `v2.5_int16_544_448` / `v2.5_int16_544_448_96` / `v2.5_int16_96` | v2.5 系列模型，按输入尺寸细分 |
| `v2.0` ~ `v2.3` | 早期版本，保留兼容 |

!!! tip "int16 还是 int8"
    - **int16**：视差精度更高，默认启动项与绝大多数测量场景优先使用
    - **int8**：推理更快、占用 BPU / 内存更少，适合与其它模型并行或算力紧张时使用
    - 需要过滤弱纹理、边缘处的噪点时，选择带不确定性输出的模型并设置 `uncertainty_th > 0`

### 输出文件与命名

运行期保存（`save_result_flag=True` 批量保存，或 `ros2 param set /<节点名> save_result_once true` 保存一帧）写入 `save_dir`，文件名以 6 位序号开头（`000001_` 起），具体输出由各类 `save_*_flag` 控制：

| 文件 | 格式 | 说明 | 开关 |
| --- | --- | --- | --- |
| `NNNNNN_depth.png` | PNG 16 位，单位 mm | 与左目对齐的深度图 | `save_depth_flag` |
| `NNNNNN_disp.pfm` | PFM float32，单位像素 | 与左目对齐的视差图 | `save_disp_flag` |
| `NNNNNN_uncert.pfm` | PFM float32 | 不确定性图（仅带不确定性输出的模型） | `save_uncert_flag` |
| `NNNNNN_visual.jpg` | JPG | 可视化图（上：左目原图；下：深度伪彩） | `save_visual_flag` |
| `NNNNNN_pointcloud.pcd` | PCD 二进制 | 由左目生成的彩色三维点云 | `save_pcd_flag` |
| `NNNNNN_left.png` / `NNNNNN_right.png` | PNG | 校正后的左右目图像 | `save_stereo_flag` |
| `NNNNNN_origin_L.png` / `NNNNNN_origin_R.png` | PNG | 主码流左右眼原图 | `save_origin_flag` |
| `camera_intrinsic.txt` | 文本 | `# fx fy cx cy baseline(m)`，校正后的内参与基线 | 保存时自动写入 |

独立推理工具（不依赖 ROS）输出的文件名带时间戳，例如 `depth_<时间戳>.png`、`disparity_<时间戳>.pfm`、`visual_<时间戳>.png`、`pointcloud_<时间戳>.pcd`、`uncert_<时间戳>.pfm`。

### 可视化说明

`stereonet_visual` 与保存的 `visual` 图由上下两部分组成：

- **上半幅**：左目原图；**下半幅**：深度伪彩叠加
- **伪彩色带**：红 → 黄 → 绿 → 蓝，对应由近到远
- **网格点数字**：采样点处的实际深度值，`depth_decimal_num` 控制小数位（`2` 为厘米级、`3` 为毫米级）
- **黑色空洞**：被不确定性过滤掉的边缘或坏点区域（未开启过滤时不出现）
- **地面角度**：开启 `ground_angle_enable` 后，在画面下方 ROI 处绘制绿框并叠加 `Ground-XZ angle: xx.xx deg`
- **测距标注**：开启 `measure_mode` 后，在中心网格点叠加 ROI 统计（均值、波动范围，提供 `gt_depth` 时附带相对误差）

`render_type` 可选 `indoor`、`outdoor`、`indoor-reverse`、`outdoor-reverse`、`distance`、`distance-reverse`，启动脚本默认 `distance`；`render_max_disp`、`render_z_near`、`render_z_range` 只影响伪彩显示，不改变深度数值。

## 二、启动深度节点

推荐在 [网页控制台](web-console.md) 的「启动项」里直接启动，默认项已包含完整链路。手动启动：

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

| 话题 | 类型 / 编码 | 说明 | 发布开关 |
| --- | --- | --- | --- |
| `/image_combine_raw<后缀>` | `sensor_msgs/Image`（nv12） | 双目上下拼接图，StereoNet 输入 | — |
| `/sub_image_left_raw<后缀>`、`/sub_image_right_raw<后缀>` | `sensor_msgs/Image` | 子码流左右眼 1632 × 1232 @ 10 fps | `mipi_sub_stream_enable` |
| `/StereoNetNode<后缀>/stereonet_depth` | `sensor_msgs/Image`（`mono16`） | 深度图，单位 mm | 始终发布 |
| `/StereoNetNode<后缀>/stereonet_depth/camera_info` | `sensor_msgs/CameraInfo` | 深度图对应的内参 | 始终发布 |
| `/StereoNetNode<后缀>/stereonet_pointcloud2` | `sensor_msgs/PointCloud2` | 点云，单位 m | `publish_pcd_enabled` |
| `/StereoNetNode<后缀>/stereonet_visual` | `sensor_msgs/Image`（`bgr8`） | 深度伪彩可视化 | `publish_visual_enabled` |
| `/StereoNetNode<后缀>/rectify_left_image`、`rectify_right_image` | `sensor_msgs/Image` | 极线校正后的左右图（默认 `nv12`） | 始终发布 |
| `/StereoNetNode<后缀>/rectify_left_image/camera_info`、`rectify_right_image/camera_info` | `sensor_msgs/CameraInfo` | 校正后内参 | 始终发布 |
| `/StereoNetNode<后缀>/origin_left_image`、`origin_right_image` | `sensor_msgs/Image`（`nv12`） | 主码流拆出的左右眼 1280 × 704 | `publish_origin_enable` |

```bash
source ~/lings_ws/src/lings_env.sh
NS=/StereoNetNode${LINGS_IP_SUFFIX}

ros2 topic hz $NS/stereonet_depth
ros2 topic echo $NS/stereonet_depth --once | head -20
```

!!! note "订阅者闸门"
    `mipi_cam` 与 StereoNet 的部分图像话题只有在检测到订阅者时才发布（例如 `rectify_*_image`）。排查"没数据"时先确认有订阅者。

### 坐标系与 TF

- 节点发布静态 TF：`camera_link` → `camera_optical_frame`（光轴 Z 向前、X 向右、Y 向下）
- 点云 `frame_id` 为 `camera_link`；深度图、左校正图 `frame_id` 为 `camera_optical_frame`；右校正图 / 右原图 `frame_id` 为 `camera_link_right`
- 可在 PC 端 RViz2 把 Fixed Frame 设为 `camera_link` 后订阅 `stereonet_pointcloud2`

### 可视化

| 方式 | 地址 / 命令 | 说明 |
| --- | --- | --- |
| 网页预览 | `http://<板子IP>:8000/` | 深度伪彩、点云、原图，路数按启动项为 1 / 2 / 4 路 |
| 点云查看器 | `http://<板子IP>:8081/` | 控制台「点云查看」卡片启停 |
| 板端 rqt | `ros2 run rqt_image_view rqt_image_view` | 需接 HDMI |
| PC 端 rviz2 | Fixed Frame 设 `camera_link` | 订阅 `stereonet_pointcloud2` |

!!! note "rqt / rviz2 直接看原图可能黑屏"
    模型与驱动默认输出 NV12 编码，rqt / rviz2 未适配该格式。需要可视化调试时可参考 `run_stereo_bgr8.sh` 切换为 bgr8 输出（帧率会下降），对帧率敏感的场景保持默认 NV12。

## 三、参数调优

参数在启动脚本里以 `--参数名 值` 覆盖，或启动后用 `ros2 param set /<节点名> 参数名 值` 运行时修改：

| 参数 | 默认值 | 作用 | 调优建议 |
| --- | --- | --- | --- |
| `uncertainty_th` | `-0.10` | 不确定性过滤阈值 | **仅当模型带不确定性输出且值 > 0 时生效**；值越大过滤越强（黑孔越多、噪点越少），常用 0.05 ~ 0.30；≤ 0 关闭 |
| `render_type` | `distance` | 伪彩渲染方式 | 可选 `indoor` / `outdoor` / `distance` 及 `-reverse` 反向 |
| `render_max_disp` | `80` | 可视化最大视差 | 只影响显示，不影响深度数值 |
| `render_z_near` / `render_z_range` | `-1.0` / `3.0` | 伪彩最近距离与跨度（m） | `z_near=-1` 表示自动 |
| `depth_decimal_num` | `2` | 可视化标注小数位 | 2 = 厘米级，3 = 毫米级 |
| `render_perf` | `True` | 输出性能统计文件 | 写 `performance_*.txt`，见后文 |
| `speckle_filter_enable` | `False` | 斑点滤波开关 | 噪点密集时开启 |
| `max_speckle_size` / `max_disp_diff` | `100` / `1.0` | 斑点最大面积 / 最大视差差 | 当前版本内部固定使用 100 px / 1.0 px，保留为兼容参数 |
| `pointcloud_downsample_step` | `2` | 点云降采样步长（像素） | 越大点越稀疏、越省带宽 |
| `pointcloud_height_min` / `max` | `-5.0` / `5.0` | 点云高度裁剪（m） | 按安装高度调整 |
| `pointcloud_depth_max` | `5.0` | 点云最大深度（m） | 只保留关心的距离 |
| `pcl_filter_enable` | `False` | 点云体素离群滤波 | 点数过多或飞点明显时开启 |
| `grid_size` | `0.1` | 体素边长（m） | 越小越精细 |
| `grid_min_point_count` | `5` | 体素内最少点数 | 去稀疏噪点 |
| `left_img_mask_enable` | `False` | 屏蔽左目纯黑区域对应的深度 | 遮挡 / 暗角区域误检时开启 |
| `post_version` | `auto` | 后处理版本 | 默认自动按模型输出推断，无需修改 |
| `infer_thread_num` | `2` | 推理线程数 | CPU 紧张可降到 1 |
| `save_thread_num` / `max_save_task` | `4` / `50` | 保存线程数 / 队列上限 | 高速批量保存时适当调大 |
| `camera_fx` / `fy` / `cx` / `cy` | `0.0` | 手动指定内参 | 仅在 `calib_method=none` 且无 CameraInfo 时使用 |
| `baseline` / `doffs` | `0.0` / `0.0` | 手动指定基线（m）/ 视差偏移 | 同上 |
| `publish_pcd_enabled` | `True` | 是否发布点云 | 不用点云可关掉省算力 |
| `publish_visual_enabled` | `True` | 是否发布可视化图 | 不用伪彩可关掉 |
| `publish_origin_enable` | `True` | 是否发布主码流左右眼 | 网页通道 2/3 依赖它 |
| `publish_rectify_bgr` | `False` | 校正图输出 bgr8（否则 nv12） | rqt 查看校正图时开启 |
| `stereonet_frame_id` / `_right` | `camera_link` / `camera_link_right` | 坐标系名称 | 与外部标定 / 融合系统对齐时修改 |

### 内参来源

| `calib_method` | 内参来源 | 说明 |
| --- | --- | --- |
| `custom`（默认脚本） | `stereo_calib_file_path` 指向的双目标定文件 | 节点内部完成去畸变、立体校正，并按模型输入尺寸缩放内参，精度最好 |
| `none` | `camera_info_topic` 收到的 `CameraInfo`，或手动 `camera_*` / `baseline` / `doffs` | 适合自带标定或 USB 双目相机 |

未获得有效内参时，节点每 5 秒打印一次 `Haven't received any camera info from topic ...` 且不输出深度结果。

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

## 四、极线校正与对齐检查

标定质量最终体现在**左右目极线是否对齐**：校正正确时，同一物体在左右图中的同名点应位于同一水平行，纵坐标差值小于 1 px。

### 节点内置检查

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `epipolar_mode` | `False` | 开启后节点改为发布极线对齐检查图（`stereonet_visual` 暂停发布） |
| `epipolar_img` | `rect` | 检查基于校正后的图像 |
| `chessboard_per_rows` / `chessboard_per_cols` | `20` / `11` | 棋盘格内角点行列数 |
| `chessboard_square_size` | `0.06` | 棋盘格边长（m） |
| `feature_epipolar_mode` | `False` | 用特征点匹配方式生成对齐检查图，适合弱纹理场景 |

```bash
# 手动运行时开启极线检查（先停掉控制台里的相机）
bash ~/lings_ws/src/run_stereo_imx219_1280_704_plus_raw.sh --epipolar_mode True
```

### 检查方法

1. 把棋盘格或纹理丰富的标定板放在 0.5 ~ 2 m 处，正对相机
2. 打开 8000 端口预览或订阅节点输出的检查图，观察左右目同名点是否在同一水平线上
3. 若纵坐标差明显（> 1 ~ 2 px），说明外参或标定文件与当前分辨率不匹配，需要重新标定（见 [相机标定](calibration.md)）
4. 检查完成记得关闭 `epipolar_mode`，恢复正常可视化

## 五、点云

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

点云特性：

- 颜色取自左目原图 RGB，点数约 20 万（随场景变化）
- 坐标系为相机坐标系（Z 为深度方向），`frame_id` 为 `camera_link`
- 节点侧已按 `pointcloud_depth_max`、`pointcloud_height_min/max`、`pointcloud_downsample_step` 做裁剪与降采样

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

## 六、同步采集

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

## 七、精度影响因素

| 因素 | 影响 | 缓解方法 |
| --- | --- | --- |
| 标定误差 | 系统性偏差，深度整体缩放 | 高质量标定，重投影 < 0.3 px |
| 基线越长越准 | δZ ∝ 1/B | 67 mm 属中等基线，远距离可换长基线型号 |
| 纹理缺失 | 大面积空洞 | 增加环境光、投射纹理光、使用 IR 版本 + 红外补光 |
| 强光/逆光 | 过曝导致匹配失败 | 降低曝光、加遮光罩、使用 HDR 模式 |
| 温度漂移 | 长时间工作后精度下降 | 预热 10 分钟后再标定/使用，避免剧烈温变 |
| 镜头脏污 | 局部模糊，深度错误 | 定期用无水乙醇 + 镜头纸清洁 |
| 同步误差 | 运动物体深度失真 | 使用硬件触发（SC132GS），或提高帧率减少位移 |

## 八、性能测试与参考

### 运行期性能统计

启动脚本默认 `render_perf=True`，节点会把性能数据写入运行目录的 `performance_*.txt`（脚本启动时会先清空旧文件）：

```bash
cd ~/lings_ws
ls performance_*.txt
cat performance_*.txt
```

| 指标 | 含义 |
| --- | --- |
| `fps` | 每秒处理帧数 |
| `latency` | 端到端耗时，包含模型推理、视差处理与转深度 / 点云、不确定性过滤 |
| `cpu_usage` | 单核 CPU 占用（含模型处理与结果保存） |
| `bpu_usage` | 单核 BPU 占用（整个系统，若同时运行检测 / 分割模型会一并计入） |

### 性能参考

| 启动项 | 主码流 | 典型深度帧率 | BPU 占用 | 内存占用 |
| --- | --- | --- | --- | --- |
| `imx219_1280_704_plus` | 1280 × 704 | 15 ~ 25 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |
| `imx219_640x352` | 640 × 352 | 15 ~ 25 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |
| `sc123_1280x704` | 1280 × 704 | 15 ~ 25 fps | 约 <span class="tbd">待实测</span> % | 约 <span class="tbd">待实测</span> MB |

!!! note "帧率受哪些因素影响"
    实际帧率随模型版本、输入分辨率、网页预览路数（每路预览多一套编码与推流）以及同时运行的其它 BPU 模型变化。需要准确数据时请以 `performance_*.txt` 与 `hrut_somstatus` 实测为准：

```bash
hrut_somstatus -n 10 -d 1
```

## 九、离线回放与独立推理

### ROS 离线回放

不接相机时可用本地左右图离线跑 StereoNet：

```bash
bash ~/lings_ws/src/run_stereo_imx219_1280_704_plus_raw.sh \
  --use_local_image_flag True \
  --local_image_dir ./offline \
  --image_sleep 0
```

`local_image_dir` 下放左右目图像对，`image_sleep` 为每帧间隔（ms，`0` 表示不等待）。

### 独立推理（不依赖 ROS）

工作空间 `src/hobot_stereonet-develop/standalone/` 提供独立推理程序，交叉编译后生成 `StereoInfer_X5.tar.gz`，内含 `infer`（离线推理）与 `test_perf`（性能测试）。拷到板端解压后先建立符号链接：

```bash
cd /userdata/StereoInfer
bash make_ln.sh
```

输入目录支持多场景批量推理，每个子目录一个场景，需包含左右图与内参文件：

```text
img/
 ├── scene1/
 │    ├── left_xxx.png
 │    ├── right_xxx.png
 │    ├── camera_intrinsic.txt   (或 K.txt)
 ├── scene2/
 │    └── ...
```

```bash
./infer ./model/DStereoV2.4_int16_uncertainty.bin ./img 0.10
```

结果按场景输出到 `result/<场景名>/`，包含 `depth_xxx.png`、`disp_xxx.pfm`、`uncert_xxx.pfm`（模型支持时）、`visual_xxx.jpg`、`pointcloud_xxx.pcd`，以及按模型输入缩放后的 `camera_intrinsic.txt`（`fx fy cx cy baseline`）与 `K.txt`。

`python_bindings/` 还提供 Python 绑定示例 `infer.py`，可传 `--model`、`--left`、`--right`、`--fx`、`--baseline`、`--uncertainty_th` 等参数在 Python 中直接调用推理。

## 相关页面

- 参数完整清单：[API 参考 · launch 参数](api.md#launch-参数)
- 标定流程：[相机标定](calibration.md)
- 同步原理与诊断：[时间同步与诊断](diagnostics.md)
- 启动项与模型对应：[启动项与运行模式](camera-options.md)
