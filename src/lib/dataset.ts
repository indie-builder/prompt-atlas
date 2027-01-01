import rawPromptsIndex from "../data/prompts-index.json";
import {
  isPromptLanguage,
  isPromptSection,
  type PromptBlock,
  type PromptDetailEntry,
  type PromptDetailsMap,
  type PromptIndexDataset,
  type PromptIndexItem,
  type PromptItem,
} from "../types/prompt";
import {
  formatDomainLabel,
  formatKindLabel,
  formatTriggerLabel,
  GUIDES_FILTER,
  type SortOrder,
  TRIGGER_ORDER,
  type UiLang,
} from "./labels";

function normalizeBlock(block: {
  id: string;
  label: string;
  language: string;
  codeLanguage: string;
  content: string;
  variables: string[];
}): PromptBlock {
  return {
    ...block,
    language: isPromptLanguage(block.language) ? block.language : "en",
  };
}

export const dataset: PromptIndexDataset = {
  generatedAt: rawPromptsIndex.generatedAt,
  counts: rawPromptsIndex.counts,
  triggers: rawPromptsIndex.triggers,
  domains: rawPromptsIndex.domains,
  kinds: rawPromptsIndex.kinds,
  items: rawPromptsIndex.items.map((item) => ({
    ...item,
    section: isPromptSection(item.section) ? item.section : "patterns",
    promptBlocks: item.promptBlocks.map(normalizeBlock),
  })),
};

export const promptBySlug = new Map<string, PromptIndexItem>(
  dataset.items.map((item) => [item.slug, item]),
);

let detailsPromise: Promise<PromptDetailsMap> | null = null;
let cachedDetails: PromptDetailsMap | null = null;

export function getCachedPromptDetails(): PromptDetailsMap | null {
  return cachedDetails;
}

export function loadPromptDetails(): Promise<PromptDetailsMap> {
  if (!detailsPromise) {
    detailsPromise = import("../data/prompts-details.json").then((mod) => {
      const normalized: PromptDetailsMap = {};
      for (const [slug, entry] of Object.entries(mod.default)) {
        normalized[slug] = {
          bodyMarkdown: entry.bodyMarkdown,
          promptBlocks: entry.promptBlocks.map(normalizeBlock),
        };
      }
      cachedDetails = normalized;
      return normalized;
    });
  }
  return detailsPromise;
}

export function mergePromptDetail(
  indexItem: PromptIndexItem,
  detail: PromptDetailEntry | null,
): PromptItem {
  if (!detail) {
    return {
      ...indexItem,
      bodyMarkdown: indexItem.guideExcerpt ?? "",
    };
  }
  return {
    ...indexItem,
    bodyMarkdown: detail.bodyMarkdown,
    promptBlocks: detail.promptBlocks,
  };
}

export interface AuthorProfile {
  handle: string;
  name: string;
  avatar: string | null;
  xProfileUrl: string;
  promptSlugs: string[];
  promptCount: number;
  totalLikes: number;
  totalBookmarks: number;
  latestPublishedAt: string;
}

interface AuthorAccumulator {
  handle: string;
  name: string;
  avatar: string | null;
  slugSet: Set<string>;
  sourceIdSet: Set<string>;
  totalLikes: number;
  totalBookmarks: number;
  latestPublishedAt: string;
  latestTime: number;
}

function buildAuthorDirectory(items: readonly PromptIndexItem[]): {
  ordered: AuthorProfile[];
  byHandle: Map<string, AuthorProfile>;
  byLowerHandle: Map<string, AuthorProfile>;
} {
  const accMap = new Map<string, AuthorAccumulator>();

  items.forEach((item) => {
    const itemTime = publishedTimeValue(item.publishedAt);
    item.sources.forEach((source) => {
      const key = source.authorHandle.toLowerCase();
      const sourceTime = publishedTimeValue(source.publishedAt) || itemTime;
      const sourceIso = source.publishedAt || item.publishedAt;
      let acc = accMap.get(key);
      if (!acc) {
        acc = {
          handle: source.authorHandle,
          name: source.authorName || source.authorHandle,
          avatar: source.authorAvatar,
          slugSet: new Set<string>(),
          sourceIdSet: new Set<string>(),
          totalLikes: 0,
          totalBookmarks: 0,
          latestPublishedAt: sourceIso,
          latestTime: sourceTime,
        };
        accMap.set(key, acc);
      }
      acc.slugSet.add(item.slug);
      if (!acc.avatar && source.authorAvatar) {
        acc.avatar = source.authorAvatar;
      }
      if (source.authorName.length > acc.name.length) {
        acc.name = source.authorName;
      }
      if (sourceTime > acc.latestTime) {
        acc.latestTime = sourceTime;
        acc.latestPublishedAt = sourceIso;
      }
      if (!acc.sourceIdSet.has(source.id)) {
        acc.sourceIdSet.add(source.id);
        acc.totalLikes += source.likeCount;
        acc.totalBookmarks += source.bookmarkCount;
      }
    });
  });

  const ordered: AuthorProfile[] = Array.from(accMap.values())
    .map((acc) => {
      const promptSlugs = Array.from(acc.slugSet);
      return {
        handle: acc.handle,
        name: acc.name,
        avatar: acc.avatar,
        xProfileUrl: `https://x.com/${encodeURIComponent(acc.handle)}`,
        promptSlugs,
        promptCount: promptSlugs.length,
        totalLikes: acc.totalLikes,
        totalBookmarks: acc.totalBookmarks,
        latestPublishedAt: acc.latestPublishedAt,
      };
    })
    .sort((a, b) => {
      if (b.promptCount !== a.promptCount) return b.promptCount - a.promptCount;
      const scoreDiff =
        b.totalBookmarks + b.totalLikes * 0.5 - (a.totalBookmarks + a.totalLikes * 0.5);
      if (scoreDiff !== 0) return scoreDiff;
      return a.handle.localeCompare(b.handle, "en");
    });

  const byHandle = new Map<string, AuthorProfile>(
    ordered.map((profile) => [profile.handle, profile]),
  );
  const byLowerHandle = new Map<string, AuthorProfile>(
    ordered.map((profile) => [profile.handle.toLowerCase(), profile]),
  );

  return { ordered, byHandle, byLowerHandle };
}

const authorIndex = buildAuthorDirectory(dataset.items);

export const orderedAuthors: AuthorProfile[] = authorIndex.ordered;

export const authorByHandle: Map<string, AuthorProfile> = authorIndex.byHandle;

export function resolveAuthorHandle(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^@/, "");
  if (trimmed.length === 0) return null;
  const exact = authorIndex.byHandle.get(trimmed);
  if (exact) return exact.handle;
  return authorIndex.byLowerHandle.get(trimmed.toLowerCase())?.handle ?? null;
}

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

export const quickStartItems: PromptIndexItem[] = QUICK_START_SLUGS.map((slug) =>
  promptBySlug.get(slug),
).filter((item): item is PromptIndexItem => item !== undefined);

function publishedTimeValue(iso: string): number {
  const parsed = Date.parse(iso);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function maxBookmarks(item: PromptIndexItem): number {
  return item.sources.reduce((best, source) => Math.max(best, source.bookmarkCount), 0);
}

function maxLikes(item: PromptIndexItem): number {
  return item.sources.reduce((best, source) => Math.max(best, source.likeCount), 0);
}

function popularityScore(item: PromptIndexItem): number {
  return maxBookmarks(item) + maxLikes(item) * 0.5;
}

function compareByTitle(a: PromptIndexItem, b: PromptIndexItem, lang: UiLang): number {
  const leftTitle = lang === "en" && a.titleEn.length > 0 ? a.titleEn : a.title;
  const rightTitle = lang === "en" && b.titleEn.length > 0 ? b.titleEn : b.title;
  return leftTitle.localeCompare(rightTitle, lang === "zh" ? "zh-CN" : "en");
}

export function sortPrompts(
  items: readonly PromptIndexItem[],
  sort: SortOrder,
  lang: UiLang = "zh",
): PromptIndexItem[] {
  return [...items].sort((a, b) => {
    if (sort === "bookmarks" || sort === "likes" || sort === "popular") {
      const aPatternRank = a.section === "patterns" ? 0 : 1;
      const bPatternRank = b.section === "patterns" ? 0 : 1;
      if (aPatternRank !== bPatternRank) return aPatternRank - bPatternRank;
    }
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
  items: readonly PromptIndexItem[],
  trigger: string,
  domain: string,
  author = "all",
): PromptIndexItem[] {
  const authorLower = author === "all" ? null : author.toLowerCase();
  return items.filter((item) => {
    const matchesTrigger =
      trigger === "all"
        ? true
        : trigger === GUIDES_FILTER
          ? item.promptBlocks.length === 0
          : item.triggers.includes(trigger);
    const matchesDomain = domain === "all" ? true : item.domains.includes(domain);
    const matchesAuthor =
      authorLower === null
        ? true
        : item.sources.some((source) => source.authorHandle.toLowerCase() === authorLower);
    return matchesTrigger && matchesDomain && matchesAuthor;
  });
}

interface SearchDoc {
  titleLower: string;
  aliasLower: string;
  metaLower: string;
  descLower: string;
  blocksLower: string;
  contextLower: string;
}

function buildSearchDoc(item: PromptIndexItem): SearchDoc {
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
    contextLower: `${item.triggerScene ?? ""} ${item.guideExcerpt ?? ""}`.toLowerCase(),
  };
}

const searchIndex = new Map<string, SearchDoc>(
  dataset.items.map((item) => [item.slug, buildSearchDoc(item)]),
);

function scorePromptMatch(item: PromptIndexItem, tokens: readonly string[]): number {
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
    } else if (doc.contextLower.includes(token)) {
      score += 1;
    } else {
      return 0;
    }
  }
  return score;
}

export function searchPrompts(
  items: readonly PromptIndexItem[],
  query: string,
  lang: UiLang = "zh",
): PromptIndexItem[] {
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
