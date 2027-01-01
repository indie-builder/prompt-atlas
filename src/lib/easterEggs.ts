import type { UiLang } from "./labels";

export type SlashCommandId =
  "lucky" | "matrix" | "walker" | "sound" | "poteto" | "theme" | "lang" | "shortcuts";

export type SecretEggId =
  "theme-wave" | "walker-boop" | "lucky-draw" | "heart-spark" | "matrix-rain" | "sound-synth";

export const EGG_PROGRESS_STORAGE_KEY = "prompt-atlas-egg-progress";

export interface SecretEggDef {
  id: SecretEggId;
  titleEn: string;
  titleZh: string;
  hintEn: string;
  hintZh: string;
}

export const SECRETS_CATALOG: readonly SecretEggDef[] = [
  {
    id: "theme-wave",
    titleEn: "Theme Ripple",
    titleZh: "光影涟漪",
    hintEn: "Switch between day and night.",
    hintZh: "试着切换一次浅色与深色主题。",
  },
  {
    id: "walker-boop",
    titleEn: "Pixel Walker Boop",
    titleZh: "像素小人互动",
    hintEn: "Meet the pixel mascot at the bottom edge (or run /walker).",
    hintZh: "滑到页面底部戳戳像素小人（或在 ⌘K 输入 /walker）。",
  },
  {
    id: "lucky-draw",
    titleEn: "Lucky Blind-Box",
    titleZh: "盲盒灵感抽签",
    hintEn: "Roll the dice, double-click the headline, or run /lucky.",
    hintZh: "点击骰子、双击主标题，或输入 /lucky。",
  },
  {
    id: "heart-spark",
    titleEn: "Heart Resonance",
    titleZh: "心动微火花",
    hintEn: "Tap a ♡ on a prompt card to resonate.",
    hintZh: "轻点任意提示词卡片上的 ♡ 留下共鸣。",
  },
  {
    id: "matrix-rain",
    titleEn: "Blue Rain Overdrive",
    titleZh: "数字雨超频",
    hintEn: "Tap >_ five times fast, or type /matrix in ⌘K.",
    hintZh: "连点左上角 >_ 五次，或在 ⌘K 输入 /matrix。",
  },
  {
    id: "sound-synth",
    titleEn: "Mechanical Micro-Synth",
    titleZh: "机械微音效",
    hintEn: "Enable tactile Web Audio feedback via /sound or below.",
    hintZh: "通过 /sound 或下方开关开启纯合成微音效。",
  },
];

const VALID_SECRET_IDS = new Set<string>(SECRETS_CATALOG.map((entry) => entry.id));

function isSecretEggId(value: unknown): value is SecretEggId {
  return typeof value === "string" && VALID_SECRET_IDS.has(value);
}

export function loadDiscoveredEggs(): Set<SecretEggId> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(EGG_PROGRESS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const next = new Set<SecretEggId>();
    parsed.forEach((entry) => {
      if (isSecretEggId(entry)) {
        next.add(entry);
      }
    });
    return next;
  } catch {
    return new Set();
  }
}

export function recordEggDiscovery(id: SecretEggId): {
  newlyDiscovered: boolean;
  discovered: Set<SecretEggId>;
} {
  const current = loadDiscoveredEggs();
  if (current.has(id)) {
    return { newlyDiscovered: false, discovered: current };
  }
  const next = new Set<SecretEggId>(current);
  next.add(id);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(EGG_PROGRESS_STORAGE_KEY, JSON.stringify([...next]));
    } catch {
      return { newlyDiscovered: true, discovered: next };
    }
  }
  return { newlyDiscovered: true, discovered: next };
}

export interface WalkerQuip {
  en: string;
  zh: string;
}

export const WALKER_QUIPS: readonly WalkerQuip[] = [
  { en: "Less prose, more proof.", zh: "少写空话，多拿实证。" },
  { en: "Would you bet your life on this call?", zh: "这个方案你敢拿命担保吗？" },
  { en: "Try ⌘K → /matrix", zh: "试试 ⌘K → /matrix" },
  { en: "120 prompts & growing…", zh: "120 条精选持续进化中…" },
  { en: "Press ? for shortcuts", zh: "按 ? 查看全部快捷键" },
  { en: "Shift errors left into types.", zh: "把错误检查左移到类型与 CI。" },
  { en: "Tap me 3× for a surprise.", zh: "快速连点我 3 次有惊喜。" },
  { en: "Try /sound for micro-clicks.", zh: "输入 /sound 开启机械微音效。" },
];

export interface SlashCommandDef {
  id: SlashCommandId;
  command: string;
  aliases: readonly string[];
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
}

export const SLASH_COMMANDS: readonly SlashCommandDef[] = [
  {
    id: "lucky",
    command: "/lucky",
    aliases: ["/random"],
    labelZh: "今日灵感抽签",
    labelEn: "Lucky draw",
    descZh: "随机抽取一条精选提示词并直接打开",
    descEn: "Pick a random curated prompt and open it",
  },
  {
    id: "matrix",
    command: "/matrix",
    aliases: [],
    labelZh: "蓝色数字雨超频",
    labelEn: "Blue Rain Overdrive",
    descZh: "切换全屏沉浸数字雨与磨砂玻璃卡片模式",
    descEn: "Toggle full-screen digital rain and frosted card mode",
  },
  {
    id: "walker",
    command: "/walker",
    aliases: ["/pixel", "/pet"],
    labelZh: "方块像素小人",
    labelEn: "Pixel Walker",
    descZh: "召唤或收起底部巡逻的方块像素小人",
    descEn: "Summon or dismiss the patrolling pixel walker",
  },
  {
    id: "sound",
    command: "/sound",
    aliases: ["/audio", "/sfx"],
    labelZh: "机械微音效",
    labelEn: "Tactile micro-sound",
    descZh: "切换零资源 Web Audio 合成触感音效",
    descEn: "Toggle synthesized Web Audio micro-feedback",
  },
  {
    id: "poteto",
    command: "/poteto",
    aliases: [],
    labelZh: "高确信度拷问",
    labelEn: "High-Conviction Audit",
    descZh: "直达 @poteto 高确信度方案拷问提示词",
    descEn: "Jump directly to the @poteto high-conviction decision audit",
  },
  {
    id: "theme",
    command: "/theme",
    aliases: [],
    labelZh: "切换明暗主题",
    labelEn: "Toggle theme",
    descZh: "在浅色与深色界面之间切换",
    descEn: "Switch between light and dark theme",
  },
  {
    id: "lang",
    command: "/lang",
    aliases: [],
    labelZh: "切换界面语言",
    labelEn: "Toggle language",
    descZh: "在中文与 English 界面之间切换",
    descEn: "Switch between Chinese and English UI",
  },
  {
    id: "shortcuts",
    command: "/shortcuts",
    aliases: ["/keys", "/help"],
    labelZh: "键盘快捷键",
    labelEn: "Keyboard shortcuts",
    descZh: "查看全部快捷键并管理单键快捷键开关",
    descEn: "View keyboard shortcuts and toggle single-key mode",
  },
];

export function filterSlashCommands(rawQuery: string): SlashCommandDef[] {
  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed.startsWith("/")) return [];
  const term = trimmed.slice(1).trim();
  if (term.length === 0) return [...SLASH_COMMANDS];
  return SLASH_COMMANDS.filter((entry) => {
    const commandBody = entry.command.slice(1).toLowerCase();
    const aliasMatch = entry.aliases.some((alias) => alias.slice(1).toLowerCase().includes(term));
    return (
      commandBody.includes(term) ||
      aliasMatch ||
      entry.labelZh.toLowerCase().includes(term) ||
      entry.labelEn.toLowerCase().includes(term) ||
      entry.descZh.toLowerCase().includes(term) ||
      entry.descEn.toLowerCase().includes(term)
    );
  });
}

export function pickLuckySlug(
  slugs: readonly string[],
  previousSlug: string | null,
): string | null {
  if (slugs.length === 0) return null;
  const pool =
    slugs.length > 1 && previousSlug !== null
      ? slugs.filter((slug) => slug !== previousSlug)
      : slugs;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] ?? slugs[0] ?? null;
}

let consoleBannerPrinted = false;

export function printConsoleEasterEgg(totalCount: number): void {
  if (consoleBannerPrinted || typeof window === "undefined") return;
  consoleBannerPrinted = true;
  console.log(
    "%c >_ Prompt Atlas %c\n" +
      `Curated bilingual prompt library (${totalCount} prompts & guides)\n` +
      "Repo: https://github.com/indie-builder/prompt-atlas\n" +
      "Hint: type / in ⌘K (try /lucky, /matrix, /walker, or /sound), or tap >_ 5x",
    "background:#1e2024;color:#60a5fa;font-weight:700;padding:3px 8px;border-radius:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;",
    "color:#5a606c;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;line-height:1.7;",
  );
}

const copiedSlugs = new Set<string>();

export function formatCopyToastMessage(slug: string, baseMessage: string, uiLang: UiLang): string {
  if (copiedSlugs.has(slug)) return baseMessage;
  copiedSlugs.add(slug);
  const count = copiedSlugs.size;
  if (count === 3) {
    return uiLang === "en"
      ? "Copied · 3 prompts armed — happy building"
      : "已复制 · 今日已武装 3 条提示词，祝编码顺利";
  }
  if (count === 5) {
    return uiLang === "en"
      ? "Copied · 5-prompt streak — flow state unlocked"
      : "已复制 · 5 连武装，Prompt 熟练度 +1";
  }
  if (count === 10) {
    return uiLang === "en"
      ? "Copied · Prompt Architect unlocked (10 prompts)"
      : "已复制 · Prompt Architect 成就解锁（10 条）";
  }
  return baseMessage;
}
