# 相关资料

本页汇总灵眸 3D 的规格书、图纸、SDK 与示例代码。文档版本与产品版本对应关系见 [更新日志](changelog.md)。

## 文档下载

| 资料 | 文件名 | 版本 | 大小 | 更新日期 | 下载 |
| --- | --- | --- | --- | --- | --- |
| 产品规格书 | `LM-3D_Datasheet_V1.0.pdf` | V1.0 | <span class="tbd">待上传</span> | 2026-01 | [下载](#) |
| 用户手册（本站在线版） | — | V1.0 | — | 2026-01 | 当前页面 |
| 快速入门卡 | `LM-3D_QuickStart.pdf` | V1.0 | <span class="tbd">待上传</span> | 2026-01 | [下载](#) |
| 结构尺寸图（2D） | `LM-3D_Drawing.pdf` | V1.0 | <span class="tbd">待上传</span> | 2026-01 | [下载](#) |
| 3D 模型 | `LM-3D_Model.step` | V1.0 | <span class="tbd">待上传</span> | 2026-01 | [下载](#) |
| 标定板（A3 棋盘格 9×6） | `chessboard_9x6_20mm.pdf` | — | <span class="tbd">待上传</span> | 2026-01 | [下载](#) |

## 硬件资料

| 资料 | 说明 | 下载 |
| --- | --- | --- |
| 原理图 | 相机模组完整原理图（PDF） | <span class="tbd">待上传</span> |
| PCB 封装 | 连接器与安装孔封装（Altium / KiCad） | <span class="tbd">待上传</span> |
| 引脚定义表 | 30 Pin FPC 完整信号定义（Excel） | <span class="tbd">待上传</span> |
| IMX219 Datasheet | 默认传感器原厂手册 | 联系技术支持获取 |
| SC132GS Datasheet | 可选传感器原厂手册 | 联系技术支持获取 |
| ICM42688-P Datasheet | IMU 原厂手册 | 联系技术支持获取 |

## 软件与代码

| 资源 | 地址 / 路径 | 说明 |
| --- | --- | --- |
| 灵眸工作空间 `lings_ws` | <https://gitee.com/sandwiched-milk-candy/lings_ws> | 驱动修改版、StereoNet 启动脚本、控制台、网页标定、诊断脚本 |
| 控制台与 API | `~/lings_ws/src/camera_control_service.py`、`www/` | 网页控制台后端与前端，见 [网页控制台](web-console.md) |
| 启动脚本 | `~/lings_ws/src/run_*.sh` | 各启动项对应的完整参数，见 [启动项与运行模式](camera-options.md) |
| 标定文件 | `~/lings_ws/src/hobot_mipi_cam/config/x5/*.yaml` | 出厂标定，见 [相机标定](calibration.md) |
| 网页标定工具 | `~/lings_ws/src/calib_web.py`、`run_calib_web.sh` | 采集标定图对并打包下载（端口 5000） |
| 诊断脚本 | `~/lings_ws/src/diag_stereo.sh`、`check_stereo_ts_sync.py` | 只读排查话题 / QoS / 时间同步 |
| 出厂镜像 | 联系技术支持获取 | 预装 `~/lings_ws`、nginx 与自启动配置的 RDK X5 镜像 |
| 文档仓库 | <https://gitee.com/sandwiched-milk-candy/lingmoor3-d> | 本文档站源码，欢迎提 Issue 纠错 |
| 问题反馈 | <https://gitee.com/sandwiched-milk-candy/lingmoor3-d/issues> | Bug 与文档纠错 |

!!! note "代码仓库说明"
    文档仓库为 <https://gitee.com/sandwiched-milk-candy/lingmoor3-d>，功能代码仓库为 <https://gitee.com/sandwiched-milk-candy/lings_ws>。板端默认部署路径 `~/lings_ws`。

## 第三方参考资料

| 资料 | 说明 | 链接 |
| --- | --- | --- |
| RDK X5 产品页 | 板卡规格与官方配件 | <https://developer.d-robotics.cc/rdkx5> |
| RDK 文档中心 | 系统、TROS、算法开发文档 | <https://developer.d-robotics.cc/> |
| RDK 双目相机手册 | 官方双目相机参考实现 | <https://developer.d-robotics.cc/accessories_stereo_camera_doc/overview> |
| TROS 文档 | 机器人操作系统与 BPU 推理节点 | <https://developer.d-robotics.cc/rdk_doc/> |
| OpenCV 双目标定 | `stereoCalibrate` 官方说明 | <https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html> |

## 开源许可

灵眸工作空间中的脚本与前端代码采用 **Apache License 2.0** 发布，允许商业使用、修改与再分发，需保留版权声明；其中包含的第三方包（`hobot_mipi_cam`、`hobot_stereonet`、`lings_websocket` 等）遵循各自原始许可。文档内容版权归广州灵鲛科技有限公司所有，转载请注明出处。

| 组件 | 许可 |
| --- | --- |
| 灵眸脚本 / 控制台前端 | Apache-2.0 |
| 文档内容 | CC BY-NC-SA 4.0 |
| 硬件设计文件 | 仅授权合作客户使用 |

## 版本对照

| 文档版本 | 适用产品 | 适用 SDK | 说明 |
| --- | --- | --- | --- |
| V1.0 | LM-3D / LM-3D-GS / LM-3D-KIT / LM-3D-DK | 1.0.x | 首个公开发布版本 |
