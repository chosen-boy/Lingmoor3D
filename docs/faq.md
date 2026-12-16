# 产品 FAQ

## 检测不到相机

**现象**：上电后 `i2cdetect -y -r 6` 全为 `--`，或 `ls /dev/video*` 只有板载节点，控制台启动项日志报 sensor 初始化失败。

按顺序排查：

1. **FPC 方向**：金手指是否朝向连接器触点？是否插到底？卡扣是否压紧？——这是最高频原因，占 70 % 以上。
2. **是否接在 CAM0**：灵眸 3D 默认设备树绑定 `CAM0`。接在 `CAM1` 需修改设备树或使用 `cam1` 版本的 overlay。
3. **I²C 总线号**：不同镜像版本 CAM0 可能挂在 `i2c-6` 或 `i2c-7`，两个都试一次：
   ```bash
   for i in 6 7; do echo "== i2c-$i =="; i2cdetect -y -r $i; done
   ```
4. **供电**：5 V 电源是否为 5 A？供电不足会导致 sensor 复位失败，现象是 `dmesg` 里有 `sc132 probe failed` / `imx219 probe failed`。
5. **排线损坏**：换一根排线测试。FPC 反复弯折后内部断线是常见故障。
6. **内核日志**：
   ```bash
   dmesg | grep -iE "imx219|sc132|i2c|mipi|csi" | tail -40
   ```
   若出现 `i2c transfer timeout`，多为排线接触不良或上拉电阻异常。
7. **驱动 sensor 配置名**：IMX219 双目模组需要显式指定 `mipi_video_device=imx219-1632x1232-30fps`（默认启动脚本已配好）；若手动启动时留空，自动探测只会选中列表里第一个匹配的配置。看驱动日志是否出现 `dual mode force sensor config`。

## 网页控制台打不开 / 忘记密码

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 浏览器打不开 `http://<板子IP>/` | 地址不是相机 IP；网络不通；nginx 未部署或 8090 服务未起 | 确认地址为 `http://<相机IP>`（出厂默认 `192.168.0.13`），先 `ping` 验证；执行 `bash ~/lings_ws/src/deploy_www.sh`；`systemctl status nginx`；`curl http://127.0.0.1:8090/api/auth` |
| 能打开页面但提示未登录 / 密码错误 | 密码被改过 | 在板端执行 `cd ~/lings_ws/src && python3 passwd_tool.py show` 查看，或 `python3 passwd_tool.py reset` 重置为 `root` 后重启控制服务 |
| 改了密码不生效 | 控制服务未重启 | 重启 `camera_control_service.py` 或重启板子；密码优先级为 `--password` > `LINGS_PASSWORD` > `password.enc` > 默认 |
| 概览页显示相机未运行 | 启动项未启动或相机进程已停止 | 在「启动项」页点击「启动」，或在「相机状态」卡片点击「重启当前」 |
| 修改 IP 后页面断开 | 新 IP 已生效，旧地址不可访问 | 用**新 IP** 打开控制台，并在 **90 秒内**点击「保留设置」；超时未保留会自动回滚原 IP |
| 页面点「重新上电 / 同步代码」没反应 | 未配置免密 sudo | 执行 `bash ~/lings_ws/src/setup_permissions.sh` |

## 终端里 `ros2 topic list` 看不到任何话题

绝大多数是 **DDS 域不一致**：`lings_env.sh` 会按板子 IP 最后一段把 `ROS_DOMAIN_ID` 派生为 `100 + 后缀`，并给节点 / 话题加后缀。新开的终端没有 source，就停在默认域。

```bash
source ~/lings_ws/src/lings_env.sh
ros2 node list
ros2 topic list
```

仍看不到时运行只读诊断脚本，并把输出贴给技术支持：

```bash
bash ~/lings_ws/src/diag_stereo.sh > /tmp/diag.txt 2>&1
```

更多排查见 [时间同步与诊断](diagnostics.md)。

## rqt / rviz2 看不到画面

rqt 与 rviz2 不能直接查看该相机的画面：模型默认使用 **NV12** 格式编码，rqt 与 rviz2 没有适配该格式。**这不是相机故障**。

- 临时可视化调试：参考 `run_stereo_bgr8.sh`，在启动脚本中设置 `codec_in_format=bgr8`（多路预览为 `codec_in_format2=bgr8`）后启动
- 代价：实测切换 bgr8 后相机帧率会下降；NV12 是优化后的编码格式，对帧率敏感的场景保持默认 NV12
- 只想看深度伪彩与点云：直接用 8000 端口预览页与 8081 点云查看器，无需切换编码

## 多台相机互相干扰 / 通信冲突

多台相机的身份后缀相同时，DDS domain、节点名与话题名会冲突。在控制台「维护 → 身份后缀」为各相机设置不同后缀（或确认 IP 最后一段不同）并重启相机。详见 [多板隔离与网络](multi-board.md)。

## 切换启动项失败 / 提示相机被占用

控制服务是相机进程的**唯一 owner**。出现占用通常是：

- 手动在终端跑了 `run_*.sh` 没退出 → 停掉手动进程，或在控制台先「停止」
- `auto_start.launch.py` / `rc.local` 里还留着直接启动相机的命令 → 删掉，只保留启动控制服务
- 控制台显示「重启相机」后旧进程仍在 → 重启控制服务，它会先回收"外来"相机进程

```bash
# 查看谁在占用相机相关进程
pgrep -af 'mipi_cam|stereonet_model|hobot_codec|websocket'
```

## 网页预览看不到 4 路 / 画面全黑

- 预览页默认只开 1 路，左上角「路数」要选成 **4** 才会显示通道 0~3
- 通道 0/1 是子码流左右眼（依赖 `mipi_sub_stream_enable=True`）
- 通道 2/3 是主码流左右眼（依赖 `publish_origin_enable=True` 与 `main_stream_eyes=both`）
- 同时开两个预览窗口断流 → 确认用的是本仓库修改过的 `lings_websocket`（已把单连接改为集合广播）

## 图像异常（偏色 / 绿屏 / 花屏）

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| 整屏绿色 | ISP 未启用或 RAW 格式直出 | 检查 pipeline 是否经过 `vinc`/`isp` 节点 |
| 花屏 / 条纹 | MIPI 速率过高或排线过长 | 换短线，检查 FPC 是否插紧 |
| 偏紫 / 偏绿 | 白平衡未收敛 | 等待 3~5 秒，或固定 AWB 参数 |
| 局部模糊 | 镜头脏污或保护膜未撕 | 撕膜，用镜头纸 + 无水乙醇清洁 |
| 左右目亮度差大 | 自动曝光未同步 | 检查 `mipi_sw_ts_sync_enable=True` 且 `mipi_lpwm_enable=False`（IMX219） |
| 画面发灰 / 对比度低 | 组合图图像增强未开 | 启动脚本设 `mipi_image_enhance=True`，或在控制台热切换「图像增强」 |

## 左右目不同步 / 时间戳对不上

IMX219 双目模组没有硬件同步引脚，默认启动项使用**软件时间同步**。判断方法：

```bash
# 1. 打开驱动诊断日志，看 id_diff 与 ts_diff
bash ~/lings_ws/src/run_stereo_imx219_1280_704_plus_raw.sh --mipi_sw_ts_sync_debug True
# 期望：id_diff=0（无整帧偏移），ts_diff 稳定在 1~2 ms 量级

# 2. 比对三个话题的时间戳集合
cd ~/lings_ws && source src/lings_env.sh
python3 src/check_stereo_ts_sync.py
# 期望：unmatched == 0
```

- `id_diff` 达到 ±1 → 并发启动没生效，检查 `mipi_dual_start_parallel`（留空跟随软件同步开关）
- `ts_diff` 在十几毫秒以上来回跳 → 配对不稳定，检查 `mipi_sw_ts_sync_relock_period`
- 时间戳已一致但点云仍抖 → 多半不是同步问题，检查标定与纹理
- 高速运动场景需要真正同时曝光 → 选 SC132GS 版本并使用硬件同步（`run_stereo.sh`，`mipi_lpwm_enable=True`）

原理、参数与注意事项见 [时间同步与诊断](diagnostics.md)。

## 深度图大面积空洞

双目深度的固有短板：**无纹理区域无法匹配**。

| 场景 | 建议 |
| --- | --- |
| 白墙、纯色地面 | 增加环境光斜射照明，制造阴影纹理 |
| 玻璃、镜面 | 物理上无法测距，改用超声/ToF 融合 |
| 弱光 | 使用 IR 版本 + 850 nm 红外补光 |
| 强逆光 | 加遮光罩，降低曝光，启用 HDR |
| 远处（> 8 m） | 视差过小，超出可靠范围，属正常现象 |

也可以适当调整参数：

- 更换带不确定性输出的模型（如 `v2.4_int16_uncertainty`）并设置 `uncertainty_th > 0`（常用 0.05 ~ 0.30；值越大过滤越强，噪声越少但黑孔越多）
- 开启斑点滤波 `speckle_filter_enable=True`
- 开启 `mipi_image_enhance=True`（默认已开）提升弱纹理区域的对比度
- 适当降低 `pointcloud_downsample_step`（如 `1`）可得到更密的点云，但会增加算力与带宽消耗

## 深度帧率偏低 / 如何评估性能

- 节点默认 `render_perf=True`，会在运行目录写入 `performance_*.txt`，记录 `fps`、`latency`、`cpu_usage`、`bpu_usage`
- 用 `hrut_somstatus -n 10 -d 1` 或控制台「概览 → 系统资源」查看实时占用
- 典型深度帧率 15 ~ 25 fps，随模型版本、输入分辨率、网页预览路数（每路预览多一套编码与推流）以及同时运行的其它 BPU 模型变化
- 提速手段：换小分辨率启动项（如 `imx219_640x352`）、换 int8 模型、关闭多余预览通道（`sub_stream_eyes=left`、`main_stream_eyes=none`）、`infer_thread_num` 降到 1 释放 CPU

## 标定误差大于 0.5 怎么办

- 采集帧数量不足、角度单一或存在不合格帧时，重投影误差会超过 0.5
- 在标定工具中点击「打开筛选界面」，拖动阈值线剔除不合格照片后重新标定
- 不要直接应用超差结果；完整流程见 [相机标定](calibration.md)

## 深度数值不准

1. **先确认标定**：标定文件是否与当前启动项 / 分辨率匹配（见 [相机标定](calibration.md#标定文件与启动项的对应)）
2. **检查距离范围**：0.2 m 以内、10 m 以外误差会显著增大
3. **检查被测物**：小物体（< 5 cm）、细杆、透明物不适合双目测距
4. **预热**：开机后等待 5~10 分钟，传感器温度稳定后再做精密测量
5. **验证方法**：把标定板放在已知距离（如 1 m），在 8000 端口预览页读取中心区域深度中位数比对

若误差呈**比例性偏差**（如所有距离都偏大 5 %），通常是基线或焦距标定有误；若呈**随机抖动**，多为纹理不足或曝光不稳。

## 相机发热严重

- 正常工作温度：外壳 ≤ 55 ℃，传感器结温 ≤ 85 ℃
- 长时间高帧率运行时发热属正常现象，**不影响寿命**
- 若外壳烫手（> 65 ℃）：降低帧率、加装散热片或风扇，避免阳光直射
- 开发套件版的铝合金外壳本身即为散热体，安装时不要包裹泡棉

```bash
# 查看温度（控制台「系统信息」卡片也能看）
cat /sys/class/thermal/thermal_zone*/type /sys/class/thermal/thermal_zone*/temp
```

## 可以接第二台相机吗

可以。RDK X5 有 2 路独立的 4-lane MIPI CSI-2（总带宽 20 Gbps）。灵眸 3D 单连接器双路输出，只占用一路，另一路可接第二台相机或其他 MIPI 传感器。

需要注意：

- 两路同时跑高分辨率时带宽接近上限，建议第二路降到 720p
- 多相机需统一时钟/触发才能同步
- 设备树需同时打开 `csi0` 与 `csi1` 节点
- 同网段多板时使用 `lings_env.sh` 的 DDS 隔离，见 [多板隔离与网络](multi-board.md)

## 镜头可以更换吗

**不建议自行更换**。左右目镜头是成对筛选后装配的，出厂已完成内参、畸变与基线标定。更换镜头会导致：

- 标定文件失效，深度完全不可用
- 左右目焦距不一致，视差图错乱
- 需要专业设备重新标定

如需不同视场角（如长焦版、无畸变版），请联系 [技术支持](support.md) 选购对应型号。

## 支持 Windows / 树莓派 / Jetson 吗

| 平台 | 支持情况 | 说明 |
| --- | --- | --- |
| RDK X5 / X5 Module | ✅ 完整支持 | 官方适配，含 BPU 深度加速 |
| RDK S100 / S600 | ⚠️ 部分支持 | 需确认 MIPI 接口与设备树，深度节点需另行适配 |
| 树莓派 5 | ❌ 不支持 | 只有 2-lane CSI，且无 BPU |
| Jetson Orin Nano | ⚠️ 需定制 | 硬件可接，但驱动与深度算法需移植 |
| Windows PC | ❌ 不支持 | 无 MIPI CSI 接口，需专用采集卡 |

## 排线可以延长吗

- **不建议超过 30 cm**。MIPI 差分信号对长度敏感，延长会导致眼图恶化、误码率上升
- 必须延长时，选用**同阻抗（100 Ω）屏蔽 FPC**
- 延长后若出现花屏，属正常现象，请缩短线材

## 固件 / 功能代码如何升级

相机本身无独立固件，驱动、启动脚本、控制台页面都在 `~/lings_ws` 里：

```bash
cd ~/lings_ws
git pull

# 改了 mipi_cam 驱动（C++）才需要重新编译
source /opt/tros/humble/setup.bash
colcon build --packages-select mipi_cam --cmake-args -DPLATFORM_X5=ON
source install/setup.bash

# 改了控制台前端页面
bash src/deploy_www.sh

# 升级前先备份标定文件
cp -a src/hobot_mipi_cam/config/x5 ~/x5_calib_backup_$(date +%Y%m%d)
```

系统镜像升级见 [系统镜像烧录](flashing.md)。**升级前请备份标定文件**。

## IMX219 和 SC132GS 怎么选

灵眸 3D 默认搭载 IMX219，也可选 SC132GS 全局快门版本（LM-3D-GS）：

| 对比项 | IMX219（默认） | SC132GS（可选） |
| --- | --- | --- |
| 分辨率 | 3280 × 2464（8 MP） | 1280 × 1080（1.3 MP） |
| 快门 | 卷帘快门 | 全局快门 |
| 默认启动项 | 主码流 1280 × 704 @ 30 fps，子码流 1632 × 1232 @ 10 fps | 1280 × 704 @ 30 fps，子码流 1280 × 1080 @ 10 fps |
| 同步方式 | 软件时间同步（无同步引脚） | 硬件 LPWM 外触发 |
| 测距精度 | 更高（像素焦距更大） | 基准 |
| 运动场景 | 高速运动有果冻效应 | 无果冻效应，适合振动 / 高速 |
| 适用场景 | 静态测量、识别、三维重建 | AGV 避障、运动抓拍、多传感器同步 |

选型建议：

- 被测物静止或慢速、追求细节与精度 → **IMX219**
- 相机在移动、被测物高速运动、需要严格硬同步 → **SC132GS**
- 两者共用同一块底板与工作空间，切换只需在控制台选择对应启动项并确认标定文件匹配

## 保修与返修

- 标准保修期：**12 个月**（自出货日起）
- 保修范围：非人为损坏的硬件故障
- 不在保修范围：FPC 反插烧毁、进水、私自拆解、跌落变形、超规格使用
- 返修流程见 [技术支持](support.md#返修流程)

---

没有找到你的问题？请前往 [技术支持](support.md) 提交工单，或在 [文档仓库](https://github.com/chosen-boy/Lingmoor3D/issues) 提 Issue。也可下载 [操作手册 PDF](assets/files/lingmou-rdk-operation-manual.pdf){ download } 查阅完整操作步骤。
