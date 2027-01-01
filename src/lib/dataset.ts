import rawPrompts from "../data/prompts.json";
import { type PromptItem, parsePromptDataset } from "../types/prompt";
import {
  formatDomainLabel,
  formatKindLabel,
  formatTriggerLabel,
  GUIDES_FILTER,
  type SortOrder,
  TRIGGER_ORDER,
  type UiLang,
} from "./labels";

export const dataset = parsePromptDataset(rawPrompts);

export const promptBySlug = new Map<string, PromptItem>(
  dataset.items.map((item) => [item.slug, item]),
);

export const orderedTriggers: string[] = [
  ...TRIGGER_ORDER.filter((trigger) => dataset.triggers.includes(trigger)),
  ...dataset.triggers.filter((trigger) => !TRIGGER_ORDER.includes(trigger)),
];

export const orderedDomains: string[] = [...dataset.domains].sort((a, b) =>
  formatDomainLabel(a, "zh").localeCompare(formatDomainLabel(b, "zh"), "zh-CN"),
);

export function getOrderedDomains(lang: UiLang): string[] {
  return [...dataset.domains].sort((a, b) =>
    formatDomainLabel(a, lang).localeCompare(
      formatDomainLabel(b, lang),
      lang === "zh" ? "zh-CN" : "en",
    ),
  );
}

const QUICK_START_SLUGS: readonly string[] = [
  "goal-restate-before-coding",
  "high-conviction-decision-audit",
  "ui-anti-slop-correction-rules",
  "top-down-layered-code-review",
  "eight-point-app-performance-audit",
  "ai-coding-prompt-playbook",
];

export const quickStartItems: PromptItem[] = QUICK_START_SLUGS.map((slug) =>
  promptBySlug.get(slug),
).filter((item): item is PromptItem => item !== undefined);

function publishedTimeValue(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function maxBookmarks(item: PromptItem): number {
  return item.sources.reduce((best, source) => Math.max(best, source.bookmarkCount), 0);
}

function maxLikes(item: PromptItem): number {
  return item.sources.reduce((best, source) => Math.max(best, source.likeCount), 0);
}

function popularityScore(item: PromptItem): number {
  return item.sources.reduce(
    (best, source) => Math.max(best, source.bookmarkCount + source.likeCount * 0.5),
    0,
  );
}

function compareByTitle(a: PromptItem, b: PromptItem, lang: UiLang): number {
  const leftTitle = lang === "en" && a.titleEn.length > 0 ? a.titleEn : a.title;
  const rightTitle = lang === "en" && b.titleEn.length > 0 ? b.titleEn : b.title;
  return leftTitle.localeCompare(rightTitle, lang === "zh" ? "zh-CN" : "en");
}

export function sortPrompts(
  items: readonly PromptItem[],
  sort: SortOrder,
  lang: UiLang = "zh",
): PromptItem[] {
  return [...items].sort((a, b) => {
    if (sort === "bookmarks") {
      const bmDiff = maxBookmarks(b) - maxBookmarks(a);
      if (bmDiff !== 0) return bmDiff;
      const likeDiff = maxLikes(b) - maxLikes(a);
      if (likeDiff !== 0) return likeDiff;
      const timeDiff = publishedTimeValue(b.publishedAt) - publishedTimeValue(a.publishedAt);
      if (timeDiff !== 0) return timeDiff;
      return compareByTitle(a, b, lang);
    }
    if (sort === "likes") {
      const likeDiff = maxLikes(b) - maxLikes(a);
      if (likeDiff !== 0) return likeDiff;
      const bmDiff = maxBookmarks(b) - maxBookmarks(a);
      if (bmDiff !== 0) return bmDiff;
      const timeDiff = publishedTimeValue(b.publishedAt) - publishedTimeValue(a.publishedAt);
      if (timeDiff !== 0) return timeDiff;
      return compareByTitle(a, b, lang);
    }
    if (sort === "popular") {
      const popDiff = popularityScore(b) - popularityScore(a);
      if (popDiff !== 0) return popDiff;
      const timeDiff = publishedTimeValue(b.publishedAt) - publishedTimeValue(a.publishedAt);
      if (timeDiff !== 0) return timeDiff;
      return compareByTitle(a, b, lang);
    }
    const timeDiff =
      sort === "oldest"
        ? publishedTimeValue(a.publishedAt) - publishedTimeValue(b.publishedAt)
        : publishedTimeValue(b.publishedAt) - publishedTimeValue(a.publishedAt);
    if (timeDiff !== 0) return timeDiff;
    return compareByTitle(a, b, lang);
  });
}

export function filterPrompts(
  items: readonly PromptItem[],
  trigger: string,
  domain: string,
): PromptItem[] {
  return items.filter((item) => {
    const matchesTrigger =
      trigger === "all"
        ? true
        : trigger === GUIDES_FILTER
          ? item.promptBlocks.length === 0
          : item.triggers.includes(trigger);
    const matchesDomain = domain === "all" ? true : item.domains.includes(domain);
    return matchesTrigger && matchesDomain;
  });
}

interface SearchDoc {
  titleLower: string;
  aliasLower: string;
  metaLower: string;
  descLower: string;
  blocksLower: string;
  bodyLower: string;
}

function buildSearchDoc(item: PromptItem): SearchDoc {
  return {
    titleLower: `${item.title} ${item.titleEn}`.toLowerCase(),
    aliasLower: item.aliases.join(" ").toLowerCase(),
    metaLower: [
      ...item.triggers,
      ...item.triggers.map((trigger) => formatTriggerLabel(trigger, "zh")),
      ...item.triggers.map((trigger) => formatTriggerLabel(trigger, "en")),
      ...item.domains,
      ...item.domains.map((domain) => formatDomainLabel(domain, "zh")),
      ...item.domains.map((domain) => formatDomainLabel(domain, "en")),
      ...item.kinds,
      ...item.kinds.map((kind) => formatKindLabel(kind, "zh")),
      ...item.kinds.map((kind) => formatKindLabel(kind, "en")),
      ...item.sources.flatMap((source) => [source.authorHandle, source.authorName]),
    ]
      .join(" ")
      .toLowerCase(),
    descLower: `${item.description} ${item.descriptionEn}`.toLowerCase(),
    blocksLower: item.promptBlocks
      .flatMap((block) => [block.label, block.content])
      .join(" ")
      .toLowerCase(),
    bodyLower: item.bodyMarkdown.toLowerCase(),
  };
}

const searchIndex = new Map<string, SearchDoc>(
  dataset.items.map((item) => [item.slug, buildSearchDoc(item)]),
);

function scorePromptMatch(item: PromptItem, tokens: readonly string[]): number {
  const doc = searchIndex.get(item.slug) ?? buildSearchDoc(item);
  let score = 0;
  for (const token of tokens) {
    if (doc.titleLower.includes(token)) {
      score += 10;
    } else if (doc.aliasLower.includes(token)) {
      score += 8;
    } else if (doc.metaLower.includes(token)) {
      score += 6;
    } else if (doc.descLower.includes(token)) {
      score += 4;
    } else if (doc.blocksLower.includes(token)) {
      score += 2;
    } else if (doc.bodyLower.includes(token)) {
      score += 1;
    } else {
      return 0;
    }
  }
  return score;
}

export function searchPrompts(
  items: readonly PromptItem[],
  query: string,
  lang: UiLang = "zh",
): PromptItem[] {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter((token) => token.length > 0);
  if (tokens.length === 0) return quickStartItems;
  return items
    .map((item) => ({ item, score: scorePromptMatch(item, tokens) }))
    .filter((entry) => entry.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const leftTitle = lang === "en" ? a.item.titleEn : a.item.title;
      const rightTitle = lang === "en" ? b.item.titleEn : b.item.title;
      return leftTitle.localeCompare(rightTitle, lang === "zh" ? "zh-CN" : "en");
    })
    .map((entry) => entry.item);
}
