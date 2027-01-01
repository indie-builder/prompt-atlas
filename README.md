# Prompt Atlas / 提示词图谱

A clean editorial bilingual prompt platform for AI software engineering. Styled with a living top-half Digital Rain canvas blending monochrome ink and soft pale-blue streams, borderless masthead, and a clean vertical responsive prompt card grid; hover any control, card, or prompt block to reveal its counterpart language in place with zero layout shift, toggle individual cards (`显示原文` / `查看中文`) or the global `中 / EN` switch, read side-by-side in `双语对照`, fill `{{variables}}` live, copy in one click, and share direct links.

面向软件开发的极简双语提示词图谱。顶部配备柔和下落的灰黑与淡蓝色交织数字雨氛围画布与无边界通栏导航，主体为清晰易扫的响应式双栏卡片网格；同时提供**原地悬停即时查看对照释义（零布局偏移）**与**全局 `中 / EN`、卡片「显示原文 / 查看中文」、详情页「English 原文 / 中文对照 / 双语对照」一键切换**，支持实时 `{{variable}}` 变量填参、一键复制与直达链接分享。

## Features

- **Living monochrome + pale-blue Digital Rain & architectural tokens**: Smooth cascading monospace digital rain canvas blending ~60% quiet monochrome ink with ~40% soft pale-blue accent streams across the top `48dvh` (static snapshot under `prefers-reduced-motion`, pauses when hidden), pure `#FFFFFF` / `#202020` canvases, `#FAFAFA` / `#353535` matte specimen preview plates, hairline borders, and `Albert Sans` (`display=optional`, `0.000` CLS) + `PingFang SC` typography.
- **In-place Hover-to-Reveal bilingual glosses (0px CLS)**:
  - **Trigger pills**: Hovering or keyboard-focusing any trigger pill (`立项起手` / `Kickoff`, `UI 质感` / `UI Polish`, etc.) reveals its counterpart language in a non-clipped floating tooltip with instant adjacent handoff.
  - **Prompt cards**: Hovering a card's title/description or matte specimen plate crossfades smoothly in place to peek the counterpart language (0px height shift, zero text occlusion).
  - **Prompt Reader**: Hover the header for a floating counterpart title/description popover, hover variable labels for counterpart labels, and hover `中文释义` / `English` on single-language prompt blocks for a hover-bridged scrollable translation popover (click to open side-by-side `双语对照`).
- **Full explicit switches preserved**:
  - **Global `中 / EN` switch** in the masthead (`localStorage` persisted, 0px width shift).
  - **X-style per-card `显示原文` / `查看中文` toggle** for desktop click and mobile touch.
  - **3-mode Prompt Reader (`English 原文` / `中文对照` / `双语对照`)**: 2-column side-by-side desktop modal + stacked 1:1 Vaul mobile drawer.
- **Synchronized `{{variable}}` fill-in**: Edit variables once and watch both English and Chinese templates update and highlight together; copy either column or the primary prompt directly.
- **Instant bilingual `⌘K` search**: Press `⌘K`, `Ctrl+K`, or `/` to search across Chinese and English titles, aliases, triggers, domains, authors, and prompt text with 0ms animation delay.
- **Direct shareable links**: Every filter (`?trigger=`, `?domain=`) and prompt (`?prompt=<slug>`) persists in the URL.
- **Mobile-native craft**: `100dvh` Vaul sheet, `safe-area-inset` padding, `16px` touch inputs, capability-gated hover states, `prefers-reduced-motion` support, and light/dark themes.

## Quick Start

Requires [Bun](https://bun.sh) 1.2+.

```bash
bun install
bun run dev
```

Build and preview the static production bundle locally:

```bash
bun run build
bun run preview
```

`bun run build` is completely self-contained and reads only the committed public dataset in `src/data/prompts.json`.

## Syncing Content from a Local OKF v0.3 Vault

If you maintain a local Open Knowledge Format (OKF v0.3) prompt vault, compile curated public notes into `src/data/prompts.json` before committing:

```bash
PROMPTS_VAULT_DIR=/path/to/vault bun run sync:content
```

The compiler reads only curated public notes from `wiki/{patterns,concepts,synthesis,entities}/`, strips local paths and private folders, resolves public `x.com` source attribution, and verifies privacy invariants before writing `src/data/prompts.json`.

## Deploy to Vercel

This repository is preconfigured for Vercel in `vercel.json`:

- **Framework**: Vite
- **Install command**: `bun install --frozen-lockfile`
- **Build command**: `bun run build`
- **Output directory**: `dist`
- **Rewrites & headers**: SPA fallback to `/index.html` (preserving `/assets/*`, `/favicon.svg`, `/robots.txt`), immutable caching on `/assets/*`, and standard security headers (`X-Content-Type-Options`, `Referrer-Policy`, `X-Frame-Options`).

To deploy:

1. Open [Vercel](https://vercel.com/new) and import `indie-builder/prompt-atlas`.
2. Keep the detected defaults from `vercel.json` and click **Deploy**.

## Stack

- React 19 + TypeScript + Vite
- [Motion](https://motion.dev)
- [Vaul](https://vaul.emilkowal.ski)
- [Sonner](https://sonner.emilkowal.ski)
- [Lucide](https://lucide.dev)

## License

[MIT](./LICENSE)
