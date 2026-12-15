# 多板隔离与网络

同一网段跑多块灵眸开发板时，ROS 2 的 DDS 自动发现会把它们并成"同一个图"：`ros2 param set /mipi_cam ...` 会同时命中两块板，节点名、话题名也完全一样分不清谁是谁。灵眸 3D 用 **IP 后缀派生整套身份** 来解决这个问题。

## 派生规则

脚本 `src/lings_env.sh` 按本机 IPv4 最后一段 $N$ 派生出：

| 项目 | 规则 | 示例（`192.168.0.12`） |
| --- | --- | --- |
| `LINGS_IP_SUFFIX` | IP 最后一段 | `12` |
| `ROS_DOMAIN_ID` | `100 + N`（超过 232 则用 N） | `112` |
| 节点名 | `StereoNetNode{N}` | `StereoNetNode12` |
| 组合图话题 | `/image_combine_raw{N}` | `/image_combine_raw12` |
| 深度 / 点云 / 可视化 | `/StereoNetNode{N}/stereonet_*` | `/StereoNetNode12/stereonet_depth` |
| 子码流话题 | `/sub_image_left_raw{N}` 等 | `/sub_image_left_raw12` |

所有 `run_*.sh`、`calib_web.py`、`diag_stereo.sh` 都通过 `lings_env.sh` 取这些名字，**不要在其他地方再手算一遍**。

### 网卡选择顺序

1. `LINGS_IP_IFACE` 显式指定的网卡
2. **以太网优先**（`eth*` / `en*` / `em*`）→ 其他 → 最后 WiFi（`wl*`）
3. 都挑不出来时退回默认路由的源地址
4. 没有 `ip` 命令时用 `hostname -I` 的第一个局域网地址

跳过回环、链路本地（169.254.x.x）以及 docker0 / br- / veth / usb / tailscale 等虚拟网卡。之所以不直接取默认路由：实测有板子的 WiFi 抢了默认路由，而现场是用网线接交换机、从 eth0 访问网页，按默认路由会取错网卡。

### 认不出 IP 时

后缀留空、`ROS_DOMAIN_ID` 回到 `1`，名字不带后缀 —— 行为与改造前完全一致，不会因为探测失败把系统搞起不来。

## 覆盖方式

| 环境变量 | 作用 |
| --- | --- |
| `LINGS_IP_SUFFIX=12` | 显式指定后缀（调试 / 多网卡） |
| `LINGS_IP_SUFFIX=`（显式置空） | 不问网卡，直接当"认不出 IP" |
| `LINGS_IP_IFACE=eth0` | 指定用哪块网卡的地址 |
| `LINGS_ROS_DOMAIN_ID=7` | 直接指定 DDS 域，不按后缀派生 |
| `LINGS_NAME_SUFFIX=''` | 关掉节点名 / 话题后缀（退回裸名字） |

控制台「网络 → 身份后缀」卡片会把 `export LINGS_IP_SUFFIX=N` 写入 `src/lings_env.local.sh`，该文件在探测之前被加载，优先级高于自动探测。

## 查看当前身份

```bash
bash ~/lings_ws/src/lings_env.sh --print
```

输出示例：

```
ip_addr       = 192.168.0.12
ip_suffix     = '12'
name_suffix   = '12'
ROS_DOMAIN_ID = 112
node          = StereoNetNode12
image_topic   = /image_combine_raw12
ns            = /StereoNetNode12
visual_topic  = /StereoNetNode12/stereonet_visual
pcd_topic     = /StereoNetNode12/stereonet_pointcloud2
sub_left      = /sub_image_left_raw12
topic_suffix  = '12'
```

## 终端里看不到节点？

```bash
# 关键：先 source，终端才会切到同一个 DDS 域
source ~/lings_ws/src/lings_env.sh
ros2 node list
ros2 topic list
```

不 source 的话终端停在老的 domain（默认 1），会"看不见节点"，表现为 `ros2 topic list` 空空如也——这不是相机没起来。

## 网络设置

### 控制台（推荐）

「网络」卡片支持网卡选择、静态 IP / DHCP、网关、DNS。为避免配错 IP 失联，**下发后 90 秒内不点「确认」会自动回滚**。

### 命令行

```bash
# 查看当前地址
ip -4 addr show eth0

# 静态 IP（NetworkManager）
sudo nmcli con mod "有线连接 1" ipv4.addresses 192.168.0.12/24 \
  ipv4.gateway 192.168.0.1 ipv4.dns 223.5.5.5 ipv4.method manual
sudo nmcli con up "有线连接 1"

# 恢复 DHCP
sudo nmcli con mod "有线连接 1" ipv4.method auto
```

### WiFi

```bash
# 扫描与连接
sudo nmcli device wifi list
sudo nmcli device wifi connect "SSID" password "密码"
```

控制台的「WiFi」卡片提供同样的功能（开关射频、扫描、连接、断开）。注意 WiFi 优先级低于以太网，接网线时身份后缀取的是有线地址。

## 两台板子联调检查清单

| 检查项 | 命令 | 期望 |
| --- | --- | --- |
| 两块板 IP 不同 | `ip -4 addr show eth0` | 最后一段不同 |
| DDS 域不同 | `bash src/lings_env.sh --print` | `ROS_DOMAIN_ID` 相差等于 IP 后缀差 |
| 节点名带后缀 | `ros2 node list` | `StereoNetNode12` / `StereoNetNode13` |
| 话题互不串台 | `ros2 topic list` | 各自只看到自己的 `/image_combine_raw12`、`/image_combine_raw13` |
