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

| 资源 | 地址 | 说明 |
| --- | --- | --- |
| 灵眸 SDK | `https://gitee.com/sandwiched-milk-candy/lingmou-sdk`（待建） | C / C++ / Python SDK 与示例 |
| ROS 2 功能包 | `https://gitee.com/sandwiched-milk-candy/lingmou_ros2`（待建） | `lingmou_camera` 节点 |
| 出厂镜像 | 联系技术支持获取 | 预装驱动与示例的 RDK X5 镜像 |
| 标定工具 | `lingmou-sdk/tools/calibrate.py` | 双目标定脚本 |
| 问题反馈 | `https://gitee.com/sandwiched-milk-candy/lingmoor3-d/issues` | Bug 与文档纠错 |

!!! note "仓库地址说明"
    文档仓库为 <https://gitee.com/sandwiched-milk-candy/lingmoor3-d>。SDK 与 ROS 2 功能包仓库尚未创建，表中地址为预留路径，创建后请在本页同步修改。

## 第三方参考资料

| 资料 | 说明 | 链接 |
| --- | --- | --- |
| RDK X5 产品页 | 板卡规格与官方配件 | <https://developer.d-robotics.cc/rdkx5> |
| RDK 文档中心 | 系统、TROS、算法开发文档 | <https://developer.d-robotics.cc/> |
| RDK 双目相机手册 | 官方双目相机参考实现 | <https://developer.d-robotics.cc/accessories_stereo_camera_doc/overview> |
| TROS 文档 | 机器人操作系统与 BPU 推理节点 | <https://developer.d-robotics.cc/rdk_doc/> |
| OpenCV 双目标定 | `stereoCalibrate` 官方说明 | <https://docs.opencv.org/4.x/d9/d0c/group__calib3d.html> |

## 开源许可

灵眸 SDK 与示例代码采用 **Apache License 2.0** 发布，允许商业使用、修改与再分发，需保留版权声明。文档内容版权归广州灵鲛科技有限公司所有，转载请注明出处。

| 组件 | 许可 |
| --- | --- |
| 灵眸 SDK / 示例 | Apache-2.0 |
| 文档内容 | CC BY-NC-SA 4.0 |
| 硬件设计文件 | 仅授权合作客户使用 |

## 版本对照

| 文档版本 | 适用产品 | 适用 SDK | 说明 |
| --- | --- | --- | --- |
| V1.0 | LM-3D / LM-3D-GS / LM-3D-KIT / LM-3D-DK | 1.0.x | 首个公开发布版本 |
