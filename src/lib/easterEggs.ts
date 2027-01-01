import type { UiLang } from "./labels";

export type SlashCommandId =
  "lucky" | "matrix" | "walker" | "poteto" | "theme" | "lang" | "shortcuts";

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
      "Hint: type / in ⌘K (try /lucky, /matrix, or /walker), or tap >_ 5x",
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
