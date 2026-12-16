# 灵眸双目相机 · 产品文档站

广州灵鲛科技有限公司 · 灵眸（LingMou）系列双目立体视觉相机官方文档。

本站基于 **MkDocs + Material for MkDocs** 构建，纯 Markdown 编写，可托管到 Gitee Pages / GitHub Pages / 任意静态服务器。

---

## 快速开始

```bash
# 1. 安装依赖（建议使用虚拟环境）
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# 2. 本地预览（带热重载，改完 md 自动刷新）
mkdocs serve
# 浏览器打开 http://127.0.0.1:8000

# 3. 构建静态站点
mkdocs build
# 产物在 site/ 目录
```

Windows 用户可直接双击 `build.bat`（构建）或 `serve.bat`（预览）。

---

## 目录结构

```
RDK_markdown/
├── mkdocs.yml                  # 站点配置（导航、主题、插件）
├── requirements.txt            # Python 依赖
├── README.md                   # 本文件
├── build.bat / serve.bat       # Windows 一键构建 / 预览
├── hooks/
│   └── embed_markdown.py       # 构建钩子：把每页 Markdown 原文嵌入 HTML
├── docs/                       # 所有文档内容
│   ├── index.md                # 产品简介（首页）
│   ├── specifications.md       # 规格参数
│   ├── install.md              # 安装连接
│   ├── quick-start.md          # 快速开始
│   ├── web-console.md          # 网页控制台
│   ├── camera-options.md       # 启动项与运行模式
│   ├── environment.md          # 开发环境搭建
│   ├── multi-board.md          # 多板隔离与网络
│   ├── calibration.md          # 相机标定
│   ├── depth.md                # 深度感知与点云
│   ├── diagnostics.md          # 时间同步与诊断
│   ├── examples.md             # 示例代码
│   ├── api.md                  # API 参考
│   ├── flashing.md             # 系统镜像烧录
│   ├── resources.md            # 相关资料下载
│   ├── faq.md                  # 产品 FAQ
│   ├── support.md              # 技术支持
│   ├── changelog.md            # 更新日志
│   ├── assets/
│   │   ├── images/             # 图片（SVG 示意图 / 实拍图）
│   │   └── files/              # 可下载文件（规格书 PDF、3D 模型等）
│   ├── javascripts/
│   │   └── lm-tools.js         # 「复制为 Markdown / 发给 AI」工具条
│   └── stylesheets/extra.css   # 品牌样式
└── site/                       # 构建产物（不纳入版本管理）
```

---

## 页面工具条：复制为 Markdown / 发给 AI

每个页面右上角（标题上方）有两个按钮，效果与 Waveshare 文档站一致：

| 按钮 | 行为 |
| --- | --- |
| **复制为 Markdown** | 把本页 Markdown **原文**复制到剪贴板（含表格、代码块、提示块），可直接粘贴到 AI 对话框或 Typora |
| **发给 AI ▾** | 展开菜单选择 AI 工具（DeepSeek / Kimi / 豆包 / 腾讯元宝 / 通义千问 / 智谱清言 / ChatGPT），点击后自动复制「引导语 + 全文」并新开该工具页面，粘贴即可 |

实现方式（纯前端，无额外插件）：

- `hooks/embed_markdown.py`：构建时把每页的 Markdown 原文以 base64 写入隐藏节点 `#lm-md-source`
- `docs/javascripts/lm-tools.js`：读取该节点，渲染按钮、处理复制与菜单；用 `document$` 订阅，兼容 Material 的 instant loading
- 样式在 `docs/stylesheets/extra.css` 末尾的「页面工具条」段落

### 修改 AI 工具列表

编辑 `docs/javascripts/lm-tools.js` 顶部的 `AI_TOOLS` 数组即可，例如增加通义灵码：

```js
{ name: "通义灵码", url: "https://lingma.aliyun.com/" },
```

### 修改发给 AI 的引导语

同文件顶部的 `PROMPT_HEAD`：

```js
var PROMPT_HEAD = "以下是我正在阅读的产品文档页面（Markdown 格式），请先阅读，再回答我的问题：\n\n";
```

### 注意

- 剪贴板 API 需要 HTTPS 或 localhost；在 `file://` 或旧浏览器下会自动回退到 `execCommand("copy")`
- 代码块右上角的「复制代码」按钮由 Material 主题自带（`content.code.copy`），**鼠标悬停**在代码块上才显示，不需要额外配置
- 如果新增了页面但按钮没出现，检查该页是否有内容（空页面不会注入原文节点）

---

## 如何编辑内容

### 修改文字

直接用任意编辑器打开 `docs/*.md`，改完保存即可（`mkdocs serve` 会自动刷新）。

### 新增一个页面

1. 在 `docs/` 下新建 `xxx.md`
2. 在 `mkdocs.yml` 的 `nav:` 中加入一行：

```yaml
nav:
  - 产品简介: index.md
  - 你的新页面: xxx.md
```

### 替换图片

1. 把图片放到 `docs/assets/images/`，建议命名 `模块-用途.svg/png`，例如 `hardware-overview.png`
2. 在 Markdown 中引用（**相对 `docs/` 的路径**）：

```markdown
![灵眸 3D 相机实体图](assets/images/product-photo.png){ .product-hero }
```

`{ .doc-figure }` 会应用统一边框与居中样式；产品主图用 `{ .product-hero }`。

!!! tip "实拍图建议"
    产品图建议 1600 px 宽、白底或浅灰底、45° 视角；接口标注图建议在图上用 1~12 的编号，与正文列表一一对应（与 Waveshare 文档风格一致）。

### 标注“待确认”的内容

文中所有需要你填写的参数都用橙色虚线标签标出：

```markdown
| 重量 | <span class="tbd">待确认</span> g |
```

全部找出：

```bash
grep -rn "class=\"tbd\"" docs/
```

### 修改品牌色 / Logo

- 品牌色：`docs/stylesheets/extra.css` 顶部的 `--lm-navy` / `--lm-teal`
- Logo / favicon：替换 `docs/assets/images/logo.png`（当前为灵鲛鲨鱼电路标，300×300 PNG）
- 站点名称、公司名：`mkdocs.yml` 的 `site_name` / `copyright`

---

## 需要你确认并填写的内容清单

以下是初稿中的占位项，建议上线前逐项补齐（可直接搜索定位）：

| 位置 | 内容 | 说明 |
| --- | --- | --- |
| `mkdocs.yml` | `site_url`、`repo_url` | GitHub 仓库地址 |
| `docs/index.md` | 型号命名（LM-3D 等） | 按实际产品线调整 |
| `docs/index.md` | 外形尺寸、安装孔距、重量 | 机械参数 |
| `docs/specifications.md` | 功耗、重量、认证 | 电气与环境参数 |
| `docs/specifications.md` | 分辨率模式表 | 以实际固件支持的模式为准 |
| `docs/specifications.md` | 测距性能表 | 按实测数据修正 |
| `docs/index.md` | 30 Pin 引脚表 | **必须**按实际原理图核对 |
| `docs/depth.md` | BPU 占用率、内存占用 | 实测数据 |
| `docs/resources.md` | 所有下载链接 | 已放入《灵眸 RDK 双目相机操作手册》PDF（`docs/assets/files/lingmou-rdk-operation-manual.pdf`）；其余文件上传到 `docs/assets/files/` 后改为真实链接 |
| `docs/support.md` | 电话、企业微信、地址 | 联系方式 |
| `docs/index.md` 底部 | 文档反馈问卷链接 | 腾讯问卷地址 |
| `docs/support.md` | 电话、企业微信、地址 | 联系方式 |

---

## 部署到 GitHub Pages

仓库地址：<https://github.com/chosen-boy/Lingmoor3D>，`main` 分支放源码，`gh-pages` 分支放 `site/` 构建产物。

### 方式一：手动推送 gh-pages（最简单）

```bash
# 1. 提交源码并推送到 main
git add .
git commit -m "docs: 更新文档"
git push origin master:main

# 2. 构建静态文件
mkdocs build --strict

# 3. 把 site/ 内容推到 gh-pages 分支
# 注意：mkdocs build 会清空 site/，site/.git 无法保留，需在临时目录初始化仓库
rm -rf /tmp/lm_pages && mkdir -p /tmp/lm_pages && cp -r site/. /tmp/lm_pages/
cd /tmp/lm_pages
git init
git add -A
git commit -m "build: 站点构建"
git push -f git@github.com:chosen-boy/Lingmoor3D.git HEAD:gh-pages
```

然后在 GitHub 仓库页面 → **Settings → Pages**：
- **Source** 选 `Deploy from a branch`
- **Branch** 选 `gh-pages` / `(root)` → **Save**

访问地址：<https://chosen-boy.github.io/Lingmoor3D/>

!!! warning "关于 site/.git"
    `mkdocs build` 每次都会清空 `site/` 目录，在 `site/` 内初始化的 `.git` 会被删除。构建产物请在临时目录提交后再推送到 `gh-pages`，或改用下面的 GitHub Actions 自动构建。

### 方式二：GitHub Actions 自动构建（推荐团队使用）

在仓库根目录新建 `.github/workflows/deploy.yml`，推送到 `main` 后自动构建并发布到 `gh-pages`：

```yaml
name: docs
on:
  push:
    branches: [main]

permissions:
  contents: write

jobs:
  build-deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-python@v5
        with:
          python-version: '3.11'
      - run: pip install -r requirements.txt
      - run: mkdocs build --strict
      - uses: peaceiris/actions-gh-pages@v4
        with:
          github_token: ${{ secrets.GITHUB_TOKEN }}
          publish_dir: ./site
```

### 方式三：任意静态托管

`mkdocs build` 产出的 `site/` 是纯静态文件，可直接放到：

- 公司自有服务器（Nginx 指向 `site/` 目录）
- 阿里云 OSS / 腾讯云 COS（开启静态网站托管）
- Netlify / Vercel / Cloudflare Pages

Nginx 配置示例：

```nginx
server {
    listen 80;
    server_name docs.example.com;
    root /var/www/lingmoor3-d/site;
    index index.html;

    location / {
        try_files $uri $uri/ $uri.html =404;
    }
}
```

---

## 写作约定

为保持全站风格统一，新增内容请遵循：

| 项目 | 约定 |
| --- | --- |
| 标题层级 | 页面唯一 `#` 一级标题；正文用 `##` / `###` |
| 表格 | 参数类内容一律用表格，不要用列表罗列 |
| 提示块 | 注意事项用 `!!! warning`，技巧用 `!!! tip`，补充说明用 `!!! note` |
| 代码块 | 必须标注语言（`bash` / `python` / `cpp` / `yaml`） |
| 命令 | 只写可直接执行的命令，不要写 `<待填>` 之外的占位符 |
| 图片 | 统一放 `docs/assets/images/`，文件名用英文短横线 |
| 单位 | 距离用 mm / m，角度用 °，温度用 ℃，频率用 Hz |
| 链接 | 站内链接用相对路径 `xxx.md`，不要写绝对 URL |

---

## 许可

- 文档内容：CC BY-NC-SA 4.0
- 示例代码：Apache-2.0

© 2026 广州灵鲛科技有限公司
