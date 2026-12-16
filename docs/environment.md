# 开发环境搭建

灵眸 3D 直接运行在 RDK X5 上，**不需要**在 PC 上安装交叉编译工具链即可完成大部分开发。推荐流程：先准备好 RDK X5 系统，再通过 SSH / VS Code 远程开发。

## 开发方式选择

| 方式 | 适用场景 | 需要准备 |
| --- | --- | --- |
| 板端直连（HDMI + 键鼠） | 首次上手、图形化调试 | 显示器、USB 键鼠 |
| SSH 远程（推荐） | 日常开发、跑脚本 | 网线 / Wi-Fi、PC 终端 |
| VS Code Remote-SSH | C++ / Python 工程开发 | PC 安装 VS Code + Remote 插件 |
| 交叉编译 | 大规模 C++ 工程 | Docker + 官方工具链 |

## 一、准备 RDK X5 系统

1. 从 [系统镜像烧录](flashing.md) 下载并烧录 **RDK X5 Ubuntu 22.04 桌面版**镜像（≥ 3.0.0）
2. 首次启动按提示完成用户创建与语言设置
3. 连接网络：

```bash
# 有线：默认 DHCP，查看 IP
ip addr show eth0

# 无线
sudo nmcli device wifi connect "你的SSID" password "你的密码"
```

4. 开启 SSH 并登录：

```bash
sudo systemctl enable --now ssh
# 在 PC 上
ssh sunrise@<板卡IP>
```

!!! tip "默认账号"
    RDK X5 官方镜像默认用户名为 `sunrise`，密码在首次开机时设置。若使用我们提供的预装镜像（LM-3D-KIT 随附），默认账号为 `lingjiao` / `lingjiao`，**首次登录请立即修改**。

## 二、更新系统与基础依赖

```bash
sudo apt update && sudo apt upgrade -y

sudo apt install -y \
  v4l-utils gstreamer1.0-tools gstreamer1.0-plugins-good \
  gstreamer1.0-plugins-bad python3-pip python3-opencv \
  cmake build-essential git i2c-tools
```

检查版本：

```bash
v4l2-ctl --version
gst-launch-1.0 --version
python3 -c "import cv2; print(cv2.__version__)"
```

## 三、安装 TROS（ROS 2 Humble）

RDK X5 的官方镜像已预装 TROS。若为纯净版 Ubuntu，按以下步骤安装：

```bash
# 1. 配置软件源（以官方文档为准，源地址可能更新）
sudo curl -sSL http://archive.d-robotics.cc/keys/sunrise.gpg \
  -o /usr/share/keyrings/sunrise.gpg
echo "deb [signed-by=/usr/share/keyrings/sunrise.gpg] \
http://archive.d-robotics.cc/ubuntu jammy main" | \
  sudo tee /etc/apt/sources.list.d/d-robotics.list

# 2. 安装 TROS 基础包
sudo apt update
sudo apt install -y tros-humble-ros-base tros-humble-hobot-camera

# 3. 配置环境变量
echo "source /opt/tros/humble/setup.bash" >> ~/.bashrc
source ~/.bashrc

# 4. 验证
ros2 topic list
```

!!! note "TROS 与 ROS 2 的关系"
    TROS 是地瓜机器人在 ROS 2 Humble 基础上集成 BPU 推理节点的发行版，命令、消息类型与 ROS 2 完全兼容。纯 ROS 2 环境也能用灵眸相机，只是无法调用 BPU 加速的深度节点。

## 四、部署灵眸工作空间 `lings_ws`

灵眸 3D 的功能代码在 Gitee 仓库 [`lings_ws`](https://gitee.com/sandwiched-milk-candy/lings_ws)，板端默认放在 `~/lings_ws`：

```bash
# 1. 克隆（或从随货 U 盘拷贝）
git clone git@gitee.com:sandwiched-milk-candy/lings_ws.git ~/lings_ws

# 2. 编译修改过的 mipi_cam 驱动（软件时间同步 + 双目 VSE 修复）
cd ~/lings_ws
source /opt/tros/humble/setup.bash
colcon build --packages-select mipi_cam --cmake-args -DPLATFORM_X5=ON
source install/setup.bash

# 3. 配置控制台依赖：免密 sudo（限定命令）+ 同步页面并部署 nginx
cd ~/lings_ws/src
bash setup_permissions.sh
bash deploy_www.sh
```

部署完成后：

| 项目 | 位置 / 命令 | 说明 |
| --- | --- | --- |
| 工作空间 | `~/lings_ws` | 启动脚本在 `src/run_*.sh` |
| 前端页面 | `/var/www/html` | 由 `deploy_www.sh` 从 `src/www` 同步 |
| 控制服务 | `src/camera_control_service.py` | 监听 8090，nginx 80 反代 `/api/` |
| 开机自启 | `/etc/rc.local` → `src/auto_start.launch.py` | 只启动控制服务，由它按 `camera_options.json` 拉起相机 |

开机自启的 `rc.local` 写法见 [启动项与运行模式 · 开机链路](camera-options.md#开机链路)。

!!! tip "改了源码后"
    - 只改前端页面（`src/www/`）：执行 `bash src/deploy_www.sh`，或在控制台点「同步代码」
    - 改了 `mipi_cam` C++ 代码：重新 `colcon build --packages-select mipi_cam --cmake-args -DPLATFORM_X5=ON`
    - 改了启动脚本 / `camera_options.json`：控制台刷新即可，无需重启服务

## 五、VS Code 远程开发（可选）

1. PC 安装 VS Code，扩展市场搜索并安装 **Remote - SSH**
2. `F1` → `Remote-SSH: Connect to Host` → 输入 `sunrise@<板卡IP>`
3. 打开 `/home/sunrise/lings_ws` 目录
4. 推荐安装扩展：`Python`、`C/C++`、`ROS`（Microsoft）

远程调试 Python 时在 `.vscode/launch.json` 中加入：

```json
{
  "version": "0.2.0",
  "configurations": [
    {
      "name": "Python: 当前文件",
      "type": "debugpy",
      "request": "launch",
      "program": "${file}",
      "console": "integratedTerminal",
      "env": { "ROS_DOMAIN_ID": "1" }
    }
  ]
}
```

!!! note "调试脚本时带上环境"
    `run_*.sh` 会自动 `source lings_env.sh` 与 TROS 环境；直接调试 Python 脚本（如 `calib_web.py`）时，需要先在终端 `source /opt/tros/humble/setup.bash` 与 `source ~/lings_ws/src/lings_env.sh`。

## 六、ROS 2 二次开发接入（开发主机）

相机使用 ROS 2 驱动对外发布数据。进行二次开发前，需要保证开发主机与相机网络互通，并在同一 DDS 域内通信。

### 同网段与同一 DDS 域

1. 确保开发主机与相机处于同一 IP 网段（见 [快速开始 · 上电与网络配置](quick-start.md#第-1-步上电与网络配置)）
2. 在控制台「概览 → 相机状态」或「维护 → 身份后缀」查看相机的 DDS domain（出厂默认 IP `192.168.0.13` 对应 `113`）
3. 在开发主机终端设置相同的 domain：

```bash
export ROS_DOMAIN_ID=113   # 以控制台显示的 DDS domain 为准
```

4. 使用 ROS 2 命令确认相机节点与话题可见：

```bash
ros2 node list
ros2 topic list
```

!!! note "113 只是示例"
    示例中的 `113` 为默认 IP `192.168.0.13` 对应的取值，实际请以控制台显示的 DDS domain 为准。多台相机时每台的 domain 不同，见 [多板隔离与网络](multi-board.md)。

### 在 rqt / rviz2 中查看画面

**rqt 与 rviz2 不能直接查看该相机的画面**，原因是模型使用 NV12 格式编码，rqt 与 rviz2 没有适配该格式。

如需在 rqt / rviz2 中查看，可参考 `run_stereo_bgr8.sh` 的配置，在启动脚本中设置 `codec_in_format=bgr8`（多路预览为 `codec_in_format2=bgr8`）后启动。需要注意：实测切换为 bgr8 后相机帧率会下降；NV12 是优化后的编码格式，对帧率敏感的场景建议保持默认 NV12。

!!! tip "看不到画面并非相机故障"
    仅为显示端未适配 NV12 编码。仅在确需可视化调试时切换为 bgr8，并接受帧率下降的代价。

## 七、常见环境问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `ros2: command not found` | 未 source 环境 | `source /opt/tros/humble/setup.bash` |
| `pip3 install` 报 externally-managed | Ubuntu 22.04 的 PEP 668 限制 | 加 `--break-system-packages` 或用 venv |
| 找不到 `cv2` | 未装 python3-opencv | `sudo apt install python3-opencv` |
| 编译报 `hobot_dnn` 缺失 | 未装 TROS 推理包 | `sudo apt install tros-humble-dnn-node` |
| 控制台提示 sudo 卡住 / 失败 | 未配置限定命令免密 | `bash ~/lings_ws/src/setup_permissions.sh` |
| 控制台页面打不开 | nginx 未部署或 8090 未起 | `bash ~/lings_ws/src/deploy_www.sh`，再查 `systemctl status nginx` |
| 改了页面没生效 | 服务优先读 `/var/www/html` | 执行 `deploy_www.sh` 同步 |
| PC 上看不到相机节点 / 话题 | 与相机不在同一 DDS 域 | `export ROS_DOMAIN_ID=<控制台显示的 domain>` |
| rqt / rviz2 看不到画面 | 默认输出 NV12，显示端未适配 | 参考 `run_stereo_bgr8.sh` 切换 bgr8（帧率会下降） |
| 磁盘不足 | 系统分区较小 | 清理 `/var/cache/apt`，或扩展 SD 卡分区 |

## 下一步

- 打开网页控制台：[网页控制台](web-console.md)
- 点亮相机：[快速开始](quick-start.md)
- 精度调优：[相机标定](calibration.md)
- 应用开发：[示例代码](examples.md)
