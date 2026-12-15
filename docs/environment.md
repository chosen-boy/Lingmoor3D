# 开发环境搭建

灵眸 S80 直接运行在 RDK X5 上，**不需要**在 PC 上安装交叉编译工具链即可完成大部分开发。推荐流程：先准备好 RDK X5 系统，再通过 SSH / VS Code 远程开发。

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
    RDK X5 官方镜像默认用户名为 `sunrise`，密码在首次开机时设置。若使用我们提供的预装镜像（LM-S80-KIT 随附），默认账号为 `lingjiao` / `lingjiao`，**首次登录请立即修改**。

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

## 四、获取灵眸 SDK 与示例

```bash
# 从 Gitee 克隆（示例仓库地址，正式地址见《相关资料》）
git clone https://gitee.com/sandwiched-milk-candy/lingmou-sdk.git   # 仓库待建，暂可用随货 U 盘中的 sdk/ 目录
cd lingmou-sdk

# Python 依赖
pip3 install -r requirements.txt

# 编译 C++ 示例
mkdir -p build && cd build
cmake .. && make -j$(nproc)
sudo make install
```

安装后可用 `lm_camera_info` 检查环境：

```bash
lm_camera_info
# 期望输出：
#   SDK version : 1.0.0
#   Device      : LingMou S80 (SC132GS x2)
#   Left  node  : /dev/video0
#   Right node  : /dev/video2
#   Calib file  : /opt/lingmou/calib/stereo_calib.yaml
```

## 五、VS Code 远程开发（可选）

1. PC 安装 VS Code，扩展市场搜索并安装 **Remote - SSH**
2. `F1` → `Remote-SSH: Connect to Host` → 输入 `sunrise@<板卡IP>`
3. 打开 `/home/sunrise/lingmou-sdk` 目录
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
      "env": { "PYTHONPATH": "/opt/lingmou/lib" }
    }
  ]
}
```

## 六、常见环境问题

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `ros2: command not found` | 未 source 环境 | `source /opt/tros/humble/setup.bash` |
| `pip3 install` 报 externally-managed | Ubuntu 22.04 的 PEP 668 限制 | 加 `--break-system-packages` 或用 venv |
| 找不到 `cv2` | 未装 python3-opencv | `sudo apt install python3-opencv` |
| 编译报 `hobot_dnn` 缺失 | 未装 TROS 推理包 | `sudo apt install tros-humble-dnn-node` |
| 磁盘不足 | 系统分区较小 | 清理 `/var/cache/apt`，或扩展 SD 卡分区 |

## 下一步

- 点亮相机：[快速开始](quick-start.md)
- 精度调优：[相机标定](calibration.md)
- 应用开发：[示例代码](examples.md)
