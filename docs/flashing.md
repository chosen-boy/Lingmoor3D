# 系统镜像烧录

灵眸 3D 本身**不含可烧录固件**——它作为 RDK X5 的相机模组工作，所有算法与配置都在 RDK X5 系统侧。因此本页介绍 **RDK X5 系统镜像**的烧录方法，以及相机侧参数的备份与恢复。

## 一、准备工作

| 项目 | 要求 |
| --- | --- |
| Micro SD 卡 | ≥ 32 GB，Class 10 / U3 以上，推荐 SanDisk Extreme |
| 读卡器 | USB 3.0 |
| 系统镜像 | RDK X5 Ubuntu 22.04 桌面版 ≥ 3.0.0 |
| 烧录工具 | RDK Studio（推荐）或 balenaEtcher |
| 电源 | 5 V / 5 A，Type-C |

!!! tip "镜像从哪来"
    官方镜像与更新日志见 [D-Robotics 开发者社区](https://developer.d-robotics.cc/)。灵眸套件随附的镜像已预装相机驱动与示例，文件名形如 `rdk_x5_lingmou_v1.0.0.img.xz`。

## 二、方式 A：RDK Studio 一键烧录（推荐）

1. 从官网下载并安装 **RDK Studio**（Windows / macOS / Linux）
2. 打开软件，用 Type-C 线连接 RDK X5 的 **USB Device** 口与 PC
3. 软件自动识别板卡，选择「烧录系统」→ 选择镜像文件
4. 勾选「格式化并烧录」，点击开始，等待 5 ~ 10 分钟
5. 烧录完成后板卡自动重启，首次启动约 2 分钟

!!! note "免拆卡"
    RDK Studio 通过 USB 直接写入板载存储，无需拆下 SD 卡，也不需要读卡器。

## 三、方式 B：balenaEtcher（SD 卡烧录）

1. 用读卡器把 SD 卡插入 PC
2. 打开 balenaEtcher → `Flash from file` 选择 `.img` 或 `.img.xz`
3. 选择目标磁盘（**确认盘符，切勿选错硬盘**）
4. 点击 `Flash!`，等待校验完成
5. 拔出 SD 卡插入 RDK X5，接电源启动

## 四、方式 C：命令行烧录（Linux / macOS）

```bash
# 1. 解压
xz -dk rdk_x5_lingmou_v1.0.0.img.xz

# 2. 确认目标设备（务必核对，写错盘会丢数据）
lsblk

# 3. 写入（假设 SD 卡为 /dev/sdb）
sudo dd if=rdk_x5_lingmou_v1.0.0.img of=/dev/sdb bs=4M status=progress conv=fsync

# 4. 刷新缓冲
sync
```

## 五、首次启动

1. 接 HDMI 显示器、USB 键鼠，插入已烧录的 SD 卡
2. 接 5 V/5 A 电源，等待桌面出现（首次启动会扩展分区，约 2 分钟）
3. 按向导设置语言、时区、用户名与密码
4. 连接网络：

```bash
# 有线
sudo dhclient eth0 && ip addr show eth0

# 无线
sudo nmcli device wifi connect "SSID" password "密码"
```

5. 更新系统：

```bash
sudo apt update && sudo apt full-upgrade -y
sudo reboot
```

## 六、串口调试（可选）

当系统无法启动或无法联网时，用 USB 转 TTL 模块连接 RDK X5 的 Debug UART：

| 项目 | 参数 |
| --- | --- |
| 波特率 | 921600 |
| 数据位 / 停止位 / 校验 | 8 / 1 / 无 |
| 流控 | 无 |
| 接线 | TX→RX，RX→TX，GND→GND（**不要接 VCC**） |

```bash
# Linux
sudo screen /dev/ttyUSB0 921600
# 或
sudo minicom -D /dev/ttyUSB0 -b 921600
```

Windows 可用 MobaXterm / PuTTY，选择对应 COM 口，波特率 921600。

## 七、恢复出厂与重装

系统无法启动时按以下顺序尝试：

| 现象 | 处理 |
| --- | --- |
| 卡在启动 logo | 重新烧录镜像；换一张 SD 卡 |
| 无法进入系统但串口有输出 | 串口登录后 `sudo fsck -y /dev/mmcblk0p2` |
| 完全无输出 | 检查电源是否为 5 V/5 A；尝试 RDK Studio 强制烧录 |
| 误删系统文件 | 重新烧录，用户数据需提前备份 |

## 八、相机配置的备份与恢复

相机本身没有固件，标定与运行配置都在 RDK X5 的 `~/lings_ws` 里，下列内容需要备份：

| 内容 | 路径 | 说明 |
| --- | --- | --- |
| 标定文件 | `~/lings_ws/src/hobot_mipi_cam/config/x5/*.yaml` | **最重要**，丢失需重标；控制台在线编辑会自动生成 `.bak` |
| 启动项配置 | `~/lings_ws/src/camera_options.json` | 启动项清单与开机默认项 |
| 身份后缀覆盖 | `~/lings_ws/src/lings_env.local.sh` | 控制台固定的 `LINGS_IP_SUFFIX`（如设置过） |
| 控制台密码 | `~/lings_ws/src/password.enc` | 用 `passwd_tool.py` 管理 |
| 前端页面 | `~/lings_ws/src/www/` | 控制台前端源码 |
| 运行结果 | `~/lings_ws/src/result/` | 保存的深度 / 点云 / 可视化结果 |

```bash
# 一键备份（排除编译产物）
tar czf lings_ws_backup_$(date +%Y%m%d).tar.gz \
  -C ~/lings_ws \
  --exclude='build' --exclude='install' --exclude='log' \
  src

# 恢复
tar xzf lings_ws_backup_20260101.tar.gz -C ~/lings_ws
```

!!! tip "恢复后"
    - 恢复标定 / 启动脚本后，在控制台重启相机即可生效
    - 如果恢复的是 `src/www/`，执行一次 `bash ~/lings_ws/src/deploy_www.sh` 同步到 `/var/www/html`
    - 如果重烧了系统镜像，按 [开发环境搭建](environment.md#四部署灵眸工作空间-lings_ws) 重新部署工作空间与开机自启

!!! warning "标定文件与相机一一对应"
    标定文件与**具体这台相机**绑定，不能在不同相机之间混用。若同时使用多台灵眸相机，请用序列号区分命名，例如 `imx219_1280x704_stereonet_LM3D2601001.yaml`。
