import type { PromptBlock, PromptIndexItem, PromptLanguage } from "../types/prompt";

export type UiLang = PromptLanguage;

export type SortOrder = "popular" | "bookmarks" | "likes" | "newest" | "oldest";

export const DEFAULT_SORT: SortOrder = "popular";

export const SORT_OPTIONS: readonly SortOrder[] = [
  "popular",
  "bookmarks",
  "likes",
  "newest",
  "oldest",
];

export const SEGMENTED_SORT_OPTIONS: readonly SortOrder[] = [
  "popular",
  "bookmarks",
  "likes",
  "newest",
];

export function isSortOrder(value: string | null): value is SortOrder {
  return (
    value === "popular" ||
    value === "bookmarks" ||
    value === "likes" ||
    value === "newest" ||
    value === "oldest"
  );
}

const SORT_LABELS_ZH: Readonly<Record<SortOrder, string>> = {
  popular: "综合热度",
  bookmarks: "收藏最多",
  likes: "点赞最多",
  newest: "最新优先",
  oldest: "最早优先",
};

const SORT_LABELS_EN: Readonly<Record<SortOrder, string>> = {
  popular: "Top overall",
  bookmarks: "Most bookmarked",
  likes: "Most liked",
  newest: "Newest first",
  oldest: "Oldest first",
};

const SEGMENTED_SORT_LABELS_ZH: Readonly<Record<SortOrder, string>> = {
  popular: "热门",
  bookmarks: "收藏",
  likes: "点赞",
  newest: "最新",
  oldest: "最早",
};

const SEGMENTED_SORT_LABELS_EN: Readonly<Record<SortOrder, string>> = {
  popular: "Top",
  bookmarks: "Saved",
  likes: "Likes",
  newest: "Newest",
  oldest: "Oldest",
};

export function formatSortLabel(sort: SortOrder, lang: UiLang = "zh"): string {
  return lang === "en" ? SORT_LABELS_EN[sort] : SORT_LABELS_ZH[sort];
}

export function formatSegmentedSortLabel(sort: SortOrder, lang: UiLang = "zh"): string {
  return lang === "en" ? SEGMENTED_SORT_LABELS_EN[sort] : SEGMENTED_SORT_LABELS_ZH[sort];
}

export function formatPublishDate(iso: string): string {
  const datePart = iso.slice(0, 10);
  return datePart.length === 10 ? datePart.replaceAll("-", ".") : "";
}

export function formatPublishDateTitle(iso: string, lang: UiLang = "zh"): string {
  const datePart = iso.slice(0, 10);
  if (datePart.length !== 10) return "";
  return lang === "en" ? `Published ${datePart}` : `原帖发布于 ${datePart}`;
}

export const GUIDES_FILTER = "guides";

export const TRIGGER_ORDER: readonly string[] = [
  "on-kickoff",
  "on-design-fork",
  "on-implement",
  "on-ui-build",
  "on-large-diff",
  "on-bug-caught",
  "on-slow-app",
  "on-media-craft",
  "on-new-resource",
  "on-periodic-audit",
];

const TRIGGER_LABELS_ZH: Readonly<Record<string, string>> = {
  all: "全部",
  "on-kickoff": "立项起手",
  "on-design-fork": "方案分叉",
  "on-implement": "编码实现",
  "on-ui-build": "UI 质感",
  "on-large-diff": "代码审查",
  "on-bug-caught": "抓错左移",
  "on-slow-app": "性能优化",
  "on-media-craft": "视频与 3D",
  "on-new-resource": "新资料吸收",
  "on-periodic-audit": "定期体检",
  [GUIDES_FILTER]: "参考指南",
};

const TRIGGER_LABELS_EN: Readonly<Record<string, string>> = {
  all: "All",
  "on-kickoff": "Kickoff",
  "on-design-fork": "Design Fork",
  "on-implement": "Implement",
  "on-ui-build": "UI Polish",
  "on-large-diff": "Code Review",
  "on-bug-caught": "Bug Caught",
  "on-slow-app": "Performance",
  "on-media-craft": "Media Craft",
  "on-new-resource": "New Resource",
  "on-periodic-audit": "Audit",
  [GUIDES_FILTER]: "Guides",
};

const DOMAIN_LABELS_ZH: Readonly<Record<string, string>> = {
  "agent-harness": "Agent 框架",
  architecture: "架构设计",
  coding: "编码实现",
  performance: "性能优化",
  product: "产品体验",
  review: "代码审查",
  security: "安全审计",
  "testing-ci": "测试与 CI",
  "ui-design": "UI 设计",
  "video-3d": "视频与 3D",
  workflow: "工作流",
  "writing-learning": "写作与学习",
};

const DOMAIN_LABELS_EN: Readonly<Record<string, string>> = {
  "agent-harness": "Agent Harness",
  architecture: "Architecture",
  coding: "Coding",
  performance: "Performance",
  product: "Product",
  review: "Code Review",
  security: "Security",
  "testing-ci": "Testing & CI",
  "ui-design": "UI Design",
  "video-3d": "Video & 3D",
  workflow: "Workflow",
  "writing-learning": "Writing & Learning",
};

const SECTION_LABELS_ZH: Readonly<Record<string, string>> = {
  patterns: "提示词",
  concepts: "专业词典",
  synthesis: "实战手册",
  entities: "作者主页",
};

const SECTION_LABELS_EN: Readonly<Record<string, string>> = {
  patterns: "Prompt",
  concepts: "Lexicon",
  synthesis: "Playbook",
  entities: "Author",
};

const KIND_LABELS_ZH: Readonly<Record<string, string>> = {
  prompt: "提示词模板",
  lexicon: "专业词典",
  "skill-candidate": "待转 Skill",
  "rule-candidate": "待编入 CI",
};

const KIND_LABELS_EN: Readonly<Record<string, string>> = {
  prompt: "Prompt Template",
  lexicon: "Lexicon",
  "skill-candidate": "Skill Candidate",
  "rule-candidate": "CI Guardrail",
};

const VARIABLE_LABELS_ZH: Readonly<Record<string, string>> = {
  agent_count: "Agent 数量",
  app: "目标应用",
  app_or_module: "应用或模块",
  article_url_or_text: "文章链接或正文",
  base_branch: "基线分支",
  brand_name: "品牌名称",
  color_1: "主色 1",
  color_2: "主色 2",
  color_3: "主色 3",
  core_features: "核心功能清单",
  export_file: "导出数据文件",
  feature: "目标功能",
  field: "目标领域",
  file_type: "文件类型",
  guide_url: "资料或发布说明链接",
  hard_stop_time: "硬截止时间",
  max_attempts: "最大尝试次数",
  migration_goal: "迁移目标与验收标准",
  miniprogram_name: "小程序名称",
  model_guide_url: "新模型指南链接",
  product_1: "衍生产品 1",
  product_2: "衍生产品 2",
  product_3: "衍生产品 3",
  product_name: "产品名称",
  project_name: "项目名称",
  questions: "判定问题清单",
  reference_frame: "参考帧画面",
  repo_path: "仓库路径",
  screen_or_component: "页面或组件",
  shipping_goal: "交付目标",
  story_one_liner: "12 秒界面故事",
  target_feature: "目标功能或模块",
  target_module_or_app: "目标模块或应用",
  target_scope: "目标代码范围",
  target_stack: "目标技术栈",
  technology_or_library: "技术或库名称",
  time_window: "统计时间窗口",
  tool_or_rex: "工具名称",
  ui_screenshot: "产品界面截图",
  video_file: "参考视频文件",
};

const UPPERCASE_TOKENS = new Set(["ui", "ux", "ci", "url", "api", "3d", "cli", "ide"]);

function humanizeSlug(slug: string): string {
  return slug
    .split("-")
    .filter((part) => part.length > 0)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function formatTriggerLabel(trigger: string, lang: UiLang = "zh"): string {
  const table = lang === "en" ? TRIGGER_LABELS_EN : TRIGGER_LABELS_ZH;
  return table[trigger] ?? humanizeSlug(trigger.replace(/^on-/, ""));
}

export function formatDomainLabel(domain: string, lang: UiLang = "zh"): string {
  const table = lang === "en" ? DOMAIN_LABELS_EN : DOMAIN_LABELS_ZH;
  return table[domain] ?? humanizeSlug(domain);
}

export function formatSectionLabel(section: string, lang: UiLang = "zh"): string {
  const table = lang === "en" ? SECTION_LABELS_EN : SECTION_LABELS_ZH;
  return table[section] ?? humanizeSlug(section);
}

export function formatKindLabel(kind: string, lang: UiLang = "zh"): string {
  const table = lang === "en" ? KIND_LABELS_EN : KIND_LABELS_ZH;
  return table[kind] ?? humanizeSlug(kind);
}

export function formatVariableLabel(name: string, lang: UiLang = "zh"): string {
  if (lang === "zh") {
    const mapped = VARIABLE_LABELS_ZH[name];
    if (mapped) return mapped;
  }
  const words = name
    .replace(/[_-]+/g, " ")
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return name;
  return words
    .map((word, index) => {
      const lower = word.toLowerCase();
      if (UPPERCASE_TOKENS.has(lower)) return lower.toUpperCase();
      if (index === 0) return lower.charAt(0).toUpperCase() + lower.slice(1);
      return lower;
    })
    .join(" ");
}

export function getOriginLanguage(item: PromptIndexItem): PromptLanguage {
  const first = item.promptBlocks[0];
  if (first) return first.language;
  return "en";
}

export function getItemTitle(item: PromptIndexItem, lang: PromptLanguage): string {
  return lang === "en" && item.titleEn.length > 0 ? item.titleEn : item.title;
}

export function getItemDescription(item: PromptIndexItem, lang: PromptLanguage): string {
  return lang === "en" && item.descriptionEn.length > 0 ? item.descriptionEn : item.description;
}

const GUIDE_PREVIEW_EN: Readonly<Record<string, string>> = {
  "lauren-tan-poteto":
    "Curates 8 high-leverage engineering prompts & pstack commands (slop, ketchup, hillclimb, arena, interrogate, blast-radius) focused on empirical proof, shift-left CI checks, and no-prose rules.",
  "ai-coding-prompt-playbook":
    "Maps 28 curated templates and lexicons by trigger moment — from goal restatement and contrarian prototyping to layered review, 8-point perf audits, and blind rule ablation.",
  "multi-agent-orchestration-patterns":
    "Reusable swarm primitives for autonomous coding and E2E verification: dogfooding loops, blind testers, twin agents, fault injection, counterexample hunting, and parallel bakeoffs.",
};

export function getGuidePreviewExcerpt(item: PromptIndexItem, lang: PromptLanguage): string {
  if (lang === "zh") {
    return item.guideExcerpt ?? item.description;
  }
  const curated = GUIDE_PREVIEW_EN[item.slug];
  if (curated) return curated;
  const sectionLabel = formatSectionLabel(item.section, "en");
  const domainSummary = item.domains
    .slice(0, 3)
    .map((domain) => formatDomainLabel(domain, "en"))
    .join(" · ");
  const relatedPart =
    item.relatedSlugs.length > 0
      ? `Links ${item.relatedSlugs.length} related prompts`
      : "Reference overview";
  return domainSummary.length > 0
    ? `${sectionLabel} — ${relatedPart} across ${domainSummary}.`
    : `${sectionLabel} — ${relatedPart}.`;
}

const VARIANT_TITLE_EN: Readonly<Record<string, string>> = {
  "Agent 配置体检": "Agent Setup Audit",
  "package.json 清理与前后对比": "package.json Cleanup & Diff",
  "TLA+ 形式化验证变体": "TLA+ Formal Variant",
  "UX 极简化审查": "UX Simplicity Audit",
  "ZPD 结构版": "ZPD Structured",
  万维钢极简版: "Minimalist Edition",
  交互式选单: "Interactive Menu",
  先证理解版: "Prove Understanding First",
  免打断自主推进: "Autonomous Uninterrupted",
  全局依赖去重与合并: "Global Dependency Dedup",
  "六大 UX 术语一句流": "6 UX Terms One-Liner",
  删除优先精简: "Delete-First Pruning",
  反共识原型: "Contrarian Prototypes",
  反向拷问验证: "Adversarial Verification",
  反谄媚专家变体: "Anti-Sycophancy Expert",
  发掘周度筛查: "Weekly Discovery Triage",
  夜间自主迁移: "Overnight Autonomous",
  定向学习高手: "Learn from Top Builders",
  实证直验: "Empirical Proof",
  批量筛查: "Batch Triage",
  挖掘工具功能: "Discover Tool Features",
  新指南适配: "Adapt New Guides",
  时间预算控深: "Time-Boxed Depth",
  极简确认变体: "Minimalist Check",
  极限野心变体: "10× Ambition Variant",
  架构与交互: "Architecture & UX",
  根因与复盘: "Root Cause & Postmortem",
  深度排查: "Deep Investigation",
  爬坡版: "Hillclimb Edition",
  直接与传递依赖自研扫描: "Direct & Transitive Scan",
  编码前六态状态清单: "Pre-Code 6-State Checklist",
  自主工作流体检: "Workflow Self-Audit",
  苹果级动效审查: "Apple-Grade Motion Audit",
  "轻量 Token 预算分拣": "Lean Token Triage",
  进展简报与自包含总结: "Self-Contained Summary",
  验证版: "Verification Edition",
};

export function formatVariantTitle(title: string | null, lang: UiLang): string {
  if (!title) {
    return lang === "en" ? "Standard" : "标准版";
  }
  if (lang === "en") {
    return VARIANT_TITLE_EN[title] ?? title;
  }
  return title;
}

export function hasBilingualBlocks(blocks: readonly PromptBlock[]): boolean {
  const hasEn = blocks.some((block) => block.language === "en");
  const hasZh = blocks.some((block) => block.language === "zh");
  return hasEn && hasZh;
}

export interface PromptPair {
  id: string;
  title: string | null;
  originalLanguage: PromptLanguage;
  en: PromptBlock | null;
  zh: PromptBlock | null;
}

const DEFAULT_PAIR_LABELS = new Set([
  "english 原文",
  "english 对照",
  "english",
  "中文原文",
  "中文对照",
  "中文",
]);

function normalizePairKey(label: string): string {
  const trimmed = label.trim();
  if (DEFAULT_PAIR_LABELS.has(trimmed.toLowerCase())) {
    return "__default__";
  }
  const stripped = trimmed.replace(/\s*\((EN|ZH)\)$/i, "").trim();
  return stripped.length > 0 ? stripped : trimmed;
}

export function buildBilingualPairs(blocks: readonly PromptBlock[]): PromptPair[] {
  const orderedKeys: string[] = [];
  const pairMap = new Map<string, PromptPair>();

  blocks.forEach((block) => {
    const key = normalizePairKey(block.label);
    const existing = pairMap.get(key);
    if (!existing) {
      orderedKeys.push(key);
      pairMap.set(key, {
        id: block.id,
        title: key === "__default__" ? null : key,
        originalLanguage: block.language,
        en: block.language === "en" ? block : null,
        zh: block.language === "zh" ? block : null,
      });
      return;
    }
    if (block.language === "en" && !existing.en) {
      existing.en = block;
    } else if (block.language === "zh" && !existing.zh) {
      existing.zh = block;
    } else {
      const uniqueKey = `${key}::${block.id}`;
      orderedKeys.push(uniqueKey);
      pairMap.set(uniqueKey, {
        id: block.id,
        title: block.label,
        originalLanguage: block.language,
        en: block.language === "en" ? block : null,
        zh: block.language === "zh" ? block : null,
      });
    }
  });

  return orderedKeys
    .map((key) => pairMap.get(key))
    .filter((pair): pair is PromptPair => pair !== undefined);
}

export function getProseExcerpt(markdown: string): string {
  const lines = markdown.split("\n");
  const collected: string[] = [];
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (trimmed.startsWith("## ")) {
      if (collected.length > 0) break;
      continue;
    }
    if (!trimmed) {
      if (collected.length > 0) break;
      continue;
    }
    if (trimmed.startsWith("|") || trimmed.startsWith("```")) {
      if (collected.length > 0) break;
      continue;
    }
    collected.push(trimmed);
  }
  return collected
    .join(" ")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\*([^*]+)\*/g, "$1");
}

export type TemplateSegmentKind = "text" | "variable" | "tag" | "heading" | "command";

export interface TemplateSegment {
  id: string;
  kind: TemplateSegmentKind;
  value: string;
  variableName?: string;
  filled?: boolean;
}

const VARIABLE_PATTERN = /\{\{\s*([a-zA-Z0-9_-]+)\s*\}\}/g;
const SYNTAX_PATTERN =
  /(^---(?=\r?$)|^#{1,3}[ \t]+[^\n]+)|(<\/?[a-zA-Z][a-zA-Z0-9_-]*>)|((?:^|(?<=[\s([「『【“"'`]))\/[a-z][a-z0-9-]{1,32}\b)/gm;

function pushSyntaxSegments(
  segments: TemplateSegment[],
  chunk: string,
  baseOffset: number,
  startsLine: boolean,
): void {
  let cursor = 0;
  for (const match of chunk.matchAll(SYNTAX_PATTERN)) {
    const relIndex = match.index ?? 0;
    const headingToken = match[1];
    const tagToken = match[2];
    const commandToken = match[3];
    if (headingToken !== undefined && relIndex === 0 && !startsLine) {
      continue;
    }
    if (relIndex > cursor) {
      segments.push({
        id: `t-${baseOffset + cursor}`,
        kind: "text",
        value: chunk.slice(cursor, relIndex),
      });
    }
    if (headingToken !== undefined) {
      segments.push({
        id: `h-${baseOffset + relIndex}`,
        kind: "heading",
        value: headingToken,
      });
    } else if (tagToken !== undefined) {
      segments.push({
        id: `g-${baseOffset + relIndex}`,
        kind: "tag",
        value: tagToken,
      });
    } else if (commandToken !== undefined) {
      segments.push({
        id: `c-${baseOffset + relIndex}`,
        kind: "command",
        value: commandToken,
      });
    }
    cursor = relIndex + match[0].length;
  }
  if (cursor < chunk.length) {
    segments.push({
      id: `t-${baseOffset + cursor}`,
      kind: "text",
      value: chunk.slice(cursor),
    });
  }
}

export function splitTemplateSegments(
  template: string,
  values: Readonly<Record<string, string>>,
): TemplateSegment[] {
  const segments: TemplateSegment[] = [];
  let lastIndex = 0;
  for (const match of template.matchAll(VARIABLE_PATTERN)) {
    const index = match.index ?? 0;
    const rawToken = match[0];
    const variableName = match[1];
    if (index > lastIndex) {
      const startsLine = lastIndex === 0 || template.charAt(lastIndex - 1) === "\n";
      pushSyntaxSegments(segments, template.slice(lastIndex, index), lastIndex, startsLine);
    }
    if (variableName) {
      const entered = (values[variableName] ?? "").trim();
      segments.push({
        id: `v-${index}`,
        kind: "variable",
        variableName,
        value: entered.length > 0 ? entered : rawToken,
        filled: entered.length > 0,
      });
    } else {
      segments.push({ id: `r-${index}`, kind: "text", value: rawToken });
    }
    lastIndex = index + rawToken.length;
  }
  if (lastIndex < template.length) {
    const startsLine = lastIndex === 0 || template.charAt(lastIndex - 1) === "\n";
    pushSyntaxSegments(segments, template.slice(lastIndex), lastIndex, startsLine);
  }
  return segments;
}

export function substituteTemplate(
  template: string,
  values: Readonly<Record<string, string>>,
): string {
  return splitTemplateSegments(template, values)
    .map((segment) => segment.value)
    .join("");
}

const SKIPPED_PATTERN_HEADINGS = new Set([
  "trigger scene",
  "触发场景",
  "variables",
  "变量",
  "变量说明",
  "变量填参",
  "prompt template",
  "prompt templates",
  "提示词模板",
  "提示词",
  "related notes",
  "相关笔记",
  "相关推荐",
  "延伸阅读",
  "sources",
  "source",
  "来源",
  "原始出处",
]);

export function extractExtraPatternMarkdown(markdown: string): string {
  const lines = markdown.split("\n");
  const sections: { heading: string; lines: string[] }[] = [];
  let current: { heading: string; lines: string[] } | null = null;
  let inFence = false;

  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith("```")) {
      inFence = !inFence;
      if (current) current.lines.push(line);
      continue;
    }
    if (!inFence && line.startsWith("## ")) {
      const heading = line.slice(3).trim();
      current = { heading, lines: [line] };
      sections.push(current);
      continue;
    }
    if (current) {
      current.lines.push(line);
    }
  }

  return sections
    .filter((section) => !SKIPPED_PATTERN_HEADINGS.has(section.heading.toLowerCase()))
    .map((section) => section.lines.join("\n").trim())
    .filter((text) => text.length > 0)
    .join("\n\n");
}

export function getPrimaryItemMeta(item: PromptIndexItem, lang: UiLang = "zh"): string {
  const firstTrigger = item.triggers[0];
  if (firstTrigger) return formatTriggerLabel(firstTrigger, lang);
  return formatSectionLabel(item.section, lang);
}

export type HeatTier = "normal" | "high" | "hot";

export interface PopularityStats {
  likes: number;
  bookmarks: number;
  isHot: boolean;
  tier: HeatTier;
}

const INTEGER_FORMATTER = new Intl.NumberFormat("en-US");

export function formatCompactCount(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(value);
}

export function getHeatTier(likes: number, bookmarks: number): HeatTier {
  if (bookmarks >= 5_000 || likes >= 5_000) return "hot";
  if (bookmarks >= 1_000 || likes >= 1_000) return "high";
  return "normal";
}

export function getPrimaryPopularity(item: PromptIndexItem): PopularityStats | null {
  if (item.sources.length === 0) return null;
  const likes = item.sources.reduce((best, source) => Math.max(best, source.likeCount), 0);
  const bookmarks = item.sources.reduce((best, source) => Math.max(best, source.bookmarkCount), 0);
  if (likes <= 0 && bookmarks <= 0) return null;
  const tier = getHeatTier(likes, bookmarks);
  return {
    likes,
    bookmarks,
    isHot: tier === "hot",
    tier,
  };
}

export function formatPopularityTitle(
  likes: number,
  bookmarks: number,
  lang: UiLang = "zh",
): string {
  const parts: string[] = [];
  if (likes > 0) {
    const formatted = INTEGER_FORMATTER.format(likes);
    parts.push(lang === "en" ? `${formatted} likes` : `${formatted} 赞`);
  }
  if (bookmarks > 0) {
    const formatted = INTEGER_FORMATTER.format(bookmarks);
    parts.push(lang === "en" ? `${formatted} bookmarks` : `${formatted} 收藏`);
  }
  if (parts.length === 0) return "";
  const joined = parts.join(" · ");
  return lang === "en" ? `On X: ${joined}` : `X 原帖：${joined}`;
}
