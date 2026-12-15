# 网页控制台

灵眸 3D 套件内置 **灵眸控制台**（`www/index.html`），浏览器打开即可完成启动项切换、标定文件编辑、日志查看、网络 / WiFi 配置与系统维护，无需登录开发板终端。

## 访问地址

| 入口 | 地址 | 说明 |
| --- | --- | --- |
| 控制台（推荐） | `http://<板子IP>/` | nginx 托管 `/var/www/html`，`/api/` 反代到 `127.0.0.1:8090` |
| 控制服务直连 | `http://<板子IP>:8090/` | 不经过 nginx，服务自己也能发页面 |
| 网页预览（stereonet） | `http://<板子IP>:8000/` | 实时深度 / 点云可视化，由 stereonet 自带 |

```bash
# 查看板子 IP（或直接在控制台「网络」卡片里看）
ip -4 addr show eth0
```

## 登录

控制台默认密码为 `root`，**首次使用请立即修改**。密码以密文保存在 `src/password.enc`，用 `src/passwd_tool.py` 管理：

```bash
cd ~/lings_ws/src

python3 passwd_tool.py show          # 查看当前密码
python3 passwd_tool.py set 新密码     # 重设密码并加密保存（不带参数则交互输入）
python3 passwd_tool.py reset         # 重置为 root
```

登录密码的生效优先级（从高到低）：

1. 启动参数 `--password`
2. 环境变量 `LINGS_PASSWORD`
3. 加密文件 `src/password.enc`
4. 代码内置默认密码

!!! note "改完密码要重启服务"
    密码修改后需重启 `camera_control_service.py` 才会生效（可在控制台「系统维护」里重启，或重启板子）。

## 功能模块

### 启动项

控制台最核心的功能：列出 `camera_options.json` 里的所有启动项，点一下即可切换。

| 操作 | 说明 |
| --- | --- |
| 启动 / 停止 / 重启 | 由控制服务按进程组整组启停，切换时旧的一套（ros2 launch 及其拉起的节点）会被完整回收 |
| 设为开机默认 | 改写 `camera_options.json` 的 `default` 字段 |
| 状态显示 | 当前项、PID、运行时长、退出码 |
| 图像增强开关 | 运行时热切换组合图图像增强，**不重启相机**，仅本次运行有效 |

!!! warning "相机只由控制服务启停"
    控制服务是相机进程的**唯一 owner**。请不要在 `auto_start.launch.py` 或 `rc.local` 里再直接启动相机脚本，否则会出现两路抢同一个 MIPI 通道。详见 [启动项与运行模式](camera-options.md)。

### 标定文件

查看当前启动项使用的标定文件（路径、元信息、内容），支持在线编辑保存、下载、恢复上次备份（`.bak`）。

- 保存前自动备份原文件为 `<文件名>.bak`
- 改完标定文件后需要**重启相机**才会生效

### 启动脚本

查看 / 编辑 / 下载该项对应的 `run_*.sh`。保存时会强制使用 LF 行尾并保留可执行位（CRLF 会让板子上的 bash 直接报错）。

### 运行日志

实时查看相机进程的日志尾部（`/api/log`），排查启动失败、传感器探测、同步统计都看这里。

### 系统信息

整机资源快照：CPU、内存、温度、负载、磁盘，以及相机进程组的资源占用。

### 系统维护

| 按钮 | 行为 |
| --- | --- |
| 重新上电 | 先停相机，再执行 `sudo -n reboot` |
| 同步代码 | 执行 `deploy_www.sh`，把 `src/www` 同步到 `/var/www/html` 并部署 nginx |
| 重启相机 | 等价于「重启当前」启动项 |

### 网络设置

- 网卡选择、静态 IP / 自动获取（DHCP）、网关、DNS
- **90 秒保护**：新配置下发后 90 秒内不点「确认」会自动回滚，避免配错 IP 后失联
- 身份后缀：可固定 `LINGS_IP_SUFFIX`，或恢复自动探测（见 [多板隔离与网络](multi-board.md)）

### WiFi

开关射频、扫描热点、连接 / 断开。连接命令等价于：

```bash
sudo nmcli device wifi connect "SSID" password "密码"
```

## 部署与权限

控制台依赖三件事：nginx 托管页面、控制服务常驻、免密执行系统命令。

```bash
cd ~/lings_ws/src

# 1. 一次性配置免密 sudo（限定命令，不是 ALL）
bash setup_permissions.sh            # 检查是否已配好：bash setup_permissions.sh --check

# 2. 同步前端页面并部署 nginx 站点
bash deploy_www.sh                   # 只同步页面：--sync-only；只看不改：--dry-run

# 3. 手动验证
curl http://127.0.0.1:8090/api/status
```

`setup_permissions.sh` 会在 `/etc/sudoers.d/lings` 中给当前用户添加**限定命令**的 NOPASSWD 规则：`reboot`、`systemctl`、`nginx`、`cp/mkdir/rm/ln`、`nmcli`、`netplan`。控制服务是非交互进程，没有这些规则时 sudo 会卡住或直接失败。

!!! tip "改了前端页面没生效？"
    控制服务优先读取 `/var/www/html`（存在就用它），否则退回脚本旁的 `./www`。修改 `src/www/` 后执行一次 `deploy_www.sh`，或用 `--www` 让服务直接读源码目录。

## 端口一览

| 端口 | 用途 |
| --- | --- |
| 80 | nginx：控制台页面 + `/api/` 反代 |
| 8090 | 相机控制服务（HTTP API） |
| 8000 | stereonet 网页预览（深度 / 点云） |
| 8080 / 8082 / 8084 / 8086 | websocket 图像通道 0 / 1 / 2 / 3（8080 + 通道号 × 2） |
| 8081 | 点云网页查看器 `pointcloud_web_viewer` |
| 5000 | 网页标定 `calib_web.py`（由控制台启停） |

## 安全提示

- 控制服务的接口可以启停相机、改网络、重新上电，**仅建议在内网使用**
- 除 `/api/login` 与 `/api/auth` 外，其余 `/api/*` 均需 `Authorization: Bearer <token>`，未登录返回 401
- 控制台与板子在同一局域网时，请修改默认密码

接口清单见 [API 参考 · 控制台 HTTP API](api.md#控制台-http-api)。
