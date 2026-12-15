# 时间同步与诊断

双目立体匹配要求左右目**同一时刻**曝光。灵眸 3D 的两类传感器在同步能力上不同：SC132GS 模组引出了同步引脚，可用硬件触发；IMX219 双目模组没有引出 FSIN / XVS 引脚，只能靠驱动做**软件时间同步**。

## 两类同步方式对比

| 方式 | 适用 | 原理 | 参数 |
| --- | --- | --- | --- |
| 硬件同步（LPWM 外触发） | SC132GS（`run_stereo.sh`） | 两颗 sensor 共用同一个触发脉冲 | `lpwm_enable=True` |
| 软件时间同步 | IMX219（默认启动项） | 驱动统一时间戳 + 并发启动 + 周期 relock | `sw_ts_sync_enable=True`、`lpwm_enable=False` |

## IMX219 为什么需要软件同步

IMX219 双目模组没有同步引脚，`lpwm_enable` 必须为 `False`，两颗 sensor 各自自由运行，带来两个问题：

1. **采集时刻有固定偏差**：驱动顺序启动两路 vflow（先左后右），右目晚约 34 ms（≈ 一个帧周期）开始推流，之后这个偏差固定下来 —— 表现为"右眼比左眼慢一帧"，而且每次启动的具体差值还会变。
2. **时间戳不一致**：左右目各自出队时刻不同，`header.stamp` 不同，下游按时间戳融合（odom / IMU）会引入误差。

## 驱动做了什么

- **统一时间戳**：左右目配对成功后，`/image_left_raw`、`/image_right_raw`、`/image_combine_raw` 三个话题使用**同一个时间戳与 frame_id**。配对按"取时间最近的一帧"而不是"取同序号"，自动消掉整数帧偏移。
- **并发启动两路 vflow**（`dual_start_parallel`）：把左右目开始推流的时刻尽量重合，实测把原始相位差从 **34.6 ms（≈ 一帧）压到约 1.3 ms**。
- **周期性重新锁定**（`sw_ts_sync_relock_period`）：长时间运行时定期清掉积压帧、重置配对基准。

!!! warning "软件同步的能力边界"
    它能保证「**时间戳一致 + 配对确定**」，但**改变不了 sensor 的曝光时刻本身**。想要真正"同一瞬间曝光"，只能让两颗 sensor 共用同一个触发脉冲（硬件 LPWM）。高速运动场景请选 SC132GS 版本。

## 参数

| 名称 | 默认 | 说明 |
| --- | --- | --- |
| `sw_ts_sync_enable` | True | 软件时间同步总开关（**开启即默认并发启动两路 vflow**） |
| `dual_start_parallel` | 跟随 `sw_ts_sync_enable` | 两路 vflow 并发启动；显式设为 false 可退回顺序启动做对照 |
| `sw_ts_sync_relock_period` | 100.0 | 周期性 relock 间隔（秒），≤0 关闭 |
| `sw_ts_sync_ts_offset` | 0.0 | 统一时间戳附加偏移（秒），与 odom 融合时用来标定 |
| `sw_ts_sync_pair_ts_mode` | 0 | 统一时间戳取值：0=取较晚，1=取较早，2=取平均 |
| `sw_ts_sync_debug` | False | True 时每秒用 WARN 打印 `[sw_ts_sync]` 统计与两目帧号 / 时间戳 |
| `combine_layout` | vertical | 组合图拼接方向：`horizontal` 左右 / `vertical` 上下 |

- launch 参数前缀为 `mipi_`：`mipi_sw_ts_sync_enable`、`mipi_dual_start_parallel`、`mipi_sw_ts_sync_relock_period` …
- 启动脚本参数：`--mipi_sw_ts_sync_*`、`--mipi_dual_start_parallel`、`--mipi_combine_layout`
- 另有 `sw_ts_sync_relock_hw` / `relock_retry` 等进阶参数（默认 0 关闭），用于把两目时钟 ppm 级频差造成的相位漂移截断在有界范围

## 如何验证

### 1. 看驱动日志

打开诊断后，驱动每秒打印一行：

```bash
bash src/run_stereo_imx219_1280_704_plus_raw.sh --mipi_sw_ts_sync_debug True
```

```
[sw_ts_sync] pairs=31, |dt| avg=1284.4us max=1289.8us, half_frame=16666.7us, relock=0
[sw_ts_sync] last_pair(unified_before): L(id=4650, ts=..) R(id=4650, ts=..) id_diff=0 ts_diff=-1284.3us
```

期望：`id_diff=0`（无整帧偏移）、`ts_diff` 稳定在 1~2 ms 量级。

### 2. 三话题时间戳比对

```bash
cd ~/lings_ws
source src/lings_env.sh
python3 src/check_stereo_ts_sync.py
```

脚本在最近 N 秒窗口内把每个话题的 `header.stamp` 收成集合，与 `/image_combine_raw` 比对：

| 判定 | 含义 |
| --- | --- |
| `unmatched == 0` | 软件同步生效 |
| `unmatched` 且全部被 `cross` 确认 | 左右目时间戳一致，是拼接图这条链路丢了帧（组合图消息是左右的两倍大，675 KB vs 337 KB，订阅端尤其 Python 跟不上时会丢包） |

!!! tip "两个测量注意事项"
    1. **不要用 2 fps 判断效果**。关掉 lpwm 时帧率靠 VSE 抽帧实现，2 fps 下配对量化粒度就是 500 ms，几十 ms 的偏差换帧也消不掉；判断效果必须在 30 fps 下做。
    2. **拍手机屏幕读秒表只能粗判**。手机屏 60 Hz，读数固有 ±16.7 ms 量化误差，只能判断"方向对不对、差的是半帧还是一两帧"，细数要看 `ts_diff`（µs 级）。

## 现场诊断脚本

`src/diag_stereo.sh` 是只读诊断脚本，在相机 / stereonet 运行时另开一个终端执行：

```bash
bash ~/lings_ws/src/diag_stereo.sh
bash ~/lings_ws/src/diag_stereo.sh > /tmp/diag.txt 2>&1   # 存文件再贴出来
```

它只回答三个问题：

1. `mipi_cam` 发布了哪些话题？每个话题有几个订阅者？
2. `stereonet` 订阅了哪个名字？QoS 是什么？
3. 有没有两个进程抢相机，或两个进程跑在不同 DDS domain？

!!! note "必须先 source lings_env.sh"
    脚本内部已自动 source；如果你手动敲 `ros2` 命令排查，记得先 `source ~/lings_ws/src/lings_env.sh`，否则 domain 不同，什么都看不到，会误判成"没进程"。

## 常见故障对照

| 现象 | 原因 | 处理 |
| --- | --- | --- |
| `ros2 topic list` 看不到话题 | 终端没 source `lings_env.sh`，domain 不一致 | `source src/lings_env.sh` 后再看 |
| 驱动发布了话题，stereonet 没输出 | `mipi_cam` 的发布闸门是 `get_subscription_count() > 0`，它认为订阅者数为 0 | 跑 `diag_stereo.sh` 核对名字与 QoS |
| 左右目差一帧 / 时间戳对不上 | 软件同步被关掉或 `lpwm_enable` 误设为 True | 检查 `mipi_sw_ts_sync_enable=True`、`mipi_lpwm_enable=False` |
| 两个进程抢相机，切换启动项失败 | 手动脚本与控制服务同时占用 MIPI 通道 | 控制台先「停止」或选 `none`，再手动运行 |
| 同时开两个网页预览窗口，画面断流 | 官方 websocket 只记单个连接；本仓库 `lings_websocket` 已改为集合广播 | 确认用的是本仓库的 `websocket` 包 |
| 切换启动项后旧进程还在 | 旧进程不是控制服务启动的 | 重启控制服务，它会先回收"外来"相机进程 |

## 保存与回放

StereoNet 节点支持把结果落盘（在线保存 / 批量保存），参数在启动脚本中配置，也可运行时用 `ros2 param set` 修改：

```bash
source ~/lings_ws/src/lings_env.sh
NODE=StereoNetNode${LINGS_NAME_SUFFIX}

# 保存一次
ros2 param set /$NODE save_dir ./online_once
ros2 param set /$NODE save_result_once true

# 批量保存 10 帧
ros2 param set /$NODE save_dir ./online_batch
ros2 param set /$NODE save_total 10
ros2 param set /$NODE save_freq 1
ros2 param set /$NODE save_result_flag true
```

可单独开关的输出：`save_stereo_flag`、`save_origin_flag`、`save_disp_flag`、`save_depth_flag`、`save_visual_flag`、`save_pcd_flag`、`save_uncert_flag`，输出文件形如 `000000_depth.png`、`000000_disp.pfm`、`000000_pointcloud.pcd`（见 `src/result/`）。
