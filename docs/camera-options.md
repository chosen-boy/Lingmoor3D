# 启动项与运行模式

灵眸 3D 提供多种**启动项**，对应不同的传感器、分辨率与深度模型组合。开机默认项与全部启动项都在 `src/camera_options.json` 里定义，在网页控制台里点一下即可切换。

## 开机链路

```
rc.local（sleep 15，等驱动就绪）
  └─ ros2 launch ~/lings_ws/src/auto_start.launch.py
       └─ camera_control_service.py --autostart-delay 5     ← 相机控制服务（唯一 owner）
            └─ 读取 camera_options.json 的 default
                 └─ 启动对应的 run_*.sh（ros2 launch stereonet_model_web_visual_v2.4_int16_1280_704.launch.py）
```

`auto_start.launch.py` 里**只启动控制服务**，相机由控制服务按 `camera_options.json` 的 `default` 启动。切换启动项时，控制服务会把旧的那一整套（ros2 launch 及其拉起的各个节点）按进程组整组回收。

`/etc/rc.local` 参考写法（必须绝对路径，`rc.local` 以 root 运行，`~` 会展开成 `/root`）：

```bash
#!/bin/bash
sleep 15
source /opt/tros/humble/setup.bash
source /home/sunrise/lings_ws/install/setup.bash
ros2 launch /home/sunrise/lings_ws/src/auto_start.launch.py \
    >/var/log/lings_boot.log 2>&1 &
exit 0
```

!!! note "不用手写 ROS_DOMAIN_ID"
    控制服务会按本机 IP 最后一段自动派生 DDS 域（`192.168.0.12` → `ROS_DOMAIN_ID=112`），详见 [多板隔离与网络](multi-board.md)。

## 启动项清单

`camera_options.json` 中默认项为 `imx219_1280_704_plus`，共 9 项（出厂默认开机启动项以控制台「启动项」页实际显示为准）：

| id | 名称 | 传感器 / 分辨率 | 深度模型 | 说明 |
| --- | --- | --- | --- | --- |
| `imx219_1280_704_plus` | imx219 高分辨率模型（**默认**） | IMX219，主码流 1280 × 704 @30 + 子码流 1632 × 1232 @10 | v2.4_int16_1280_704 | 满载，网页预览用子码流看原图 |
| `imx219_640x352` | imx219 小分辨率模型 | IMX219，640 × 352 @30 | v2.4_int16 | 通道 2/0，上下拼接，省算力 |
| `imx219_1632x1232_combine` | imx219 双目 1632×1232 左右拼接（纯显示） | IMX219，单目 1632 × 1232 @30，左右拼接成 3264 × 1232 | 不走 StereoNet | 只看原图，不出深度 |
| `sc123_1280x704` | sc123gs 双目 1280x704 + StereoNet | SC132GS，1280 × 704 @30 | v2.4_int16_1280_704 | 通道 2/0，rotation 90，上下拼接 |
| `sc123_640x352_160` | sc123gs 双目 640x352_160 + StereoNet | SC132GS，640 × 352 @30 | v2.4_int16 | 通道 2/0，rotation 90 |
| `sc123_640x352_200` | sc123gs 双目 640x352_200 + StereoNet | SC132GS，640 × 352 @30 | v2.4_int16 | 同上，不同模型参数 |
| `run_stereo` | 长相机默认 | 640 × 352 | v2.4_int16 | `lpwm_enable=True`，硬件同步 |
| `run_stereo_bgr8` | bgr8 格式输出 | 640 × 352 | v2.4_int16 | 通道 0/2，上下拼接 |
| `none` | 不启动相机 | — | — | 只保留控制服务与网页 |

!!! tip "怎么选"
    - 默认用 `imx219_1280_704_plus`：分辨率与帧率平衡，网页预览走子码流看 1632×1232 原图
    - 算力紧张 / 只做避障：`imx219_640x352`
    - 高速运动场景（SC132GS 全局快门）：`sc123_1280x704`
    - 只想看左右目原图、不跑深度：`imx219_1632x1232_combine`

## camera_options.json 结构

```json
{
  "default": "imx219_1280_704_plus",
  "options": [
    {
      "id": "imx219_640x352",
      "name": "imx219小分辨率模型",
      "desc": "通道 0/2，上下拼接",
      "script": "run_stereo_imx219_640_352.sh",
      "args": []
    }
  ]
}
```

| 字段 | 说明 |
| --- | --- |
| `default` | 开机默认项 id，可在控制台「设为开机默认」修改 |
| `options[].id` | 唯一标识，接口与页面都用它 |
| `options[].name` | 页面上显示的名称 |
| `options[].desc` | 一句话说明 |
| `options[].script` | 对应 `src/` 下的启动脚本 |
| `options[].args` | 追加给脚本的参数数组，可为空 |

### 新增一个启动项

1. 复制一份相近的 `run_*.sh`，改名（例如 `run_stereo_imx219_1280_704_lowlight.sh`），按需修改脚本顶部的参数
2. 在 `camera_options.json` 的 `options` 里追加一项，`script` 指向新脚本
3. 在控制台刷新即可看到新项（无需重启服务）

## 手动运行

不走控制台时，直接执行对应脚本（脚本会自动 source `lings_env.sh` 与 TROS 环境）：

```bash
cd ~/lings_ws
source /opt/tros/humble/setup.bash
bash src/run_stereo_imx219_1280_704_plus_raw.sh
```

脚本参数可用 `--参数名 值` 覆盖默认值，例如临时关掉图像增强：

```bash
bash src/run_stereo_imx219_1280_704_plus_raw.sh --mipi_image_enhance False
```

!!! warning "手动运行前先停掉控制服务里的相机"
    控制服务与手动脚本不能同时占用相机。手动调试前请先在控制台「停止」，或选择启动项 `none`。

## 关键参数速查

| 参数 | 默认（IMX219 高分辨率项） | 说明 |
| --- | --- | --- |
| `stereonet_version` | `v2.4_int16_1280_704` | 深度模型版本，对应 `stereonet_model_web_visual_<版本>.launch.py`，可选版本见 [深度感知与点云 · 模型版本](depth.md#模型版本) |
| `mipi_image_width` / `height` | 1280 / 704 | 送给 StereoNet 的主码流分辨率 |
| `mipi_image_framerate` | 30.0 | 主码流帧率 |
| `mipi_sub_stream_enable` | True | 子码流开关（网页预览看原图） |
| `mipi_sub_image_width` / `height` | 1632 / 1232 | 子码流分辨率 |
| `mipi_image_subframerate` | 10.0 | 子码流帧率 |
| `mipi_video_device` | `imx219-1632x1232-30fps` | 传感器配置名，留空则按 chip-id 自动探测 |
| `mipi_channel` / `mipi_channel2` | 0 / 2 | 左右目 MIPI 通道（SC132GS 为 2 / 0） |
| `mipi_rotation` | 0.0 | 图像旋转（SC132GS 竖屏为 90.0） |
| `mipi_combine_layout` | vertical | 组合图拼接方向：上下（stereonet 按上下半幅解析） |
| `mipi_lpwm_enable` | False | 硬件同步外触发；IMX219 双目未引同步引脚，必须 False |
| `mipi_sw_ts_sync_enable` | True | 软件时间同步总开关 |
| `mipi_image_enhance` | True | 组合图图像增强（背景分离 + 分通道 CLAHE） |
| `stereo_calib_file_path` | `config/x5/imx219_1280x704_stereonet.yaml` | 双目标定文件 |
| `calib_method` | `custom` | 使用自定义标定文件 |

完整参数见 [API 参考 · launch 参数](api.md#launch-参数)。
