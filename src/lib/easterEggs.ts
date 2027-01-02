import type { UiLang } from "./labels";

export type SlashCommandId =
  "lucky" | "matrix" | "walker" | "sound" | "poteto" | "theme" | "lang" | "shortcuts";

export type SecretEggId =
  "theme-wave" | "walker-boop" | "lucky-draw" | "heart-spark" | "matrix-rain" | "sound-synth";

export const EGG_PROGRESS_STORAGE_KEY = "prompt-atlas-egg-progress";

interface SecretEggDef {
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
    titleZh: "主题涟漪",
    hintEn: "Switch between light and dark theme.",
    hintZh: "切换一次浅色与深色主题。",
  },
  {
    id: "walker-boop",
    titleEn: "Pixel Pet",
    titleZh: "像素小宠",
    hintEn: "Click the >_ icon in the top-left to summon the pixel pet.",
    hintZh: "点击左上角 >_ 图标召唤像素小宠。",
  },
  {
    id: "lucky-draw",
    titleEn: "Lucky Draw",
    titleZh: "随机抽签",
    hintEn: "Roll the dice, double-click the headline, or run /lucky.",
    hintZh: "点击骰子、双击标题，或输入 /lucky。",
  },
  {
    id: "heart-spark",
    titleEn: "First Like",
    titleZh: "点赞火花",
    hintEn: "Like a prompt card.",
    hintZh: "点赞任意提示词卡片。",
  },
  {
    id: "matrix-rain",
    titleEn: "Digital Rain",
    titleZh: "数字雨模式",
    hintEn: "Tap Prompt Atlas 5× fast, or type /matrix in ⌘K.",
    hintZh: "连点左上角标题五次，或在 ⌘K 输入 /matrix。",
  },
  {
    id: "sound-synth",
    titleEn: "Sound Effects",
    titleZh: "点击音效",
    hintEn: "Turn on click sounds via /sound or below.",
    hintZh: "通过 /sound 或下方开关开启点击音效。",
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

interface WalkerQuip {
  en: string;
  zh: string;
}

export const WALKER_QUIPS: readonly WalkerQuip[] = [
  { en: "Less prose, more proof.", zh: "少写空话，多拿实证。" },
  { en: "Would you bet your life on this call?", zh: "这个方案你敢拿命担保吗？" },
  { en: "Try /matrix in ⌘K", zh: "在 ⌘K 中试试 /matrix" },
  { en: "Try /lucky in ⌘K", zh: "在 ⌘K 中试试 /lucky" },
  { en: "Press ? for shortcuts", zh: "按 ? 查看全部快捷键" },
  { en: "Shift errors left into types.", zh: "把错误检查左移到类型与 CI。" },
  { en: "Tap me 3× for a surprise.", zh: "快速连点我 3 次有惊喜。" },
  { en: "Try /sound for click sounds.", zh: "输入 /sound 开启点击音效。" },
];

interface SlashCommandDef {
  id: SlashCommandId;
  command: string;
  aliases: readonly string[];
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
}

const SLASH_COMMANDS: readonly SlashCommandDef[] = [
  {
    id: "lucky",
    command: "/lucky",
    aliases: ["/random"],
    labelZh: "随机抽签",
    labelEn: "Lucky draw",
    descZh: "随机打开一条提示词",
    descEn: "Open a random prompt",
  },
  {
    id: "matrix",
    command: "/matrix",
    aliases: [],
    labelZh: "数字雨模式",
    labelEn: "Digital rain",
    descZh: "切换全屏数字雨背景",
    descEn: "Toggle full-screen digital rain background",
  },
  {
    id: "walker",
    command: "/walker",
    aliases: ["/pixel", "/pet"],
    labelZh: "像素小宠",
    labelEn: "Pixel Pet",
    descZh: "召唤或收起像素小宠",
    descEn: "Summon or dismiss the pixel pet",
  },
  {
    id: "sound",
    command: "/sound",
    aliases: ["/audio", "/sfx"],
    labelZh: "点击音效",
    labelEn: "Sound effects",
    descZh: "切换操作点击音效",
    descEn: "Toggle click feedback sounds",
  },
  {
    id: "poteto",
    command: "/poteto",
    aliases: [],
    labelZh: "高确信度审查",
    labelEn: "High-conviction audit",
    descZh: "打开 @poteto 方案审查提示词",
    descEn: "Open the @poteto decision audit prompt",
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
      `Bilingual prompt library (${totalCount} prompts & guides)\n` +
      "Repo: https://github.com/indie-builder/prompt-atlas\n" +
      "Hint: click >_ to summon your pixel pet, tap Prompt Atlas 5x, or type / in ⌘K (/lucky, /matrix, /walker, /sound)",
    "background:#1e2024;color:#60a5fa;font-weight:700;padding:3px 8px;border-radius:4px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;",
    "color:#5a606c;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;line-height:1.7;",
  );
}

const copiedSlugs = new Set<string>();

export function getCopyComboEasterEgg(slug: string, uiLang: UiLang): string | null {
  if (copiedSlugs.has(slug)) return null;
  copiedSlugs.add(slug);
  const count = copiedSlugs.size;
  if (count === 3) {
    return uiLang === "en" ? "Copied 3 prompts" : "已复制 3 条提示词";
  }
  if (count === 5) {
    return uiLang === "en" ? "Copied 5 prompts" : "已复制 5 条提示词";
  }
  if (count === 10) {
    return uiLang === "en" ? "Copied 10 prompts" : "已复制 10 条提示词";
  }
  return null;
}
