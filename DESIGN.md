# Design System: Agent Harness Learning Guide

> 本设计文档遵循已安装的 Stitch skills（`taste-design`、`design-md`、`stitch-extract-design-md`、`enhance-prompt`）编写，与 [.stitch/DESIGN.md](./.stitch/DESIGN.md) 保持同步（含 Stitch 可解析的 YAML Frontmatter）。
> 注：当前 Remote 环境未连接 Stitch MCP 服务，未调用云端生图/同步接口，页面视觉与动效均严格按照已安装 Stitch skill 的设计规范在本地 Vue 3 + GSAP 项目中实现。

## 1. Visual Theme & Atmosphere
克制、通透、富有建筑感的技术专著阅读界面（Gallery-Airy Technical Monograph）。全站统一采用 **Zinc 中性色阶**（杜绝暖灰/冷灰混搭），仅保留单一克制主强调色 **Deep Studio Teal (`#0F766E`)**，让长篇中文技术阅读、端到端 7 步执行链路与 6 阶段建设路线保持清晰视觉重心。

## 2. Color Palette & Roles
- **Studio Alabaster Canvas (`#F9FAFB`)** — 主画布背景
- **Pure Gallery Surface (`#FFFFFF`)** — 主卡片、架构浏览器与流程图画板填充
- **Muted Zinc Surface (`#F4F4F5`)** — 次级轨道、表头、公开资料引用胶囊底色
- **Charcoal Zinc-950 Ink (`#18181B`)** — 主标题、正文强强调与「公开资料观点」纪实锚边（禁用纯黑 `#000000`）
- **Steel Zinc-600 Body (`#52525B`)** — 正文段落与技术阐释
- **Muted Zinc-500 Meta (`#71717A`)** — 辅助元信息、日期与待定预留说明
- **Whisper Border (`rgba(228, 228, 231, 0.85)`)** — 1px 建筑感结构分割线
- **Deep Studio Teal (`#0F766E`)** — 全站唯一主强调色（饱和度 `< 80%`），用于主 CTA、导航激活态、「综合归纳」视觉区隔、Model 推理节点与验收进度
- **Studio Teal Mist (`#F0FDFA`)** — 「综合归纳」面板与验收清单的柔和底色
- **Editorial Rose Alert (`#BE123C` / `#FFF1F2`)** — 仅保留给反模式警示与缺失后果诊断

## 3. Typography Rules
- **Display & UI Sans**：`Outfit` + `Noto Sans SC`（禁用 `Inter` 及 `Georgia` / `Times New Roman` 等通用衬线体），主标题紧字距（`-0.03em`）、以字重与克制字阶建立层级。
- **Body**：`Noto Sans SC` `400` 字重，`1rem` 起步，行高 `1.78`，段落行宽约束在 `65ch` 内。
- **Mono**：`JetBrains Mono` 等宽数字，用于编号、阶段码、引用号与实证数据。

## 4. Layout & Responsive Principles
- 非对称首屏分栏（左文右架构浏览器），**首屏仅保留 1 个主 CTA**。
- **禁用三等宽横向卡片行**：实证数据区采用非对称 Bento（`1.3fr / 1fr` 主从格局），归纳要点区采用 `border-top` 极简建筑分割行代替卡片嵌套。
- `< 768px` 严格折叠为单列布局，顶部导航折叠为带清晰文字标签的移动端抽屉菜单，全部可点击元素满足 `>= 44px` 触控热区，零水平溢出。

## 5. Motion Philosophy (GSAP)
- 采用带重量感的弹性缓动（`power4.out` / `back.out(1.15)`），禁止生硬线性过渡。
- 仅对 GPU 合成属性 `transform` 与 `opacity` 做动画，结合瀑布式 stagger 进场与活动节点轻柔呼吸微动效，并完整支持 `prefers-reduced-motion`。
