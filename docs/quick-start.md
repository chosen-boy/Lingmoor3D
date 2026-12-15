# 快速开始

本页用 10 分钟完成从接线到看到第一张深度图的全流程。开始前请确认已完成 [安装连接](install.md)，且 RDK X5 已烧录随货系统镜像。

## 前提条件

- RDK X5 已能正常启动并通过网线 / WiFi 与 PC 在同一局域网
- 灵眸 3D 已接到 RDK X5 的 `CAM0`，上电后传感器能被识别（见 [安装连接](install.md#检查是否识别)）
- 板端已部署 `~/lings_ws` 工作空间与 `nginx`（随货镜像已预装，部署方法见 [开发环境搭建](environment.md)）

## 第 1 步：打开网页控制台

在 PC 浏览器访问：

```
http://<板子IP>/
```

默认密码为 `root`，**首次登录后请立即修改**（见 [网页控制台](web-console.md#登录)）。控制台页面会显示当前相机状态、启动项列表、运行日志与系统资源。

!!! tip "不知道板子 IP？"
    接 HDMI 在板端执行 `ip -4 addr show eth0`，或在路由器管理页查看。多板部署时建议在控制台「网络 → 身份后缀」固定后缀，见 [多板隔离与网络](multi-board.md)。

## 第 2 步：启动默认启动项

控制台「启动项」列表里默认项是 **imx219 高分辨率模型**（`imx219_1280_704_plus`），状态变为运行中即表示相机已起：

| 项目 | 值 |
| --- | --- |
| 主码流 | IMX219 1280 × 704 @ 30 fps（送给 StereoNet） |
| 子码流 | IMX219 1632 × 1232 @ 10 fps（网页预览看原图） |
| 深度模型 | `v2.4_int16_1280_704` |
| 标定文件 | `config/x5/imx219_1280x704_stereonet.yaml` |

若状态是停止，点击「启动」；若启动失败，展开「运行日志」查看具体原因，或对照 [时间同步与诊断](diagnostics.md#常见故障对照)。

## 第 3 步：网页预览原图与深度

| 页面 | 地址 | 内容 |
| --- | --- | --- |
| StereoNet 网页预览 | `http://<板子IP>:8000/` | 深度伪彩、点云、原图预览 |
| 点云查看器 | `http://<板子IP>:8081/` | 实时三维点云（控制台可启停） |

在 8000 端口的预览页左上角把「路数」选成 **4**，可看到 4 路图像：

| 通道 | 端口 | 内容 |
| --- | --- | --- |
| 0 | 8080 | 子码流左眼 1632 × 1232 |
| 1 | 8082 | 子码流右眼 1632 × 1232 |
| 2 | 8084 | 主码流左眼 1280 × 704 |
| 3 | 8086 | 主码流右眼 1280 × 704 |

!!! note "默认只开 1 路"
    预览页默认只开通道 0（子码流左眼）。需要看其余通道时把左上角路数调大即可。

## 第 4 步：终端验证 ROS 2 话题

```bash
# 关键：先 source，终端才会进入与相机相同的 DDS 域并带上名字后缀
source ~/lings_ws/src/lings_env.sh

ros2 node list
ros2 topic list | grep -E "combine|stereonet|sub_image"
ros2 topic hz /image_combine_raw${LINGS_IP_SUFFIX}
ros2 topic echo /StereoNetNode${LINGS_IP_SUFFIX}/stereonet_depth --once | head -20
```

期望看到：

- 节点列表里有 `/mipi_cam` 与 `/StereoNetNode<后缀>`
- `/image_combine_raw<后缀>` 频率约 30 Hz
- `/StereoNetNode<后缀>/stereonet_depth`、`stereonet_pointcloud2`、`stereonet_visual` 均有数据

!!! warning "看不到节点？"
    90% 的情况是终端没有 `source ~/lings_ws/src/lings_env.sh`，停在默认 DDS 域。先 source 再看；仍有问题执行 `bash ~/lings_ws/src/diag_stereo.sh` 收集诊断信息。

## 第 5 步：保存一帧结果

StereoNet 节点支持运行期按需落盘（默认写到 `~/lings_ws/src/result/` 或 `save_dir` 指定目录）：

```bash
source ~/lings_ws/src/lings_env.sh
NODE=StereoNetNode${LINGS_IP_SUFFIX}

ros2 param set /$NODE save_dir ./online_once
ros2 param set /$NODE save_result_once true
ls -l ~/lings_ws/src/result/
```

输出文件形如 `000000_depth.png`、`000000_disp.pfm`、`000000_visual.png` 等。批量保存与各输出开关见 [时间同步与诊断](diagnostics.md#保存与回放)。

## 第 6 步：手动运行启动脚本（可选）

需要临时改参数调试时，可以绕过控制台直接跑脚本。**先确保控制台里的相机已停止**（或把启动项切到 `none`），否则两路会抢同一个 MIPI 通道：

```bash
cd ~/lings_ws
source /opt/tros/humble/setup.bash
bash src/run_stereo_imx219_1280_704_plus_raw.sh --mipi_sw_ts_sync_debug True
```

脚本参数可用 `--参数名 值` 覆盖默认值，完整清单见 [API 参考 · launch 参数](api.md#launch-参数)。调试结束后记得在控制台重新启动相机，或重启板子恢复开机自启。

## 验证清单

| 检查项 | 期望结果 | 不通过时 |
| --- | --- | --- |
| 控制台可打开 | 显示登录页与相机状态 | 检查 nginx 与 8090 服务，见 [网页控制台](web-console.md) |
| 启动项运行中 | 状态为运行中、日志无报错 | 看日志，对照 [常见故障对照](diagnostics.md#常见故障对照) |
| 8000 端口预览 | 4 路图像正常、深度伪彩有内容 | 调整路数为 4；检查 `sub_stream_eyes` / `main_stream_eyes` |
| `ros2 topic hz` | 拼接图约 30 Hz | 先 source `lings_env.sh`；跑 `diag_stereo.sh` |
| 深度图 / 点云 | 有彩色深度、点云无大面积空洞 | 重新标定 / 增加环境纹理，见 [深度感知与点云](depth.md) |
| 时间戳一致 | `check_stereo_ts_sync.py` 输出 `unmatched == 0` | 见 [时间同步与诊断](diagnostics.md) |

全部通过后，可继续阅读 [网页控制台](web-console.md)、[启动项与运行模式](camera-options.md) 与 [相机标定](calibration.md)。
