# 快速开始

本页用 10 分钟完成从接线到输出第一张深度图的全流程。开始前请确认已完成 [安装连接](install.md)。

## 前提条件

- RDK X5 已烧录 **Ubuntu 22.04 + TROS** 系统镜像，能正常 SSH 登录（见 [开发环境搭建](environment.md)）
- 灵眸 3D 已连接到 RDK X5 的 `CAM0`，`i2cdetect` 能读到传感器地址
- 已安装 `v4l-utils`、`gstreamer1.0-tools`（系统镜像默认包含）

## 第 1 步：确认设备节点

```bash
# 查看视频节点
ls -l /dev/video*

# 查看每个节点的能力，确认分辨率与格式
v4l2-ctl --list-devices
v4l2-ctl -d /dev/video0 --list-formats-ext
```

灵眸 3D 上电后通常生成 4 个节点：

| 节点 | 对应 | 用途 |
| --- | --- | --- |
| `/dev/video0` | 左目 | 图像采集 |
| `/dev/video1` | 左目 | 元数据（曝光、时间戳） |
| `/dev/video2` | 右目 | 图像采集 |
| `/dev/video3` | 右目 | 元数据 |

!!! tip "节点号与分辨率"
    - 若插入了 USB 摄像头，节点号可能后移，以 `v4l2-ctl --list-devices` 输出的名称顺序为准。
    - 本页示例统一使用 `1280×1080`（SC132GS 模式）。**默认 IMX219 请改为 `1920×1080`**，或按 `v4l2-ctl -d /dev/video0 --list-formats-ext` 的实际输出填写。

## 第 2 步：预览图像

=== "GStreamer 预览（推荐）"

    ```bash
    # 左目
    gst-launch-1.0 v4l2src device=/dev/video0 io-mode=dmabuf ! \
      'video/x-raw,width=1280,height=1080,framerate=30/1' ! \
      videoconvert ! xvimagesink sync=false

    # 右目（另开一个终端）
    gst-launch-1.0 v4l2src device=/dev/video2 io-mode=dmabuf ! \
      'video/x-raw,width=1280,height=1080,framerate=30/1' ! \
      videoconvert ! xvimagesink sync=false
    ```

=== "保存为图片"

    ```bash
    # 抓取一帧左目图像
    gst-launch-1.0 v4l2src device=/dev/video0 num-buffers=1 ! \
      'video/x-raw,width=1280,height=1080' ! \
      videoconvert ! jpegenc ! filesink location=left.jpg
    ```

=== "OpenCV 预览"

    ```python
    import cv2

    cap = cv2.VideoCapture(
        "v4l2src device=/dev/video0 io-mode=dmabuf ! "
        "video/x-raw,width=1280,height=1080,framerate=30/1 ! "
        "videoconvert ! appsink",
        cv2.CAP_GSTREAMER,
    )
    while True:
        ok, frame = cap.read()
        if not ok:
            break
        cv2.imshow("left", frame)
        if cv2.waitKey(1) == 27:
            break
    cap.release()
    cv2.destroyAllWindows()
    ```

图像正常时应满足：**画面清晰、无绿屏 / 花屏、左右目亮度接近、无明显偏色**。

## 第 3 步：同步采集双目图像对

```python
import cv2, time

def open_cam(dev, w=1280, h=1080, fps=30):
    pipe = (f"v4l2src device={dev} io-mode=dmabuf ! "
            f"video/x-raw,width={w},height={h},framerate={fps}/1 ! "
            "videoconvert ! appsink")
    cap = cv2.VideoCapture(pipe, cv2.CAP_GSTREAMER)
    if not cap.isOpened():
        raise RuntimeError(f"无法打开 {dev}")
    return cap

left, right = open_cam("/dev/video0"), open_cam("/dev/video2")
time.sleep(1.0)                       # 等待自动曝光稳定

for _ in range(10):                   # 丢弃前 10 帧，避开启动阶段
    left.read(); right.read()

ok1, img_l = left.read()
ok2, img_r = right.read()
assert ok1 and ok2, "取帧失败"

cv2.imwrite("left.png", img_l)
cv2.imwrite("right.png", img_r)
print("已保存 left.png / right.png", img_l.shape, img_r.shape)

left.release(); right.release()
```

!!! warning "关于“同步”"
    上面的脚本是**软件近似同步**：两路各取最新一帧，时间差可达一帧（33 ms）。静态场景完全够用；**运动场景**请使用硬件同步（外触发）或 TROS 的同步采集节点，见 [深度感知与点云](depth.md#四同步采集)。

## 第 4 步：输出深度图

=== "TROS 节点（推荐）"

    ```bash
    # 终端 1：启动双目采集
    ros2 launch mipi_cam mipi_cam.launch.py \
      mipi_image_width:=1280 mipi_image_height:=1080 \
      mipi_dual_channel:=True

    # 终端 2：启动双目深度估计（BPU 加速）
    ros2 launch hobot_stereonet hobot_stereonet.launch.py
    ```

    在 PC 端用 `rviz2` 订阅 `/StereoNetNode/stereonet_depth`（深度图）与
    `/StereoNetNode/stereonet_pointcloud2`（点云）查看结果。

=== "Python + OpenCV"

    ```python
    import cv2, numpy as np

    # 需先完成标定，得到左右目内参与双目外参（见《相机标定》）
    calib = np.load("stereo_calib.npz")
    K1, D1, K2, D2 = calib["K1"], calib["D1"], calib["K2"], calib["D2"]
    R, T = calib["R"], calib["T"]
    B = abs(T[0][0])                      # 基线（mm）

    img_l = cv2.imread("left.png")
    img_r = cv2.imread("right.png")

    # 极线校正
    R1, R2, P1, P2, Q, _, _ = cv2.stereoRectify(
        K1, D1, K2, D2, img_l.shape[:2], R, T, alpha=0)
    m1 = cv2.initUndistortRectifyMap(K1, D1, R1, P1, img_l.shape[:2], cv2.CV_16SC2)
    m2 = cv2.initUndistortRectifyMap(K2, D2, R2, P2, img_r.shape[:2], cv2.CV_16SC2)
    rect_l = cv2.remap(img_l, *m1, cv2.INTER_LINEAR)
    rect_r = cv2.remap(img_r, *m2, cv2.INTER_LINEAR)

    # SGBM 计算视差
    sgbm = cv2.StereoSGBM_create(
        minDisparity=0, numDisparities=256, blockSize=5,
        P1=8 * 5 * 5, P2=32 * 5 * 5, disp12MaxDiff=1,
        uniquenessRatio=10, speckleWindowSize=100, speckleRange=2,
        preFilterCap=63, mode=cv2.STEREO_SGBM_MODE_SGBM_3WAY)
    disp = sgbm.compute(rect_l, rect_r).astype(np.float32) / 16.0

    # 视差转深度（单位与基线一致，此处为 mm）
    f = P1[0, 0]
    depth = np.zeros_like(disp)
    valid = disp > 0
    depth[valid] = f * B / disp[valid]

    vis = cv2.applyColorMap(
        cv2.convertScaleAbs(disp, alpha=255.0 / 256), cv2.COLORMAP_JET)
    cv2.imwrite("depth_vis.png", vis)
    print("深度范围 %.1f ~ %.1f mm" % (depth[valid].min(), depth[valid].max()))
    ```

## 第 5 步：外触发（可选）

多传感器同步时，由主控（如 RDK X5 的 PWM/GPIO）输出 3.3 V 方波到相机 `TRIG_IN`：

```bash
# 以 30 Hz 触发为例，使用 RDK X5 40Pin 上的 GPIO（需先导出引脚）
gpioset gpiochip0 4=1
```

或在 SDK 中配置为**从模式**：相机仅在收到触发上升沿时曝光一次。参数说明见 [API 参考](api.md#触发模式)。

## 验证清单

| 检查项 | 期望结果 | 不通过时 |
| --- | --- | --- |
| 状态指示灯 | 常亮 | 检查供电与 FPC 方向 |
| `i2cdetect` | 显示 `0x10`（IMX219）或 `0x30`（SC132GS） | 见 [FAQ](faq.md#检测不到相机) |
| 预览画面 | 清晰、无花屏 | 降低 MIPI 速率或缩短排线 |
| 左右目亮度 | 差异 < 10 % | 检查自动曝光是否同步 |
| 深度图 | 有彩色深度、无明显空洞 | 重新标定 / 增加纹理 |
| 深度数值 | 与实际距离误差 < 2 % | 见 [相机标定](calibration.md) |

全部通过后，可继续阅读 [相机标定](calibration.md) 与 [深度感知与点云](depth.md)。
