# Prompt Atlas / 提示词图谱

A public bilingual prompt platform for AI software engineering. Browse curated prompts by engineering moment, toggle individual cards between Chinese and original English, fill `{{variables}}` live in a parallel bilingual reader, copy in one click, and share direct links.

面向软件开发的公开中英双语提示词图谱。按研发场景浏览精选提示词，支持卡片级「显示原文 / 查看中文」即时切换、详情页「English 原文 / 中文对照 / 双语对照」三模式并行阅读、实时 `{{variable}}` 变量填参、一键复制与直达链接分享。

## Features

- **X-style per-card language toggle**: Flip any card in place between Simplified Chinese and English (`显示原文` / `查看中文`) without opening the reader.
- **Global `中 / EN` switch**: Switch all interface labels, trigger moments, domains, and default card language at once (`localStorage` persisted).
- **Parallel bilingual Prompt Reader**: Switch between `English 原文`, `中文对照`, and side-by-side `双语对照` (2-column grid on desktop, stacked inside a 1:1 Vaul bottom sheet on mobile).
- **Synchronized `{{variable}}` fill-in**: Edit variables once and watch both English and Chinese templates update and highlight together; copy either column or the primary prompt directly.
- **Instant bilingual `⌘K` search**: Press `⌘K`, `Ctrl+K`, or `/` to search across Chinese and English titles, aliases, triggers, domains, authors, and prompt text with zero animation delay.
- **Direct shareable links**: Every filter (`?trigger=`, `?domain=`) and prompt (`?prompt=<slug>`) persists in the URL for direct sharing.
- **Mobile-native craft**: `100dvh` sheets, `safe-area-inset` padding, `16px` touch inputs, capability-gated hover states, `prefers-reduced-motion` support, and light/dark themes.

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
