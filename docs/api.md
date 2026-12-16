# API 参考

本页汇总灵眸 3D 实际对外提供的编程接口，内容与随货 `~/lings_ws` 工作空间源码一致：

| 接口层 | 入口 | 典型用途 |
| --- | --- | --- |
| ROS 2 话题 | `mipi_cam` / `hobot_stereonet` 节点 | 订阅图像、深度图、点云，接入自己的算法 |
| launch 参数 | `src/run_stereo_*.sh` | 调整分辨率、同步、标定、保存与网页预览 |
| 控制台 HTTP API | `http://<板子IP>/api/...` | 脚本化启停相机、读取状态、修改配置 |
| 网页标定接口 | `http://<板子IP>:5000/...` | 抓取标定图对并打包下载 |

## ROS 2 接口

### 节点

| 节点 | 所属包 | 说明 |
| --- | --- | --- |
| `/mipi_cam` | `mipi_cam` | 双目采集驱动：出左右目图像、拼接图、子码流、CameraInfo |
| `/StereoNetNode{N}` | `hobot_stereonet` | 深度推理节点：出深度图、点云、可视化与校正图 |
| `hobot_codec_*` | `hobot_codec` | 网页预览的 NV12 → JPEG 编码 |
| `websocket` | `websocket` | 网页预览推流，每通道一个实例，端口 `8080 + 通道号 × 2` |
| `pointcloud_web_viewer` | 本仓库 | 点云网页查看器，端口 `8081` |
| `calib_web.py` | 本仓库 | 网页标定程序，端口 `5000` |

`{N}` 是本机 IP 最后一段，由 `src/lings_env.sh` 派生；单板未设后缀时节点名就是 `StereoNetNode`。详见 [多板隔离与网络](multi-board.md)。

### 话题

下表以本机后缀为 `12`（IP `192.168.0.12`）为例，实际名字以 `bash src/lings_env.sh --print` 为准。

| 话题 | 类型 | 发布者 | 说明 |
| --- | --- | --- | --- |
| `/image_combine_raw12` | `sensor_msgs/Image` | `mipi_cam` | 双目拼接图（`vertical` 时上下拼接），StereoNet 输入 |
| `/image_left_raw`、`/image_right_raw` | `sensor_msgs/Image` | `mipi_cam` | 左右目原始图（软件同步后时间戳一致） |
| `/sub_image_left_raw12`、`/sub_image_right_raw12` | `sensor_msgs/Image` | `mipi_cam` | 子码流左右眼，供网页预览看原图 |
| `/image_combine_raw12/left/camera_info`、`/right/camera_info` | `sensor_msgs/CameraInfo` | `mipi_cam` | 标定文件解析出的内参 |
| `/StereoNetNode12/stereonet_depth` | `sensor_msgs/Image`（`mono16`） | `hobot_stereonet` | 深度图，单位 mm |
| `/StereoNetNode12/stereonet_depth/camera_info` | `sensor_msgs/CameraInfo` | `hobot_stereonet` | 深度图对应的内参 |
| `/StereoNetNode12/stereonet_pointcloud2` | `sensor_msgs/PointCloud2` | `hobot_stereonet` | 点云，单位 m（`publish_pcd_enabled` 控制） |
| `/StereoNetNode12/stereonet_visual` | `sensor_msgs/Image`（`bgr8`） | `hobot_stereonet` | 深度伪彩可视化图（`publish_visual_enabled` 控制） |
| `/StereoNetNode12/rectify_left_image`、`rectify_right_image` | `sensor_msgs/Image` | `hobot_stereonet` | 极线校正后的左右图（默认 `nv12`，`publish_rectify_bgr` 可改 `bgr8`） |
| `/StereoNetNode12/rectify_left_image/camera_info`、`rectify_right_image/camera_info` | `sensor_msgs/CameraInfo` | `hobot_stereonet` | 校正后的左右目内参 |
| `/StereoNetNode12/origin_left_image`、`origin_right_image` | `sensor_msgs/Image`（`nv12`） | `hobot_stereonet` | 主码流拆出的左右眼，供网页通道 2/3（`publish_origin_enable` 控制） |
| `/image_raw_jpeg` 等 | `sensor_msgs/Image` | `hobot_codec` | 编码后的 JPEG 图，websocket 推流用 |

!!! note "发布闸门"
    `mipi_cam` 只有在检测到订阅者（`get_subscription_count() > 0`）时才发布图像；StereoNet 的 `rectify_*_image` 同样只在有订阅者时发布，点云、可视化与 `origin_*` 则分别由 `publish_pcd_enabled`、`publish_visual_enabled`、`publish_origin_enable` 控制。排查"有节点没图像"时先确认订阅者数量与 QoS，见 [时间同步与诊断](diagnostics.md)。

### 坐标系与 TF

| 项目 | 值 |
| --- | --- |
| 静态 TF | `camera_link` → `camera_optical_frame`（光轴 Z 向前、X 向右、Y 向下） |
| 点云 `frame_id` | `camera_link`（`stereonet_frame_id`） |
| 深度图、左校正图 `frame_id` | `camera_optical_frame` |
| 右校正图 / 右原图 `frame_id` | `camera_link_right`（`stereonet_frame_id_right`） |
| 可视化图 `frame_id` | `camera_link` |

### 常用命令

```bash
# 终端必须先 source，才能进入与相机相同的 DDS 域
source ~/lings_ws/src/lings_env.sh

ros2 node list
ros2 topic list
ros2 topic hz /image_combine_raw${LINGS_IP_SUFFIX}
ros2 topic echo /StereoNetNode${LINGS_IP_SUFFIX}/stereonet_depth --once
```

## launch 参数

所有启动脚本最终调用 `ros2 launch hobot_stereonet stereonet_model_web_visual_<版本>.launch.py`，参数分为以下几组。脚本里用 `--参数名 值` 覆盖默认值。

### 深度节点与话题

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `stereonet_version` | `v2.4_int16_1280_704`（高分辨率项） | 模型版本，决定加载的 launch 文件；可选版本见 [深度感知与点云 · 模型版本](depth.md#模型版本) |
| `stereonet_model_file_path` | 由版本 launch 指定 | 模型文件路径（`config/DStereo*.bin`），一般无需手改 |
| `stereo_node_name` | `StereoNetNode${LINGS_IP_SUFFIX}` | 节点名，同时决定私有话题命名空间 |
| `stereo_image_topic` | `/image_combine_raw${LINGS_IP_SUFFIX}` | StereoNet 输入的拼接图话题 |
| `camera_info_topic` / `left_camera_info_topic` | 拼接图下的 `/right/camera_info`、`/left/camera_info` | `calib_method=none` 时内参来源 |
| `stereonet_frame_id` / `stereonet_frame_id_right` | `camera_link` / `camera_link_right` | 左右目坐标系名称 |
| `uncertainty_th` | `-0.10` | 不确定性过滤阈值；仅模型带不确定性输出且 > 0 时生效 |
| `render_type` | `distance` | 伪彩渲染：`indoor` / `outdoor` / `indoor-reverse` / `outdoor-reverse` / `distance` / `distance-reverse` |
| `render_perf` | `True` | 是否写 `performance_*.txt` 性能统计 |
| `render_max_disp` | `80` | 可视化最大视差 |
| `render_z_near` / `render_z_range` | `-1.0` / `3.0` | 伪彩最近距离（m，`-1` 自动）/ 跨度（m） |
| `depth_decimal_num` | `2` | 可视化深度标注小数位（2 = cm，3 = mm） |
| `pointcloud_downsample_step` | `2` | 点云降采样步长（像素） |
| `pointcloud_height_min` / `pointcloud_height_max` | `-5.0` / `5.0` | 点云高度裁剪范围（m） |
| `pointcloud_depth_max` | `5.0` | 点云最大深度（m） |
| `publish_pcd_enabled` | `True` | 是否发布点云 |
| `publish_visual_enabled` | `True` | 是否发布可视化图 |
| `publish_origin_enable` | `True` | 是否发布主码流左右眼（网页通道 2/3 依赖它） |
| `publish_rectify_bgr` | `False` | 校正图输出 `bgr8`（否则 `nv12`） |
| `pcl_filter_enable` | `False` | 点云体素离群滤波开关 |
| `grid_size` | `0.1` | 体素边长（m） |
| `grid_min_point_count` | `5` | 体素内最少点数 |
| `speckle_filter_enable` | `False` | 斑点滤波开关 |
| `max_speckle_size` / `max_disp_diff` | `100` / `1.0` | 斑点滤波兼容参数（当前版本内部固定 100 / 1.0） |
| `post_version` | `auto` | 后处理版本，自动按模型输出推断 |
| `infer_thread_num` | `2` | 推理线程数 |
| `save_thread_num` / `max_save_task` | `4` / `50` | 保存线程数 / 保存队列上限 |
| `left_img_mask_enable` | `False` | 屏蔽左图纯黑区域的深度 |
| `camera_fx` / `camera_fy` / `camera_cx` / `camera_cy` | `0.0` | 手动指定内参（`calib_method=none` 且无 CameraInfo 时） |
| `baseline` / `doffs` | `0.0` / `0.0` | 手动指定基线（m）/ 视差偏移 |

### 极线校正、测距与地面角度

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `epipolar_mode` | `False` | 开启后改为发布极线对齐检查图（暂停发布 `stereonet_visual`） |
| `epipolar_img` | `rect` | 检查基于校正后的图像 |
| `feature_epipolar_mode` | `False` | 用特征匹配方式生成对齐检查图 |
| `chessboard_per_rows` / `chessboard_per_cols` | `20` / `11` | 棋盘格内角点行列数 |
| `chessboard_square_size` | `0.06` | 棋盘格边长（m） |
| `measure_mode` | `False` | 在可视化图中心点叠加 ROI 测距统计 |
| `roi_size` | `10` | 测距 ROI 尺寸（像素） |
| `gt_depth` | `0.0` | 真值深度（m），提供后计算相对误差 |
| `ground_angle_enable` | `False` | 估算地面与相机 XZ 平面的夹角并叠加到可视化图 |
| `ground_roi_center_x` / `ground_roi_center_y` | `-1` / `-1` | 地面 ROI 中心；`-1` 表示默认（水平居中、画面下部） |
| `ground_roi_width` / `ground_roi_height` | `160` / `80` | 地面 ROI 宽高（像素） |
| `ground_roi_min_valid_points` | `100` | 地面 ROI 内最少有效点数 |

### 采集与传感器

| 参数 | 默认值（高分辨率项） | 说明 |
| --- | --- | --- |
| `mipi_image_width` / `mipi_image_height` | `1280` / `704` | 主码流分辨率 |
| `mipi_image_framerate` | `30.0` | 主码流帧率 |
| `mipi_channel` / `mipi_channel2` | `0` / `2` | 左右目 MIPI 通道 |
| `mipi_rotation` / `mipi_cal_rotation` | `0.0` / `0.0` | 图像旋转 / 标定旋转（SC132GS 为 `90.0`） |
| `mipi_combine_layout` | `vertical` | 拼接方向：`vertical` 上下 / `horizontal` 左右 |
| `mipi_video_device` | `imx219-1632x1232-30fps` | sensor 配置名；留空按 chip-id 自动探测 |
| `mipi_sub_stream_enable` | `True` | 子码流开关 |
| `mipi_sub_image_width` / `mipi_sub_image_height` | `1632` / `1232` | 子码流分辨率 |
| `mipi_image_subframerate` | `10.0` | 子码流帧率 |
| `mipi_image_enhance` | `True` | 组合图图像增强（背景分离 + 分通道 CLAHE） |
| `mipi_frame_ts_type` | `realtime` | 时间戳类型 |
| `mipi_gdc_enable` | `False` | 畸变校正（GDC）开关 |
| `mipi_camera_calibration_file_path` | 空 | 驱动侧标定文件；留空不发布 CameraInfo |

### 同步与标定

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `mipi_lpwm_enable` | `False`（IMX219）/ `True`（SC132GS 硬件同步项） | 硬件外触发同步 |
| `mipi_sw_ts_sync_enable` | `True`（IMX219） | 软件时间同步总开关 |
| `mipi_dual_start_parallel` | 跟随软件同步开关 | 两路 vflow 并发启动 |
| `mipi_dual_start_stagger_ms` | `0.0` | 两路启动错相补偿（ms） |
| `mipi_sw_ts_sync_relock_period` | `100.0` | 周期性 relock 间隔（s），≤0 关闭 |
| `mipi_sw_ts_sync_ts_offset` | `0.0` | 统一时间戳附加偏移（s） |
| `mipi_sw_ts_sync_pair_ts_mode` | `0` | 0 取较晚 / 1 取较早 / 2 取平均 |
| `mipi_sw_ts_sync_debug` | `False` | 每秒打印 `[sw_ts_sync]` 诊断 |
| `calib_method` | `custom` | `custom` 使用自定义标定文件 |
| `stereo_calib_file_path` | `config/x5/imx219_1280x704_stereonet.yaml` | StereoNet 双目标定文件 |

同步参数的原理与验证方法见 [时间同步与诊断](diagnostics.md)。

### 保存与回放

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `save_result_flag` | `False` | 是否保存结果（批量） |
| `save_result_once` | — | 运行期设为 `true` 保存一次 |
| `save_dir` | `./result` | 输出目录 |
| `save_total` / `save_freq` | `-1` / `1` | 保存总帧数 / 间隔 |
| `save_stereo_flag`、`save_origin_flag`、`save_disp_flag`、`save_uncert_flag`、`save_depth_flag`、`save_visual_flag`、`save_pcd_flag` | 见启动脚本 | 各类输出单独开关 |
| `use_local_image_flag` / `local_image_dir` | `False` / `./offline` | 用本地图像离线回放 |
| `image_sleep` | `0` | 离线回放每帧间隔（ms） |

保存的文件命名与格式（`NNNNNN_depth.png`、`NNNNNN_disp.pfm`、`NNNNNN_visual.jpg`、`NNNNNN_pointcloud.pcd` 等）见 [深度感知与点云 · 输出文件与命名](depth.md#输出文件与命名)。

### 网页预览

| 参数 | 默认值 | 说明 |
| --- | --- | --- |
| `stereonet_pub_web` | `True` | 是否起网页预览（codec + websocket） |
| `sub_stream_eyes` | `both` | 子码流路数：`both` / `left` |
| `main_stream_eyes` | `both` | 主码流路数：`both` / `left` / `none` |
| `websocket_channel` ~ `websocket_channel4` | `0` ~ `3` | 通道号，端口 = `8080 + 通道号 × 2` |

## 控制台 HTTP API

控制服务 `src/camera_control_service.py` 监听 `0.0.0.0:8090`，nginx 在 80 端口把 `/api/` 反向代理到它。除 `/api/login`、`/api/auth` 外，所有接口都需要请求头：

```http
Authorization: Bearer <token>
```

（也接受 `X-Auth-Token: <token>`）。未登录或 token 过期返回 `401`。

### 登录与探活

| 方法 | 路径 | 请求体 | 说明 |
| --- | --- | --- | --- |
| `POST` | `/api/login` | `{"password":"..."}` | 登录，返回 `token`、`expires_at`、`ttl` |
| `POST` | `/api/logout` | — | 退出登录 |
| `GET` | `/api/auth` | — | 探测当前 token 是否有效（公开） |

```bash
TOKEN=$(curl -s -X POST http://<板子IP>/api/login \
  -H 'Content-Type: application/json' \
  -d '{"password":"root"}' | python3 -c 'import sys,json;print(json.load(sys.stdin)["token"])')

curl -s -H "Authorization: Bearer $TOKEN" http://<板子IP>/api/status
```

### 状态与配置

| 方法 | 路径 | 请求体 / 查询 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/options` | — | 启动项列表、开机默认项、当前选中项 |
| `GET` | `/api/status` | `?tail=N` | 相机状态：`state`、`option_id`、`pid`、`uptime_s`、`exit_code`、日志尾部 |
| `GET` | `/api/log` | `?tail=200` | 纯文本返回相机日志尾部 |
| `GET` | `/api/sysinfo` | — | CPU / 内存 / 温度 / 负载 / 磁盘与进程组占用 |
| `GET` | `/api/logs` | — | 日志文件快照 |
| `POST` | `/api/logs/clear` | `{"ros":false,"boot":true}` | 清理日志 |
| `GET` | `/api/calib` | `?option=ID` | 标定文件路径、元信息与内容 |
| `GET` | `/api/calib/download` | `?option=ID` | 下载标定文件原始字节 |
| `POST` | `/api/calib` | `{"option":"ID","content":"..."}` | 保存标定文件（先备份 `.bak`） |
| `POST` | `/api/calib/revert` | `{"option":"ID"}` | 用 `.bak` 恢复 |
| `GET` | `/api/script` | `?option=ID` | 启动脚本路径、元信息与内容 |
| `GET` | `/api/script/download` | `?option=ID` | 下载启动脚本原始字节 |
| `POST` | `/api/script` | `{"option":"ID","content":"..."}` | 保存脚本（强制 LF、保留可执行位、备份 `.bak`） |
| `POST` | `/api/script/revert` | `{"option":"ID"}` | 用 `.bak` 恢复 |

### 相机控制

| 方法 | 路径 | 请求体 | 说明 |
| --- | --- | --- | --- |
| `POST` | `/api/start` | `{"id":"可选"}` | 启动指定项（若已有在跑则先停） |
| `POST` | `/api/stop` | — | 停止当前相机进程组 |
| `POST` | `/api/restart` | `{"id":"可选"}` | 重启当前 / 指定项 |
| `POST` | `/api/default` | — | 清除记住的选择，按 `camera_options.json` 的 `default` 启动 |
| `POST` | `/api/boot_default` | `{"id":"..."}` | 设为开机默认项（改写 JSON 的 `default`） |
| `POST` | `/api/enhance` | `{"on":true\|false}` | 运行时热切换图像增强（不传 `on` 则取反） |
| `POST` | `/api/reboot` | — | 先停相机再重启板子 |
| `POST` | `/api/deploy` | — | 执行 `deploy_www.sh` 同步前端并部署 nginx |

### 附加服务（点云查看器 / 网页标定）

| 方法 | 路径 | 请求体 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/viewer` | — | 点云查看器状态（端口 8081） |
| `GET` | `/api/apps` | — | 全部附加服务状态 |
| `POST` | `/api/viewer/start` / `/api/viewer/stop` | — | 启停点云查看器 |
| `POST` | `/api/app/start` / `/api/app/stop` | `{"id":"calib"}` | 启停网页标定（端口 5000） |

### 网络与身份

| 方法 | 路径 | 请求体 | 说明 |
| --- | --- | --- | --- |
| `GET` | `/api/net` | — | 网卡、地址、网关、DNS、身份后缀、待确认状态 |
| `POST` | `/api/net/apply` | `{"iface","mode":"static\|dhcp","address","prefix","gateway","dns"}` | 异步下发网络配置，90 秒未确认自动回滚 |
| `POST` | `/api/net/confirm` | — | 确认保留新配置 |
| `POST` | `/api/net/rollback` | — | 立即回滚 |
| `POST` | `/api/identity` | `{"suffix":"13"}` 或 `{"suffix":null}` | 固定身份后缀 / 恢复自动探测 |
| `GET` | `/api/wifi` | — | WiFi 开关、当前连接、已扫描热点 |
| `POST` | `/api/wifi/toggle` | `{"on":true\|false}` | 开关射频（不传则取反） |
| `POST` | `/api/wifi/scan` | — | 重新扫描热点 |
| `POST` | `/api/wifi/connect` | `{"ssid","password","hidden"}` | 连接热点 |
| `POST` | `/api/wifi/disconnect` | — | 断开当前 WiFi |

### 网页标定程序接口

`calib_web.py`（端口 5000）自带一组简洁的 HTTP 接口：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET` | `/` | 标定页面 |
| `GET` | `/video_feed` | MJPEG 实时画面 |
| `GET` | `/status` | 分辨率、帧数、已捕获数量 |
| `POST` | `/start` | 开始标定（激活捕获） |
| `POST` | `/capture` | 保存当前帧为 PNG（页面回车键） |
| `POST` | `/reset` | 清空已捕获列表 |
| `GET` | `/download` | 打包 zip 下载，下载后自动结束标定 |

## 标定文件格式

StereoNet 使用 Kalibr 风格的双目 YAML（`stereo_calib_file_path` 指向的文件），示例：

```yaml
%YAML:1.0
stereo0:
  cam0:
    camera_model: pinhole
    distortion_model: equidistant
    intrinsics: [fx, fy, cx, cy]
    distortion_coeffs: [k1, k2, k3, k4]
    resolution: [1280, 704]
  cam1:
    camera_model: pinhole
    distortion_model: equidistant
    intrinsics: [fx, fy, cx, cy]
    distortion_coeffs: [k1, k2, k3, k4]
    resolution: [1280, 704]
    T_cn_cnm1: [[r00, r01, r02, tx],
                [r10, r11, r12, ty],
                [r20, r21, r22, tz],
                [0, 0, 0, 1]]
```

标定文件与启动项一一对应，例如 `config/x5/imx219_1280x704_stereonet.yaml`、`imx219_640x352_stereonet.yaml`、`sc123gs_1280_704_G.yaml`。可在控制台「标定文件」里在线查看与编辑，修改后需重启相机生效。标定流程见 [相机标定](calibration.md)。

## 相关页面

- 控制台功能说明：[网页控制台](web-console.md)
- 深度算法、模型版本与输出文件：[深度感知与点云](depth.md)
- 启动项与脚本参数：[启动项与运行模式](camera-options.md)
- 多板 DDS 隔离：[多板隔离与网络](multi-board.md)
- 同步诊断：[时间同步与诊断](diagnostics.md)
