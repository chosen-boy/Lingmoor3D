# 相机标定

双目相机的深度精度**几乎完全取决于标定质量**。灵眸 3D 出厂已完成标定，标定文件随工作空间放在 `~/lings_ws/src/hobot_mipi_cam/config/x5/`，由启动项通过 `stereo_calib_file_path` 指定。下列情况需要重新标定：

- 拆卸或更换过镜头、改变了基线
- 相机经历过跌落、强振动或高低温循环
- 深度图整体偏斜、同一平面测距值不一致
- 更换了分辨率模式（内参与分辨率绑定）

## 标定原理

需要求解两组参数：

| 参数 | 含义 | 输出 |
| --- | --- | --- |
| 内参 `intrinsics`、畸变 `distortion_coeffs` | 单目焦距、主点、径向畸变 | 左右目各一组 |
| 外参 `T_cn_cnm1` | 右目相对左目的旋转与平移（4×4） | 一组，平移向量的模即基线 |

极线校正后左右目同名点位于同一水平行，视差 `d = x_L − x_R`，深度 `Z = f · B / d`。

![双目测距原理](assets/images/stereo-principle.svg){ .doc-figure }

## 标定文件与启动项的对应

| 启动项 | 标定文件（`config/x5/` 下） |
| --- | --- |
| `imx219_1280_704_plus`（默认） | `imx219_1280x704_stereonet.yaml` |
| `imx219_640x352` | `imx219_640x352_stereonet.yaml` |
| `sc123_1280x704` | `sc123gs_1280_704_G.yaml` |
| `sc123_640x352_160` | `sc123gs_640_352_G.yaml` |
| `sc123_640x352_200` | `sc123gs_640_352_200_G.yaml` |
| `run_stereo` | `sc123gs_640_352_G.yaml`（`calib_method=none` 时仅作 CameraInfo 参考） |

!!! note "标定文件与相机一一对应"
    标定文件与**具体这台相机**绑定，不能在不同相机之间混用。多台相机请按序列号区分备份，例如 `imx219_1280x704_stereonet_LM3D2601001.yaml`。

## 一、准备标定板

推荐使用 **OpenCV 标准棋盘格**：

| 项目 | 建议值 |
| --- | --- |
| 图案 | 棋盘格 9 × 6 内角点（即 10 × 7 方格） |
| 方格边长 | 20 mm（A3 纸）或 25 mm（A2 纸） |
| 材质 | 哑光相纸 / 铝板裱贴，**避免反光** |
| 平整度 | 翘曲 < 1 mm，建议贴硬板 |

标定板文件见 [相关资料](resources.md)。打印后**实测方格边长**并用于标定计算。

## 二、采集标定图像

### 方式 A：网页标定程序（推荐）

工作空间自带 `src/calib_web.py`，控制台可一键启停（端口 5000），订阅话题自动跟随本机身份（`/image_combine_raw<后缀>`）：

1. 在控制台「附加服务」中启动 **网页标定**，或手动执行：

   ```bash
   source ~/lings_ws/src/lings_env.sh
   bash ~/lings_ws/src/run_calib_web.sh
   ```

2. 浏览器打开 `http://<板子IP>:5000/`，页面显示实时拼接画面
3. 把标定板放在画面中，按回车（或点「捕获」）保存一对图像；`/download` 可打包 zip 下载

采集要求：

- **20 ~ 30 组**有效图像对，覆盖画面中心与四角
- 标定板相对相机：俯仰 −30° ~ +30°、偏航 −30° ~ +30°、滚转 −20° ~ +20°
- 距离覆盖 0.3 m / 0.6 m / 1.0 m 三档
- 标定板占画面 1/3 ~ 2/3，**必须完整可见**
- 环境光均匀，避免过曝（棋盘格黑白交界处不能糊）

!!! tip "必须用当前启动项的分辨率采集"
    标定文件与分辨率绑定。标定 `imx219_1280_704_plus` 时，采集到的拼接图是 1280 × 1408（上下各 1280 × 704），左右目各取 1280 × 704；不要用子码流的 1632 × 1232 去标主码流。

### 方式 B：自定义采集脚本

若已有自己的取流程序，也可以直接保存左右目 PNG 对，命名如 `pairs/00_L.png`、`pairs/00_R.png`，再送入标定计算。

## 三、计算标定参数

可用 Kalibr 或 OpenCV `stereoCalibrate` 计算内参、畸变与 `T_cn_cnm1`。下面给出一份 OpenCV 计算脚本（棋盘格 9 × 6，方格边长按实测填写）：

```python
import cv2, glob, numpy as np

PATTERN = (9, 6)      # 内角点列数, 行数
SQUARE  = 20.0        # 方格边长 mm（务必实测）

criteria = (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 30, 1e-3)
objp = np.zeros((PATTERN[0] * PATTERN[1], 3), np.float32)
objp[:, :2] = np.mgrid[0:PATTERN[0], 0:PATTERN[1]].T.reshape(-1, 2) * SQUARE

obj_pts, pts_l, pts_r, size = [], [], [], None
for pl in sorted(glob.glob("pairs/*_L.png")):
    pr = pl.replace("_L.png", "_R.png")
    il, ir = cv2.imread(pl, 0), cv2.imread(pr, 0)
    if il is None or ir is None:
        continue
    size = il.shape[::-1]
    ok1, cl = cv2.findChessboardCorners(il, PATTERN, None)
    ok2, cr = cv2.findChessboardCorners(ir, PATTERN, None)
    if not (ok1 and ok2):
        print("跳过（未检出角点）:", pl); continue
    cl = cv2.cornerSubPix(il, cl, (11, 11), (-1, -1), criteria)
    cr = cv2.cornerSubPix(ir, cr, (11, 11), (-1, -1), criteria)
    obj_pts.append(objp); pts_l.append(cl); pts_r.append(cr)

print("有效图像对:", len(obj_pts))
assert len(obj_pts) >= 10, "有效图像对不足，请重新采集"

rms1, K1, D1, _, _ = cv2.calibrateCamera(obj_pts, pts_l, size, None, None)
rms2, K2, D2, _, _ = cv2.calibrateCamera(obj_pts, pts_r, size, None, None)
rms, K1, D1, K2, D2, R, T, E, F = cv2.stereoCalibrate(
    obj_pts, pts_l, pts_r, K1, D1, K2, D2, size,
    flags=cv2.CALIB_FIX_INTRINSIC, criteria=criteria)

print(f"左目重投影误差 : {rms1:.4f} px")
print(f"右目重投影误差 : {rms2:.4f} px")
print(f"双目重投影误差 : {rms:.4f} px")
print(f"基线长度       : {np.linalg.norm(T):.3f} mm")
np.savez("stereo_calib.npz", K1=K1, D1=D1, K2=K2, D2=D2, R=R, T=T, size=size)
```

### 结果判定

| 指标 | 优秀 | 合格 | 需重标 |
| --- | --- | --- | --- |
| 双目重投影误差 | < 0.15 px | < 0.30 px | > 0.50 px |
| 基线长度偏差 | < 0.05 mm | < 0.15 mm | > 0.30 mm |
| 左右目焦距差异 | < 0.3 % | < 1 % | > 2 % |

## 四、写入标定文件

StereoNet 读取的是 **Kalibr 风格双目 YAML**，格式如下：

```yaml
%YAML:1.0
stereo0:
  cam0:
    cam_overlaps: [1]
    camera_model: pinhole
    distortion_model: equidistant
    intrinsics: [fx, fy, cx, cy]
    distortion_coeffs: [k1, k2, k3, k4]
    resolution: [1280, 704]
    rostopic: /cam0/image_raw
  cam1:
    T_cn_cnm1:
      - [r00, r01, r02, tx]
      - [r10, r11, r12, ty]
      - [r20, r21, r22, tz]
      - [0.0, 0.0, 0.0, 1.0]
    cam_overlaps: [0]
    camera_model: pinhole
    distortion_model: equidistant
    intrinsics: [fx, fy, cx, cy]
    distortion_coeffs: [k1, k2, k3, k4]
    resolution: [1280, 704]
    rostopic: /cam1/image_raw
    fov_scale: 0.62
```

| 字段 | 说明 |
| --- | --- |
| `intrinsics` | `[fx, fy, cx, cy]`，单位像素 |
| `distortion_model` | `equidistant`（鱼眼 / 广角模型）或 `radtan` |
| `distortion_coeffs` | 与模型对应的 4 个系数 |
| `resolution` | `[width, height]`，必须与当前主码流一致 |
| `T_cn_cnm1` | 右目相对左目的 4×4 变换矩阵，平移单位与标定计算一致（通常为 m） |
| `fov_scale` | 视场裁剪系数，默认 `0.62` |

!!! note "两种标定文件不要混用"
    `config/x5/` 下还有 `imx219_1632x1232_G.yaml` 等 OpenCV 风格（`left_camera_matrix` / `R` / `T`）的标定文件，那是给驱动侧 `mipi_camera_calibration_file_path` 发布 CameraInfo 用的；StereoNet 的 `stereo_calib_file_path` 用上面的 Kalibr 格式。

### 如何生效

- **在线编辑（推荐）**：控制台「标定文件」卡片可直接查看、编辑、下载当前启动项的标定文件；保存前会自动备份为 `<文件名>.bak`，改完**重启相机**生效
- **命令行替换**：把文件放到 `~/lings_ws/src/hobot_mipi_cam/config/x5/` 对应位置，然后在控制台重启相机
- **临时指定**：手动运行脚本时加 `--stereo_calib_file_path /path/to/your.yaml`

## 五、验证标定结果

### 1. 极线校正检查

StereoNet 会发布校正后的左右图 `/StereoNetNode<后缀>/rectify_left_image` 与 `rectify_right_image`。校正正确时，同一物体在左右图中的纵坐标应基本一致（差值 < 1 px）。可在 PC 上用 `rqt_image_view` 或订阅话题叠加检查。

### 2. 深度图检查

打开 8000 端口网页预览：

- 对着平整墙面，深度伪彩应均匀；出现**倾斜渐变**通常是外参不准
- 把标定板放在已知距离，读取中心区域深度中位数并与实际距离比对，误差应在 2 % 以内
- 若深度整体偏大 / 偏小同一比例，检查基线（`T`）与 `intrinsics` 是否填错

### 3. 现场诊断

```bash
bash ~/lings_ws/src/diag_stereo.sh
```

确认 `mipi_cam` 与 `stereonet` 话题名、QoS 正常，排除链路问题后再判断标定。

## 常见问题

| 问题 | 原因 | 处理 |
| --- | --- | --- |
| 重投影误差 > 0.5 px | 标定板姿态单一 / 图像模糊 | 增加姿态与距离多样性，避免运动模糊 |
| 基线算出 65 mm 或 69 mm | 方格边长填错 | 实测打印后的方格边长（标称基线 67 mm） |
| 只有部分图像对有效 | 标定板被裁切 / 反光 | 保证完整可见，改用哑光材质 |
| 深度图整体偏斜 | 外参不准或标定板不平 | 重标，检查标定板翘曲 |
| 换分辨率后深度错乱 | 标定文件 `resolution` 与主码流不匹配 | 用对应分辨率重新标定，或换用对应启动项 |
| 网页标定页一直「等待图像」 | 话题没对上 / 相机未启动 | 先启动相机；确认 `run_calib_web.sh` 已 source `lings_env.sh` |
