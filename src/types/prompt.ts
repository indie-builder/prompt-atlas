export type PromptSection = "patterns" | "concepts" | "synthesis" | "entities";

export type PromptLanguage = "en" | "zh";

export interface PromptVariable {
  name: string;
  description: string | null;
}

export interface PromptBlock {
  id: string;
  label: string;
  language: PromptLanguage;
  codeLanguage: string;
  content: string;
  variables: string[];
}

export interface PromptSource {
  id: string;
  title: string;
  authorHandle: string;
  authorName: string;
  authorAvatar: string | null;
  xUrl: string;
  publishedAt: string;
  capturedAt: string;
  likeCount: number;
  bookmarkCount: number;
}

export interface PromptIndexItem {
  slug: string;
  id: string;
  section: PromptSection;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  aliases: string[];
  triggers: string[];
  domains: string[];
  kinds: string[];
  publishedAt: string;
  syncedAt: string;
  updated: string;
  staleAfter: string | null;
  triggerScene: string | null;
  guideExcerpt: string | null;
  variantPairCount: number;
  promptBlocks: PromptBlock[];
  variables: PromptVariable[];
  relatedSlugs: string[];
  sources: PromptSource[];
}

export interface PromptItem extends PromptIndexItem {
  bodyMarkdown: string;
}

export interface PromptDetailEntry {
  bodyMarkdown: string;
  promptBlocks: PromptBlock[];
}

export type PromptDetailsMap = Record<string, PromptDetailEntry>;

export interface PromptCounts {
  patterns: number;
  concepts: number;
  synthesis: number;
  entities: number;
  total: number;
}

export interface PromptIndexDataset {
  generatedAt: string;
  counts: PromptCounts;
  triggers: string[];
  domains: string[];
  kinds: string[];
  items: PromptIndexItem[];
}

export interface PromptDataset {
  generatedAt: string;
  counts: PromptCounts;
  triggers: string[];
  domains: string[];
  kinds: string[];
  items: PromptItem[];
}

export function isPromptSection(value: unknown): value is PromptSection {
  return (
    value === "patterns" ||
    value === "concepts" ||
    value === "synthesis" ||
    value === "entities"
  );
}

export function isPromptLanguage(value: unknown): value is PromptLanguage {
  return value === "en" || value === "zh";
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function expectString(record: Record<string, unknown>, key: string): string {
  const value = record[key];
  if (typeof value !== "string") {
    throw new Error(`Expected string for ${key}`);
  }
  return value;
}

function expectNullableString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  if (value === null || value === undefined) return null;
  if (typeof value !== "string") {
    throw new Error(`Expected string or null for ${key}`);
  }
  return value;
}

function expectNumber(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`Expected finite number for ${key}`);
  }
  return value;
}

function expectStringList(record: Record<string, unknown>, key: string): string[] {
  const value = record[key];
  if (!Array.isArray(value)) {
    throw new Error(`Expected string array for ${key}`);
  }
  return value.filter((entry): entry is string => typeof entry === "string");
}

function parsePromptBlock(raw: unknown): PromptBlock {
  if (!isObjectRecord(raw)) {
    throw new Error("Expected PromptBlock object");
  }
  const language = raw["language"];
  if (!isPromptLanguage(language)) {
    throw new Error(`Invalid PromptLanguage: ${String(language)}`);
  }
  return {
    id: expectString(raw, "id"),
    label: expectString(raw, "label"),
    language,
    codeLanguage: expectString(raw, "codeLanguage"),
    content: expectString(raw, "content"),
    variables: expectStringList(raw, "variables"),
  };
}

function parsePromptVariable(raw: unknown): PromptVariable {
  if (!isObjectRecord(raw)) {
    throw new Error("Expected PromptVariable object");
  }
  return {
    name: expectString(raw, "name"),
    description: expectNullableString(raw, "description"),
  };
}

function parsePromptSource(raw: unknown): PromptSource {
  if (!isObjectRecord(raw)) {
    throw new Error("Expected PromptSource object");
  }
  return {
    id: expectString(raw, "id"),
    title: expectString(raw, "title"),
    authorHandle: expectString(raw, "authorHandle"),
    authorName: expectString(raw, "authorName"),
    authorAvatar: expectNullableString(raw, "authorAvatar"),
    xUrl: expectString(raw, "xUrl"),
    publishedAt: expectString(raw, "publishedAt"),
    capturedAt: expectString(raw, "capturedAt"),
    likeCount: expectNumber(raw, "likeCount"),
    bookmarkCount: expectNumber(raw, "bookmarkCount"),
  };
}

function parsePromptIndexItem(raw: unknown): PromptIndexItem {
  if (!isObjectRecord(raw)) {
    throw new Error("Expected PromptIndexItem object");
  }
  const section = raw["section"];
  if (!isPromptSection(section)) {
    throw new Error(`Invalid PromptSection: ${String(section)}`);
  }
  const rawBlocks = raw["promptBlocks"];
  const rawVariables = raw["variables"];
  const rawSources = raw["sources"];
  if (!Array.isArray(rawBlocks) || !Array.isArray(rawVariables) || !Array.isArray(rawSources)) {
    throw new Error(`Invalid array fields in PromptIndexItem ${expectString(raw, "slug")}`);
  }
  return {
    slug: expectString(raw, "slug"),
    id: expectString(raw, "id"),
    section,
    title: expectString(raw, "title"),
    titleEn: expectString(raw, "titleEn"),
    description: expectString(raw, "description"),
    descriptionEn: expectString(raw, "descriptionEn"),
    aliases: expectStringList(raw, "aliases"),
    triggers: expectStringList(raw, "triggers"),
    domains: expectStringList(raw, "domains"),
    kinds: expectStringList(raw, "kinds"),
    publishedAt: expectString(raw, "publishedAt"),
    syncedAt: expectString(raw, "syncedAt"),
    updated: expectString(raw, "updated"),
    staleAfter: expectNullableString(raw, "staleAfter"),
    triggerScene: expectNullableString(raw, "triggerScene"),
    guideExcerpt: expectNullableString(raw, "guideExcerpt"),
    variantPairCount: expectNumber(raw, "variantPairCount"),
    promptBlocks: rawBlocks.map(parsePromptBlock),
    variables: rawVariables.map(parsePromptVariable),
    relatedSlugs: expectStringList(raw, "relatedSlugs"),
    sources: rawSources.map(parsePromptSource),
  };
}

export function parsePromptIndexDataset(raw: unknown): PromptIndexDataset {
  if (!isObjectRecord(raw)) {
    throw new Error("Expected PromptIndexDataset object");
  }
  const rawCounts = raw["counts"];
  const rawItems = raw["items"];
  if (!isObjectRecord(rawCounts) || !Array.isArray(rawItems)) {
    throw new Error("Invalid PromptIndexDataset counts or items");
  }
  return {
    generatedAt: expectString(raw, "generatedAt"),
    counts: {
      patterns: expectNumber(rawCounts, "patterns"),
      concepts: expectNumber(rawCounts, "concepts"),
      synthesis: expectNumber(rawCounts, "synthesis"),
      entities: expectNumber(rawCounts, "entities"),
      total: expectNumber(rawCounts, "total"),
    },
    triggers: expectStringList(raw, "triggers"),
    domains: expectStringList(raw, "domains"),
    kinds: expectStringList(raw, "kinds"),
    items: rawItems.map(parsePromptIndexItem),
  };
}

export function parsePromptDetailsMap(raw: unknown): PromptDetailsMap {
  if (!isObjectRecord(raw)) {
    throw new Error("Expected PromptDetailsMap object");
  }
  const out: PromptDetailsMap = {};
  for (const [slug, value] of Object.entries(raw)) {
    if (!isObjectRecord(value)) {
      throw new Error(`Expected PromptDetailEntry object for ${slug}`);
    }
    const rawBlocks = value["promptBlocks"];
    if (!Array.isArray(rawBlocks)) {
      throw new Error(`Expected promptBlocks array in PromptDetailEntry for ${slug}`);
    }
    out[slug] = {
      bodyMarkdown: expectString(value, "bodyMarkdown"),
      promptBlocks: rawBlocks.map(parsePromptBlock),
    };
  }
  return out;
}
