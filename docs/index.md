# 灵眸双目相机

![灵眸 3D 双目相机](assets/images/product-photo.png){ .product-hero }

灵眸（LingMou）是**广州灵鲛科技有限公司**基于地瓜机器人 RDK™ X5 智能计算平台研发的双目立体视觉相机系列。相机采用双颗 1/4″ 图像传感器（默认 IMX219，可选 SC132GS 全局快门）与硬件同步曝光设计，通过 1 路 4-lane MIPI CSI-2 接口与 RDK X5 直连（左右目各 2-lane），可借助 BPU 完成双目深度估计、特征匹配与光流计算，实时输出深度图与点云。整机采用**球面双目立体结构**与黑色一体化密封壳体，左右目光心间距 67 mm，外形尺寸 172 × 70 × 95 mm（宽 × 高 × 深，含连接器），支持外部触发输入/输出，适用于机器人避障、SLAM、工业检测、体积测量、水下检测与具身智能数据采集等场景。

<div class="lm-find" markdown>

**如果你在寻找：**

- **使用 AI 工具编程**：点击页面右上角 **发给 AI** 并选择工具（自动复制全文），或点击 **复制为 Markdown** 复制本页原文，粘贴到 AI 工具中辅助开发；也可直接参阅 [示例代码](examples.md) 与 [API 参考](api.md)
- **下载操作手册**：点击 [下载《灵眸 RDK 双目相机操作手册》（PDF）](assets/files/lingmou-rdk-operation-manual.pdf){ download }，或查看 [相关资料](resources.md#文档下载)
- **网页控制台 / 启动项切换**：参见 [网页控制台](web-console.md) 与 [启动项与运行模式](camera-options.md)
- **原理图、规格书和示例代码**：参见 [相关资料](resources.md)
- **第一次点亮相机**：参见 [安装连接](install.md) 与 [快速开始](quick-start.md)
- **RDK X5 系统与开发环境**：参见 [开发环境搭建](environment.md) 与 [系统镜像烧录](flashing.md)
- **多块板子同时使用**：参见 [多板隔离与网络](multi-board.md)
- **双目标定**：参见 [相机标定](calibration.md)
- **深度图 / 点云 / 测距**：参见 [深度感知与点云](depth.md)
- **时间同步与故障诊断**：参见 [时间同步与诊断](diagnostics.md)
- **问题排查**：参见 [产品 FAQ](faq.md) 或联系 [技术支持](support.md)

</div>

## 型号列表

<div class="lm-sku-grid" markdown>

<div class="lm-sku-card" markdown>
<div class="sku">SKU: LM-3D</div>
<div class="name">灵眸 3D 双目相机</div>
<div class="desc">标准版，67 mm 基线，可见光成像，适配 RDK X5</div>
</div>

<div class="lm-sku-card" markdown>
<div class="sku">SKU: LM-3D-GS</div>
<div class="name">灵眸 3D-GS 双目相机</div>
<div class="desc">SC132GS 全局快门版，高速运动场景无果冻效应</div>
</div>

<div class="lm-sku-card" markdown>
<div class="sku">SKU: LM-3D-KIT</div>
<div class="name">灵眸 3D 相机套件</div>
<div class="desc">相机 + RDK X5（8 GB）+ 双路 FPC 线 + 安装支架</div>
</div>

<div class="lm-sku-card" markdown>
<div class="sku">SKU: LM-3D-DK</div>
<div class="name">灵眸 3D 开发套件</div>
<div class="desc">套件 + 标定板 + 电源适配器 + 铝合金外壳</div>
</div>

</div>

| SKU | 产品 |
| --- | --- |
| LM-3D | 灵眸 3D 双目相机（IMX219，默认） |
| LM-3D-GS | 灵眸 3D-GS 双目相机（SC132GS 全局快门） |
| LM-3D-KIT | 灵眸 3D 双目相机套件 |
| LM-3D-DK | 灵眸 3D 双目相机开发套件 |

## 产品特性

- 基于 **RDK X5**（Sunrise 5，8×A55 @1.5 GHz + 10 TOPS BPU）平台设计，占用 1 路 4-lane MIPI CSI-2（左右目各 2-lane），另一路 CSI 可扩展第二台相机
- 默认搭载双颗 **IMX219**（1/4″，8 MP，3280 × 2464，卷帘快门），细节丰富，适合高精度测量与目标识别
- 可选 **SC132GS 全局快门**版本（1280 × 1080 @ 30 fps），高速运动场景无果冻效应
- **硬件同步曝光**：左右目共用同一时钟源与同一触发信号，曝光同步偏差 <span class="tbd">待实测</span>
- 67 mm 标准基线（左右光心间距）+ 球面广角镜头（F2.0），水平视场角 96.8°（SC132GS 模式），0.2 m ~ 10 m 有效测距区间
- 支持 **850 nm 近红外增强**（IR 版可选，无 IR-Cut 滤光片），配合主动红外补光可在低照度、无纹理环境工作
- 板载 **IMU**（选配 ICM42688-P），输出相机坐标系下的加速度与角速度，便于 VIO / SLAM 融合
- 支持**外触发输入与同步输出**，可与激光雷达、IMU、多台相机组成硬件同步采集系统
- 兼容 RDK X5 官方双目驱动与 TROS / ROS 2 节点，`mipi_cam` 直接出图，`hobot_stereonet` 直接出深度
- 球面双目镜头罩 + 黑色一体化密封壳体，正面 **4 × Ø6.3 贯穿安装孔**（孔距 132 × 54 mm）与顶部 **2 × Ø6.3 + Ø7.7 贯穿安装孔**，支持快速集成到机器人本体或云台

!!! note "关于本页参数"
    本页所列参数为灵眸 3D 系列 V1.0 标称值，实际以随货《产品规格书》与出厂标定报告为准。标注 <span class="tbd">待实测</span> 的项将在量产版本中补齐。

## 资源接口

![灵眸双目相机板载资源](assets/images/hardware-overview.svg){ .doc-figure }

1. **左目图像传感器** IMX219（默认）/ SC132GS（可选）
2. **右目图像传感器** IMX219（默认）/ SC132GS（可选）
3. **左目镜头** 1.75 mm / F2.0，水平视场角 96.8°
4. **右目镜头** 1.75 mm / F2.0，与左目同批次配对
5. **补光 / 状态指示灯** 上电指示、采集指示（IR 版本含红外补光接口）
6. **主 FPC 连接器** 30 Pin / 0.5 mm，1 路 4-lane MIPI CSI-2（左右目各 2-lane）+ I²C + 电源
7. **同步接口** GH1.25-4P，外触发输入 / 同步输出
8. **IMU** ICM42688-P（选配），6 轴
9. **正面安装孔** 4 × Ø6.3 贯穿，孔距 132 × 54 mm
10. **顶部安装孔** 2 × Ø6.3 贯穿 + 1 × Ø7.7 贯穿，沿长度方向间距 19 / 55 / 55 mm
11. **外壳** 黑色一体化密封壳体，球面双目镜头罩
12. **散热面** 与传感器背板贴合，建议贴合导热垫

!!! tip "双路输出"
    灵眸 3D 为**单连接器双路输出**设计：一根 FPC 同时承载左右目的 MIPI 差分对，占用 RDK X5 的 1 路 4-lane CSI（左右目各 2-lane），由设备树拆分为两个视频节点（左目 `/dev/video0`、右目 `/dev/video2`）。因此 RDK X5 的另一路 CSI 接口仍可用于接入第二台相机或其他传感器。

## 引脚分布

![灵眸双目相机接口与引脚定义](assets/images/pinout.svg){ .doc-figure }

### 主 FPC 连接器（30 Pin）

| 引脚 | 信号 | 类型 | 说明 |
| --- | --- | --- | --- |
| 1 | GND | 电源 | 地 |
| 2 | MIPI0_D0_N | 差分 | 左目数据通道 0 − |
| 3 | MIPI0_D0_P | 差分 | 左目数据通道 0 + |
| 4 | GND | 电源 | 地 |
| 5 | MIPI0_D1_N | 差分 | 左目数据通道 1 − |
| 6 | MIPI0_D1_P | 差分 | 左目数据通道 1 + |
| 7 | GND | 电源 | 地 |
| 8 | MIPI1_D0_N | 差分 | 右目数据通道 0 − |
| 9 | MIPI1_D0_P | 差分 | 右目数据通道 0 + |
| 10 | GND | 电源 | 地 |
| 11 | MIPI1_D1_N | 差分 | 右目数据通道 1 − |
| 12 | MIPI1_D1_P | 差分 | 右目数据通道 1 + |
| 13 | GND | 电源 | 地 |
| 14 | MCLK | 输入 | 主时钟 24 MHz（由 RDK X5 提供） |
| 15 | GND | 电源 | 地 |
| 16 | SCL0 | I²C | 左目 SCCB 时钟 |
| 17 | SDA0 | I²C | 左目 SCCB 数据 |
| 18 | GND | 电源 | 地 |
| 19 | SCL1 | I²C | 右目 SCCB 时钟 |
| 20 | SDA1 | I²C | 右目 SCCB 数据 |
| 21 | GND | 电源 | 地 |
| 22 | CAM_RST_N | 输出 | 传感器复位（低有效） |
| 23 | CAM_PWDN | 输出 | 传感器掉电控制 |
| 24 | FSIN | 输入 | 帧同步 / 外触发输入 |
| 25 | GND | 电源 | 地 |
| 26 | 3V3 | 电源 | 3.3 V，传感器与 IMU 供电 |
| 27 | 3V3 | 电源 | 3.3 V |
| 28 | GND | 电源 | 地 |
| 29 | 5V | 电源 | 5 V，补光与风扇（预留） |
| 30 | GND | 电源 | 地 |

!!! warning "接线前必读"
    FPC 排线**有方向**：带触点一面朝向连接器金手指，插到底后压下卡扣。反插会损坏传感器。详细步骤见 [安装连接](install.md)。

### 同步接口（GH1.25-4P）

| 引脚 | 信号 | 方向 | 说明 |
| --- | --- | --- | --- |
| 1 | GND | — | 地 |
| 2 | TRIG_IN | 输入 | 外触发输入，3.3 V CMOS，上升沿有效 |
| 3 | SYNC_OUT | 输出 | 曝光同步输出，3.3 V CMOS，脉宽可配 |
| 4 | 3V3 | 输出 | 对外供电，最大 100 mA |

## 产品尺寸

![灵眸 3D 相机正视图](assets/images/dimensions-front.png){ .doc-figure }

<div class="lm-dim-grid" markdown>
<figure markdown>
![灵眸 3D 相机侧视图](assets/images/dimensions-side.png)
<figcaption>侧视图：总深 95 mm（含连接器），壳体深 72 mm，含球面镜头罩 83 mm</figcaption>
</figure>
<figure markdown>
![灵眸 3D 相机俯视图](assets/images/dimensions-top.png)
<figcaption>俯视图：顶部 2 × Ø6.3 贯穿 + 1 × Ø7.7 贯穿，间距 19 / 55 / 55 mm</figcaption>
</figure>
</div>

| 项目 | 数值 |
| --- | --- |
| 外形尺寸（宽 × 高 × 深） | **172 × 70 × 95 mm**（含连接器与球面镜头罩） |
| 壳体尺寸（宽 × 高 × 深） | 148 × 70 × 72 mm；含球面镜头罩深 83 mm |
| 基线距离（左右光心） | **67 mm** |
| 正面安装孔 | 4 × Ø6.3 贯穿，孔距 132 × 54 mm |
| 顶部安装孔 | 2 × Ø6.3 贯穿 + 1 × Ø7.7 贯穿，间距 19 / 55 / 55 mm |
| 光轴高度 | 35 mm（距顶面，壳体高 70 mm 中心） |
| 重量（不含线材） | <span class="tbd">待确认</span> g |
| 工作温度 | −20 ℃ ~ 60 ℃ |

!!! tip "3D 图纸"
    结构设计所需的 STEP / STP 模型与 2D 图纸见 [相关资料](resources.md)。上图为数据手册中的机械尺寸图，单位均为 mm。

---

<div class="lm-feedback" markdown>
本页内容对你有帮助吗？发现错误或有补充建议，欢迎填写 [文档反馈问卷](https://wj.qq.com/s2/00000000/0000/)，或直接发邮件至 <support@lingjiao.com>。
</div>
