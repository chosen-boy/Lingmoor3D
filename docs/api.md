# API 参考

本页列出灵眸 3D 的 SDK 接口、ROS 2 接口与 I²C 寄存器定义。完整头文件见 `lingmou-sdk/include/lingmou/`。

## Python SDK

```python
from lingmou import Camera, StereoMatcher

cam = Camera(left="/dev/video0", right="/dev/video2",
             width=1280, height=1080, fps=30,
             calib="/opt/lingmou/calib/stereo_calib.yaml")

cam.start()
pair = cam.grab()                  # 返回 FramePair(left, right, timestamp)
print(pair.timestamp)              # 硬件时间戳（ns）

matcher = StereoMatcher(num_disparities=256, block_size=5)
depth = matcher.compute(pair)      # uint16, 单位 mm
cam.stop()
```

### `Camera` 类

| 方法 | 参数 | 返回 | 说明 |
| --- | --- | --- | --- |
| `Camera(left, right, width, height, fps, calib)` | 见上 | — | 构造，不打开设备 |
| `start()` | — | `None` | 启动采集流 |
| `stop()` | — | `None` | 停止并释放设备 |
| `grab(timeout_ms=1000)` | 超时 | `FramePair` | 阻塞取一对同步帧 |
| `grab_async()` | — | `FramePair \| None` | 非阻塞取帧，无帧返回 `None` |
| `set_exposure(us)` | 微秒 | `bool` | 同时设置左右目曝光 |
| `set_gain(db)` | dB | `bool` | 同时设置左右目增益 |
| `set_mode(mode)` | 0~3 | `bool` | 切换分辨率模式（见 [规格参数](specifications.md#分辨率与帧率模式)） |
| `set_trigger(mode)` | `"free"` / `"slave"` | `bool` | 自由运行 / 从模式 |
| `get_temperature()` | — | `float` | 传感器温度（℃） |
| `calib` | — | `Calibration` | 标定参数对象 |
| `is_open` | — | `bool` | 是否已打开 |

### `FramePair` 对象

| 属性 | 类型 | 说明 |
| --- | --- | --- |
| `left` | `np.ndarray` | 左目图像，`H×W×3` BGR 或 `H×W` RAW |
| `right` | `np.ndarray` | 右目图像 |
| `timestamp` | `int` | 硬件时间戳，纳秒 |
| `exposure_us` | `int` | 当前曝光时间 |
| `frame_id` | `int` | 帧序号（左右目共用，可用于校验同步） |

### `StereoMatcher` 类

| 方法 / 属性 | 说明 |
| --- | --- |
| `StereoMatcher(num_disparities=256, block_size=5, uniqueness_ratio=10, ...)` | 构造匹配器 |
| `compute(pair) -> np.ndarray` | 计算深度图，`uint16`，mm |
| `compute_disparity(pair) -> np.ndarray` | 仅输出视差图，`float32`，px |
| `compute_pointcloud(depth, color=None) -> np.ndarray` | 生成 `N×3` 点云（m） |
| `rectify(pair) -> tuple` | 返回极线校正后的左右图 |

## C API

```c
#include "lingmou/lm_camera.h"

lm_camera_t *cam = lm_open("/dev/video0", "/dev/video2", 1280, 1080, 30);
lm_load_calib(cam, "/opt/lingmou/calib/stereo_calib.yaml");
lm_start(cam);

lm_frame_pair_t pair;
if (lm_grab(cam, &pair, 1000) == LM_OK) {
    printf("ts=%llu frame=%u\n", pair.timestamp, pair.frame_id);
    lm_release(&pair);
}
lm_close(cam);
```

| 函数 | 说明 | 返回码 |
| --- | --- | --- |
| `lm_open(left, right, w, h, fps)` | 打开相机 | `lm_camera_t*`，失败返回 `NULL` |
| `lm_close(cam)` | 关闭相机 | — |
| `lm_load_calib(cam, path)` | 加载标定文件 | `LM_OK` / `LM_E_CALIB` |
| `lm_start(cam)` / `lm_stop(cam)` | 启停数据流 | `LM_OK` / `LM_E_IO` |
| `lm_grab(cam, &pair, timeout_ms)` | 取一帧对 | `LM_OK` / `LM_E_TIMEOUT` |
| `lm_release(&pair)` | 释放帧缓冲 | — |
| `lm_set_exposure(cam, us)` | 设置曝光 | `LM_OK` / `LM_E_PARAM` |
| `lm_set_mode(cam, mode)` | 切换模式 | `LM_OK` / `LM_E_PARAM` |
| `lm_version()` | SDK 版本字符串 | `const char*` |

## ROS 2 接口

### 节点：`lingmou_camera`

| 参数 | 类型 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `left_device` | string | `/dev/video0` | 左目设备节点 |
| `right_device` | string | `/dev/video2` | 右目设备节点 |
| `width` | int | 1280 | 图像宽度 |
| `height` | int | 1080 | 图像高度 |
| `framerate` | int | 30 | 帧率 |
| `calib_file` | string | `/opt/lingmou/calib/stereo_calib.yaml` | 标定文件 |
| `enable_depth` | bool | `true` | 是否启动深度计算 |
| `enable_pointcloud` | bool | `true` | 是否发布点云 |
| `exposure_us` | int | 0 | 固定曝光，0 为自动 |
| `trigger_mode` | string | `free` | `free` / `slave` |
| `frame_id` | string | `camera_link` | 坐标系名称 |

### 话题

| 话题 | 类型 | 方向 | 频率 |
| --- | --- | --- | --- |
| `/lingmou/left/image_raw` | `sensor_msgs/Image` | 发布 | 30 Hz |
| `/lingmou/right/image_raw` | `sensor_msgs/Image` | 发布 | 30 Hz |
| `/lingmou/left/camera_info` | `sensor_msgs/CameraInfo` | 发布 | 30 Hz |
| `/lingmou/right/camera_info` | `sensor_msgs/CameraInfo` | 发布 | 30 Hz |
| `/lingmou/depth` | `sensor_msgs/Image`（16UC1） | 发布 | 30 Hz |
| `/lingmou/pointcloud` | `sensor_msgs/PointCloud2` | 发布 | 30 Hz |
| `/lingmou/imu` | `sensor_msgs/Imu` | 发布 | 200 Hz |
| `/lingmou/set_exposure` | `std_srvs/SetBool` | 订阅 | 按需 |
| `/lingmou/trigger` | `std_msgs/Empty` | 订阅 | 按需 |

### 启动文件

```bash
ros2 launch lingmou_camera stereo.launch.py \
  width:=1280 height:=1080 framerate:=30 enable_depth:=true
```

## I²C 寄存器

传感器 SCCB 地址（7 位）：IMX219 为 `0x10`，SC132GS 为 `0x30`。下表以 SC132GS 为例，写入需通过 SDK 或 `lm_i2c_write()` 完成，**不建议**直接操作。

| 寄存器 | 名称 | 默认值 | 说明 |
| --- | --- | --- | --- |
| `0x0100` | MODE_SELECT | 0x00 | 0x01 进入工作模式 |
| `0x0103` | SOFT_RESET | 0x00 | 写 0x01 软复位 |
| `0x300A` | HTS_H | — | 行周期高字节（只读） |
| `0x3208` | GROUP_HOLD | 0x00 | 分组曝光控制 |
| `0x3500` | EXPO_H | — | 曝光高字节 |
| `0x3501` | EXPO_M | — | 曝光中字节 |
| `0x3502` | EXPO_L | — | 曝光低字节（低 4 位） |
| `0x3508` | GAIN_H | — | 模拟增益高字节 |
| `0x3509` | GAIN_L | — | 模拟增益低字节 |
| `0x3E00` | TRIG_MODE | 0x00 | 0x01 从模式（外触发） |
| `0x3E01` | SYNC_DELAY | 0x00 | 触发到曝光的延时（行） |

!!! note "寄存器以传感器手册为准"
    上表为 SC132GS 常用寄存器摘要；IMX219 的寄存器定义不同，请参阅对应《IMX219 Datasheet》。不同固件版本可能存在差异。

## 触发模式

| 模式 | 行为 | 适用场景 |
| --- | --- | --- |
| `free`（自由运行） | 相机按设定帧率自主曝光 | 单机使用、调试 |
| `slave`（从模式） | 收到 `TRIG_IN` 上升沿后曝光一次 | 多传感器硬同步 |

从模式时序要求：

```
TRIG_IN  ──┐         ┌─────────┐         ┌──
           └─────────┘         └─────────┘
           <-- 脉宽 ≥ 10 μs -->
SYNC_OUT ─────┐                   ┌──────────
              └───────────────────┘
              <-- 曝光窗口（由曝光时间决定） -->
```

- 触发频率上限：30 Hz @ 1280×1080，120 Hz @ 640×480
- 触发抖动：< 10 μs
- 未收到触发时相机不输出图像（不会重复上一帧）

## 错误码

| 错误码 | 名称 | 含义 | 处理建议 |
| --- | --- | --- | --- |
| 0 | `LM_OK` | 成功 | — |
| -1 | `LM_E_IO` | 设备打开 / 读写失败 | 检查 `/dev/video*` 与权限 |
| -2 | `LM_E_PARAM` | 参数非法 | 检查分辨率、帧率组合 |
| -3 | `LM_E_TIMEOUT` | 取帧超时 | 检查触发信号、曝光时间 |
| -4 | `LM_E_CALIB` | 标定文件缺失或格式错误 | 重新生成 yaml |
| -5 | `LM_E_NOMEM` | 内存不足 | 降低分辨率或减少缓冲 |
| -6 | `LM_E_NOTSYNC` | 左右目帧号不一致 | 改用硬件触发 |
| -7 | `LM_E_BUSY` | 设备被占用 | `fuser -k /dev/video0` |

## 版本兼容

| SDK 版本 | 相机固件 | 系统要求 | 说明 |
| --- | --- | --- | --- |
| 1.0.x | ≥ 1.0.0 | RDK X5 Ubuntu 22.04 ≥ 3.0.0 | 首个正式版 |
