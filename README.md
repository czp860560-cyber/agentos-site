# AgentOS — 让智能体真正跑起来

> 把模型、工具与记忆组织成可编排的运行环境，从原型到生产，一条链路搞定。

**在线演示：** <https://agentos.loc.cc/>

![AgentOS 首页](docs/hero.jpg)

## 这是什么

AgentOS 是一个智能体运行环境的产品落地页，纯静态实现：首屏是可拖拽旋转的 Three.js 粒子星系，往下依次是能力、控制台、多智能体圆桌会议、场景、流程、终端演示、数据、客户、定价与常见问题。

- 纯静态：HTML + CSS + 原生 JavaScript（ES Module），无需构建、无框架依赖
- 3D 场景：Three.js r160（已随仓库本地化，不依赖 CDN）
- 本地字体：Inter 可变字重 + JetBrains Mono，离线可用
- 已部署：GitHub Pages + 自定义域名 + Let's Encrypt 自动 HTTPS

## 页面区块

| # | 区块 | 说明 |
|---|------|------|
| 01 | 首屏 Hero | 3200 粒子星系 + 位移核心 + 轨道卫星，**按住拖动旋转**（带惯性）、滚轮联动镜头 |
| 02 | 能力 Capabilities | Bento 卡片：工作流编排、长期记忆、工具调用、多模型路由、全程可观测 |
| 03 | 控制台 Console | 滚动叙事：左侧步骤随滚动切换右侧应用窗口的三个视图（概览 / 工作流 / 追踪） |
| 04 | 圆桌会议 Roundtable | 四个角色围桌讨论：**数据流弧线 + 数据包**、思考轨迹逐条出现、发言打字输出、五步工作流条同步推进 |
| 05 | 场景 Scenarios | 客服 / 研发 / 数据三类落地场景与量化指标 |
| 06 | 流程 Pipeline | 四步搭好智能体，时间线随滚动画线 |
| 07 | 快速开始 Quickstart | 终端逐字打字演示，可重新播放 |
| 08 | 数据 Metrics | 数字滚动动画 |
| 09 | 客户评价 Voices | 三张引言卡 |
| 10 | 定价 Pricing | Community / Pro / Enterprise 三档 |
| 11 | 常见问题 FAQ | 六条手风琴问答 |
| 12 | 行动号召 CTA + 页脚 | — |

## 交互与动效

- **3D 拖拽**：pointer capture 指针捕获，松手带惯性滑行，松手后自动恢复缓慢自转；鼠标移动带轻微视差
- **滚动揭示**：按内容类型分四种——标题遮罩行揭示、卡片缩放 + 渐显、章节标签左侧滑入、正文上浮，`--d` 错峰 80–200ms，进入视口 12% 触发且只播一次
- **滚动联动**：顶部进度条、导航高亮、右侧区块导航点、Hero 视差缩放淡出、控制台 sticky 面板切换、时间线画线、数字计数、终端打字
- **卡片交互**：悬停 3D 倾斜 + 跟随鼠标的暖色光斑 + 双层阴影加深
- **圆桌会议**：SVG 弧线 `stroke-dashoffset` 虚线流动 + `offset-path` 数据包移动；点击角色或名单可立即切换发言者，悬停暂停自动推进

## 性能与可访问性

- 粒子数量按屏幕分档（3200 / 窄屏 1500），DPR 上限 1.5（窄屏 1.25），高分屏关闭 MSAA
- 渲染限帧约 60fps；连续 75 帧平均间隔 > 24ms 时自动下调渲染分辨率（最低 0.8）
- 页面隐藏、首屏滚出视口时暂停 3D 渲染，回到视口恢复
- 滚动揭示只用 `opacity / translate / scale`，不使用 `filter: blur` 过渡与 `backdrop-filter`，避免大面积重绘
- 支持 `prefers-reduced-motion`：**降低动效强度而不冻结页面**（3D 半速、跑马灯变慢）
- WebGL 不可用时自动切换为 2D Canvas 粒子网络兜底；JS 关闭时内容仍完整可见
- 所有可交互元素带 `:focus-visible` 焦点环，导航支持键盘操作

## 技术栈

- **Three.js 0.160**（`vendor/three.module.js`）：自定义 GLSL 着色器（顶点位移 Fresnel 核心、差速旋转星系粒子）、Sprite 光晕、星座连线
- **原生 CSS**：自定义属性、`translate/scale` 独立变换、`clamp()` 流体排版、Grid 响应式布局
- **原生 JS**：IntersectionObserver 揭示与区块联动、rAF 节流滚动、指针事件拖拽
- **字体**：Inter（Latin，可变字重）+ JetBrains Mono（400/500），中文走系统最优字体栈

## 目录结构

```text
.
├── index.html              # 页面结构
├── style.css               # 全部样式（含响应式与减少动效适配）
├── app.js                  # 3D 场景、拖拽、揭示、圆桌、控制台、终端等逻辑
├── fallback2d.js           # WebGL 不可用时的 2D 粒子兜底
├── CNAME                   # 自定义域名：agentos.loc.cc
├── docs/                   # README 预览图
└── vendor/
    ├── three.module.js     # Three.js r160（本地化）
    └── fonts/              # Inter / JetBrains Mono woff2
```

## 本地运行

不需要构建，任意静态服务器即可（直接双击 `index.html` 会因 ES Module 跨域限制无法加载 Three.js）：

```bash
python -m http.server 8899
# 打开 http://127.0.0.1:8899/
```

## 部署

仓库已开启 GitHub Pages（`main` 分支根目录），推送到 `main` 即自动发布：

1. DNS：`agentos.loc.cc` 的 4 条 A 记录指向 GitHub Pages（185.199.108–111.153），无 AAAA 残留
2. 仓库 Settings → Pages：Custom domain 填 `agentos.loc.cc`，并勾选 Enforce HTTPS
3. 域名验证：DNS 中保留 `_github-pages-challenge-czp860560-cyber.agentos.loc.cc` 的 TXT 记录
4. 证书由 GitHub 自动向 Let's Encrypt 申请并每 90 天自动续期

## 更多截图

**控制台 · 滚动切换视图**

![控制台](docs/console.jpg)

**圆桌会议 · 数据流与思考过程**

![圆桌会议](docs/roundtable.jpg)

**定价**

![定价](docs/pricing.jpg)

## License

MIT
