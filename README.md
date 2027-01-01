# Prompt Atlas / 提示词图谱

A clean editorial bilingual prompt platform for AI software engineering. Styled with a living top-half Digital Rain canvas, borderless masthead, crisp two-row discovery bar, and tactile responsive prompt cards; hover any card or prompt block to reveal its counterpart language in place with zero layout shift, browse by engineering moment, domain, or creator, sort by real X bookmarks & likes, fill `{{variables}}` live with session memory, copy in one click, export 2x Retina PNG specimen cards, and share direct parameterized links.

面向软件开发的极简双语提示词图谱。顶部配备柔和下落的灰黑与淡蓝色交织数字雨画布与无边界导航，主体为清晰易扫的响应式双栏卡片网格；支持**原地悬停即时查看双语对照（零布局偏移）**、按研发场景 / 领域 / **X 创作者**聚合筛选、真实 X 收藏与点赞热度排序、跨卡片 `{{variable}}` 变量填参记忆、一键复制、2x Retina PNG 标本卡片导出与带参分享链接。

## Features

- **Zero-CLS Editorial Architecture & Self-Hosted Assets**: Self-hosted `Albert Sans` variable woff2 (`font-display: optional`), self-hosted curated X author avatars (`public/avatars/`), light & dark architectural tokens, `prefers-reduced-motion` / `prefers-reduced-transparency` / `prefers-contrast: more` adaptation, and a strict `'self'` + SHA-256 `Content-Security-Policy`.
- **In-Place Hover-to-Reveal Bilingual Glosses (0px CLS)**:
  - **Trigger pills & sort selector**: Hovering or keyboard-focusing reveals the counterpart language in a non-clipped floating tooltip with instant adjacent handoff.
  - **Prompt cards**: Hovering title/description or matte specimen plates crossfades smoothly in place to peek the counterpart language.
  - **Prompt Reader**: Side-by-side desktop bilingual comparison modal + 1:1 Vaul mobile bottom drawer with live variable fill and keyboard `←`/`→` paging.
- **Creators Directory & Author Spotlight**: Browse all curated X creators with real avatars, curated counts, and aggregated X likes/bookmarks; click any card or reader author chip to filter via `?author=<handle>`.
- **Real X Popularity Metrics & Dedicated Sorts**: Surface real X likes & bookmarks on every card, reader header, source link, and command palette entry; sort by `最新优先` / `最早优先` / `收藏最多` / `点赞最多` / `综合热度`.
- **Hidden Pixel Walker Easter Egg**: Zero landing-page clutter — a minimalist monochrome 4px-grid pixel walker surprises you at the bottom of the page (click to return to top), peeks curiously in empty search/filter states, and patrols along the bottom edge via `/walker` or `/matrix` in `⌘K`.
- **Power-User Workflow**: Instant `⌘K` / `/` bilingual search & slash commands (`/lucky`, `/matrix`, `/poteto`, `/theme`, `/lang`, `/shortcuts`), geek keyboard navigation (`J`/`K`/`Enter`/`C`/`?` with WCAG 2.1.4 single-key toggle), zero-login local bookmarks, session variable memory, parameterized share links (`?prompt=&variant=&v.<name>=`), and lazy-loaded 2x Retina PNG specimen export.

## Quick Start

Requires [Bun](https://bun.sh) 1.5+.

```bash
bun install
bun run dev
```

Verify types (`bun check`), lint (`bun lint`), formatting (`bun fmt`), privacy, self-hosted assets, strict CSP SHA-256 hash, OG image, and sitemap (also enforced automatically on every local commit & push via `.githooks/`):

```bash
bun run check
```

Build and preview the self-contained static production bundle locally:

```bash
bun run build
bun run preview
```

`bun run build` is completely self-contained and reads only the committed public datasets in `src/data/prompts-index.json` and `src/data/prompts-details.json`.

## Syncing Content from a Local OKF v0.3 Vault

If you maintain a local Open Knowledge Format (OKF v0.3) prompt vault, compile curated public notes and self-hosted author avatars into the web repo before committing:

```bash
PROMPTS_VAULT_DIR=/path/to/vault bun run sync:content
```

## Deploy to Vercel

Preconfigured in `vercel.json`:

- **Framework**: None (pure Bun static build)
- **Install command**: `bun install --frozen-lockfile`
- **Build command**: `bun run build`
- **Output directory**: `dist`
- **Rewrites & headers**: SPA fallback to `/index.html` (preserving `/assets/*`, `/fonts/*`, `/avatars/*`, `/favicon.svg`, `/og-image.png`, `/sitemap.xml`, `/robots.txt`), immutable caching on static assets, strict `Content-Security-Policy`, and security headers.

## Stack

- Bun 1.5 (`Bun.build` + `Bun.serve` + `bun check` / `bun lint` / `bun fmt`) + React 19 + TypeScript 7
- Pure CSS Spring & `linear()` Motion (zero runtime motion library)
- [Vaul](https://vaul.emilkowal.ski)
- [Sonner](https://sonner.emilkowal.ski)
- [Lucide](https://lucide.dev)

## License

[MIT](./LICENSE)
