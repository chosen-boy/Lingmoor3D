# 相机标定

双目相机的深度精度**几乎完全取决于标定质量**。灵眸 S80 出厂已完成标定并随货提供 `stereo_calib.yaml`，但下列情况需要重新标定：

- 拆卸或更换过镜头、改变了基线
- 相机经历过跌落、强振动或高低温循环
- 深度图整体偏斜、同一平面测距值不一致
- 更换了分辨率模式（部分参数需重新拟合）

## 标定原理

需要求解两组参数：

| 参数 | 含义 | 输出 |
| --- | --- | --- |
| 内参 <i>K</i>、畸变 <i>D</i> | 单目焦距、主点、径向 / 切向畸变 | 左右目各一组 |
| 外参 <i>R</i>、<i>T</i> | 右目相对左目的旋转与平移 | 一组，平移向量的模即基线 |

标定后由 `stereoRectify` 生成极线校正映射，使左右目图像同名点位于同一水平行，此时视差 <b>d = x<sub>L</sub> − x<sub>R</sub></b>，深度 <b>Z = f · B / d</b>。

![双目测距原理](assets/images/stereo-principle.svg){ .doc-figure }

## 一、准备标定板

推荐使用**棋盘格**（OpenCV 标准）：

| 项目 | 建议值 |
| --- | --- |
| 图案 | 棋盘格 9 × 6 内角点（即 10 × 7 方格） |
| 方格边长 | 20 mm（A3 纸）或 25 mm（A2 纸） |
| 材质 | 哑光相纸 / 铝板裱贴，**避免反光** |
| 平整度 | 翘曲 < 1 mm，建议贴硬板 |

标定板文件见 [相关资料](resources.md)（可直接 A3 打印，打印后**实测方格边长**并替换脚本中的 `SQUARE`）。

## 二、采集标定图像

采集要求：

- **20 ~ 30 组**有效图像对，覆盖画面中心与四角
- 标定板相对相机：俯仰 −30° ~ +30°、偏航 −30° ~ +30°、滚转 −20° ~ +20°
- 距离覆盖 0.3 m / 0.6 m / 1.0 m 三档
- 标定板占画面 1/3 ~ 2/3，**必须完整可见**
- 环境光均匀，避免过曝（棋盘格黑白交界处不能糊）

采集脚本（按空格存一对，`q` 退出）：

```python
import cv2, os, time

os.makedirs("pairs", exist_ok=True)

def open_cam(dev):
    pipe = (f"v4l2src device={dev} io-mode=dmabuf ! "
            "video/x-raw,width=1280,height=1080,framerate=30/1 ! "
            "videoconvert ! appsink")
    return cv2.VideoCapture(pipe, cv2.CAP_GSTREAMER)

left, right = open_cam("/dev/video0"), open_cam("/dev/video2")
time.sleep(1.5)
n = 0
while True:
    ok1, fl = left.read()
    ok2, fr = right.read()
    if not (ok1 and ok2):
        break
    cv2.imshow("left", fl)
    cv2.imshow("right", fr)
    key = cv2.waitKey(1) & 0xFF
    if key == 32:                                  # 空格保存
        cv2.imwrite(f"pairs/{n:02d}_L.png", fl)
        cv2.imwrite(f"pairs/{n:02d}_R.png", fr)
        print("已保存", n); n += 1
    elif key == ord("q"):
        break

left.release(); right.release(); cv2.destroyAllWindows()
print("共采集", n, "对")
```

## 三、执行标定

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

# 单目标定
rms1, K1, D1, _, _ = cv2.calibrateCamera(obj_pts, pts_l, size, None, None)
rms2, K2, D2, _, _ = cv2.calibrateCamera(obj_pts, pts_r, size, None, None)

# 双目标定（固定内参，只优化外参）
rms, K1, D1, K2, D2, R, T, E, F = cv2.stereoCalibrate(
    obj_pts, pts_l, pts_r, K1, D1, K2, D2, size,
    flags=cv2.CALIB_FIX_INTRINSIC, criteria=criteria)

print(f"左目重投影误差 : {rms1:.4f} px")
print(f"右目重投影误差 : {rms2:.4f} px")
print(f"双目重投影误差 : {rms:.4f} px")
print(f"基线长度       : {np.linalg.norm(T):.3f} mm")
np.savez("stereo_calib.npz", K1=K1, D1=D1, K2=K2, D2=D2, R=R, T=T, size=size)
print("已保存 stereo_calib.npz")
```

### 结果判定

| 指标 | 优秀 | 合格 | 需重标 |
| --- | --- | --- | --- |
| 双目重投影误差 | < 0.15 px | < 0.30 px | > 0.50 px |
| 基线长度偏差 | < 0.05 mm | < 0.15 mm | > 0.30 mm |
| 左右目焦距差异 | < 0.3 % | < 1 % | > 2 % |

## 四、标定文件格式

将结果写入 `stereo_calib.yaml`，SDK 默认从 `/opt/lingmou/calib/stereo_calib.yaml` 读取：

```yaml
# 灵眸 S80 双目标定文件
# 生成时间: 2026-01-01 10:00:00
# 标定板  : 9x6, 20.0 mm
image_width: 1280
image_height: 1080
baseline_mm: 80.012
reprojection_error: 0.18

left:
  camera_matrix:
    rows: 3
    cols: 3
    data: [568.21, 0.0, 639.42,
           0.0, 568.05, 541.87,
           0.0, 0.0, 1.0]
  distortion_model: plumb_bob
  distortion_coefficients:
    rows: 1
    cols: 5
    data: [-0.31245, 0.10233, 0.00021, -0.00034, 0.0]

right:
  camera_matrix:
    rows: 3
    cols: 3
    data: [567.98, 0.0, 638.91,
           0.0, 567.80, 542.13,
           0.0, 0.0, 1.0]
  distortion_model: plumb_bob
  distortion_coefficients:
    rows: 1
    cols: 5
    data: [-0.31088, 0.09987, 0.00018, 0.00012, 0.0]

# 右目相对左目的外参
rotation:
  rows: 3
  cols: 3
  data: [0.999998, 0.00124, -0.00101,
         -0.00124, 0.999999, 0.00032,
         0.00101, -0.00032, 1.0]
translation:            # 单位 mm，指向右目
  rows: 3
  cols: 1
  data: [-80.012, 0.041, 0.118]
```

!!! tip "标定文件放哪里"
    - 系统级：`/opt/lingmou/calib/stereo_calib.yaml`（所有用户可读）
    - 用户级：`~/.config/lingmou/stereo_calib.yaml`（优先级更高）
    - 指定路径：环境变量 `LM_CALIB_FILE=/path/to/file.yaml`

## 五、验证标定结果

### 1. 极线校正检查

校正后，同一物体在左右图中的**纵坐标应基本一致**（差值 < 1 px）。可用下面的脚本叠加检查：

```python
import cv2, numpy as np
calib = np.load("stereo_calib.npz")
K1, D1, K2, D2, R, T = (calib[k] for k in ("K1","D1","K2","D2","R","T"))

il, ir = cv2.imread("left.png"), cv2.imread("right.png")
h, w = il.shape[:2]
R1, R2, P1, P2, Q, _, _ = cv2.stereoRectify(K1, D1, K2, D2, (w, h), R, T, alpha=0)
m1 = cv2.initUndistortRectifyMap(K1, D1, R1, P1, (w, h), cv2.CV_16SC2)
m2 = cv2.initUndistortRectifyMap(K2, D2, R2, P2, (w, h), cv2.CV_16SC2)
rl, rr = cv2.remap(il, *m1, cv2.INTER_LINEAR), cv2.remap(ir, *m2, cv2.INTER_LINEAR)

# 左右图叠加，极线校正正确时同一物体的边缘应水平对齐
blend = cv2.addWeighted(rl, 0.5, rr, 0.5, 0)
for y in range(0, h, 60):
    cv2.line(blend, (0, y), (w, y), (0, 255, 0), 1)
cv2.imwrite("rectify_check.png", blend)
```

### 2. 实测距离校验

把标定板置于 1 m 处，读取中心区域深度中位数，与实际距离比对：

```bash
lm_depth_probe --distance 1000   # 输出测量值，误差应 < 1 %
```

### 3. 平面度检查

对着一面平整墙面，深度图上同一平面的颜色应均匀。若出现**倾斜渐变**，通常是外参 <i>R</i> 不准，需重标。

## 常见问题

| 问题 | 原因 | 处理 |
| --- | --- | --- |
| 重投影误差 > 0.5 px | 标定板姿态单一 / 图像模糊 | 增加姿态与距离多样性，避免运动模糊 |
| 基线算出 79 mm 或 81 mm | 方格边长填错 | 实测打印后的方格边长 |
| 只有部分图像对有效 | 标定板被裁切 / 反光 | 保证完整可见，改用哑光材质 |
| 深度图整体偏斜 | 外参不准或标定板不平 | 重标，检查标定板翘曲 |
| 校正后图像黑边很大 | `alpha=0` 裁剪 | 改用 `alpha=1` 保留全部像素（需同步修改映射） |
| 换分辨率后深度错乱 | 内参与分辨率绑定 | 按新模式重新标定或按比例缩放内参 |
