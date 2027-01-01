import { mkdir, readdir, unlink } from "node:fs/promises";
import { posix, resolve } from "node:path";
import { buildBilingualPairs, getProseExcerpt } from "../src/lib/labels";
import type {
  PromptBlock,
  PromptCounts,
  PromptDetailsMap,
  PromptIndexDataset,
  PromptIndexItem,
  PromptItem,
  PromptLanguage,
  PromptSection,
  PromptSource,
  PromptVariable,
} from "../src/types/prompt";

const SECTIONS: readonly PromptSection[] = [
  "patterns",
  "concepts",
  "synthesis",
  "entities",
];

const EXCLUDED_FILES = new Set(["index.md", "log.md", "skill-impact.md"]);

const EPISTEMIC_EDGE_KEYS = new Set([
  "x-kc-complements",
  "x-kc-extends",
  "x-kc-corroborates",
  "x-kc-contradicts",
  "x-kc-supersedes",
]);

const X_HOSTS = new Set(["x.com", "www.x.com", "twitter.com", "www.twitter.com"]);

interface RawSourceRef {
  id: string;
  resource: string;
  title: string;
}

interface ParsedNote {
  section: PromptSection;
  slug: string;
  relPath: string;
  frontmatter: Record<string, unknown>;
  body: string;
}

interface FenceScanState {
  inFence: boolean;
  codeLanguage: string;
  fenceStartIdx: number;
  currentH2: string;
  currentH3: string;
  buffer: string[];
  blocks: Array<{
    codeLanguage: string;
    content: string;
    precedingLine: string;
    currentH3: string;
  }>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function readString(record: Record<string, unknown>, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

function readNumber(record: Record<string, unknown>, key: string): number {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function readStringArray(record: Record<string, unknown>, key: string): string[] {
  const value = record[key];
  if (!Array.isArray(value)) return [];
  return value
    .filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
    .map((entry) => entry.trim());
}

function splitFrontmatter(markdown: string): { yaml: string; body: string } | null {
  const normalized = markdown.replace(/\r\n/g, "\n");
  const match = normalized.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  if (!match) return null;
  return { yaml: match[1], body: match[2] };
}

function parseYamlRecord(yamlText: string, label: string): Record<string, unknown> {
  const parsed: unknown = Bun.YAML.parse(yamlText);
  if (!isRecord(parsed)) {
    throw new Error(`Expected YAML mapping in ${label}`);
  }
  return parsed;
}

function uniqueStrings(values: readonly string[]): string[] {
  return Array.from(new Set(values));
}

function stripFootnotes(text: string): string {
  return text.replace(/[ \t]*\[\^[^\]\s]+\]/g, "").trim();
}

function detectLanguage(content: string): PromptLanguage {
  const cjkCount = Array.from(content.matchAll(/[\u4e00-\u9fff]/g)).length;
  return cjkCount >= 6 ? "zh" : "en";
}

function extractVariables(content: string): string[] {
  return uniqueStrings(
    Array.from(content.matchAll(/\{\{([A-Za-z0-9_.-]+)\}\}/g), (match) => match[1]),
  );
}

function deriveBlockLabel(
  precedingLine: string,
  currentH3: string,
  language: PromptLanguage,
): string {
  const cleanedPrev = stripFootnotes(precedingLine)
    .replace(/（[^）]*）/g, "")
    .replace(/\([^)]*\)/g, (match) => (/\bEN\b/i.test(match) ? match : ""))
    .replace(/[:：]+$/, "")
    .trim();
  const cleanedH3 = currentH3.replace(/^\d+\.\s*/, "").trim();

  if (/^english\s*原文$/i.test(cleanedPrev)) return "English 原文";
  if (/^english\s*对照$/i.test(cleanedPrev)) return "English 对照";
  if (/^english\b/i.test(cleanedPrev)) return "English";
  if (/^中文原文/.test(cleanedPrev)) return "中文原文";
  if (/^中文对照$/.test(cleanedPrev)) return "中文对照";
  if (/^中文版本$/.test(cleanedPrev) || /^chinese\b/i.test(cleanedPrev)) return "中文原文";
  if (/^(source|来源)\b/i.test(cleanedPrev) && cleanedH3.length > 0) return cleanedH3;
  if (
    cleanedPrev.length > 0 &&
    !cleanedPrev.startsWith("#") &&
    !/^(original prompt|原文提示词|core specification|核心规范)/i.test(cleanedPrev)
  ) {
    return cleanedPrev;
  }
  if (cleanedH3.length > 0) return cleanedH3;
  return language === "zh" ? "中文" : "English";
}

function extractPromptBlocks(body: string, slug: string): PromptBlock[] {
  const lines = body.split("\n");
  const initialState: FenceScanState = {
    inFence: false,
    codeLanguage: "text",
    fenceStartIdx: 0,
    currentH2: "",
    currentH3: "",
    buffer: [],
    blocks: [],
  };

  const scanned = lines.reduce<FenceScanState>((state, line, index) => {
    if (!state.inFence) {
      const openMatch = line.match(/^```([A-Za-z0-9_-]*)\s*$/);
      if (openMatch) {
        return {
          ...state,
          inFence: true,
          codeLanguage: openMatch[1] || "text",
          fenceStartIdx: index,
          buffer: [],
        };
      }
      const h2Match = line.match(/^##\s+(.+)$/);
      if (h2Match) {
        return { ...state, currentH2: h2Match[1].trim(), currentH3: "" };
      }
      const h3Match = line.match(/^###\s+(.+)$/);
      if (h3Match) {
        return { ...state, currentH3: h3Match[1].trim() };
      }
      return state;
    }

    if (/^```\s*$/.test(line)) {
      const precedingLine =
        lines
          .slice(0, state.fenceStartIdx)
          .reverse()
          .find((candidate) => candidate.trim().length > 0) ?? "";
      return {
        ...state,
        inFence: false,
        buffer: [],
        blocks: [
          ...state.blocks,
          {
            codeLanguage: state.codeLanguage,
            content: state.buffer.join("\n").trim(),
            precedingLine,
            currentH3: state.currentH3,
          },
        ],
      };
    }

    return { ...state, buffer: [...state.buffer, line] };
  }, initialState);

  return scanned.blocks.map((block, index) => {
    const language = detectLanguage(block.content);
    return {
      id: `${slug}-block-${index + 1}`,
      label: deriveBlockLabel(block.precedingLine, block.currentH3, language),
      language,
      codeLanguage: block.codeLanguage,
      content: block.content,
      variables: extractVariables(block.content),
    };
  });
}

function extractSectionLines(body: string, headingTitles: readonly string[]): string[] {
  const allowed = new Set(headingTitles.map((title) => title.toLowerCase()));
  const lines = body.split("\n");
  const result = lines.reduce<{
    inFence: boolean;
    capturing: boolean;
    collected: string[];
  }>(
    (state, line) => {
      if (/^```/.test(line)) {
        return { ...state, inFence: !state.inFence };
      }
      if (!state.inFence) {
        const h2Match = line.match(/^##\s+(.+)$/);
        if (h2Match) {
          return {
            ...state,
            capturing: allowed.has(h2Match[1].trim().toLowerCase()),
          };
        }
      }
      if (state.capturing) {
        return { ...state, collected: [...state.collected, line] };
      }
      return state;
    },
    { inFence: false, capturing: false, collected: [] },
  );
  return result.collected;
}

function extractTriggerScene(body: string): string | null {
  const lines = extractSectionLines(body, ["触发场景", "Trigger Scene"]);
  const text = stripFootnotes(lines.join("\n").trim());
  return text.length > 0 ? text : null;
}

function extractItemVariables(body: string, promptBlocks: readonly PromptBlock[]): PromptVariable[] {
  const varLines = extractSectionLines(body, ["变量说明", "变量", "Variables"]);
  const descriptions = new Map<string, string>(
    varLines
      .map((line) => line.match(/^-\s*`\{\{([A-Za-z0-9_.-]+)\}\}`\s*[:：]\s*(.+)$/))
      .filter((match): match is RegExpMatchArray => match !== null)
      .map((match) => [match[1], stripFootnotes(match[2])]),
  );

  const blockVarNames = uniqueStrings(promptBlocks.flatMap((block) => block.variables));
  return blockVarNames.map((name) => ({
    name,
    description: descriptions.get(name) ?? null,
  }));
}

function readRawSourceRefs(frontmatter: Record<string, unknown>): RawSourceRef[] {
  const rawSources = frontmatter["sources"];
  if (!Array.isArray(rawSources)) return [];
  return rawSources
    .filter(isRecord)
    .map((entry) => {
      const id = readString(entry, "id");
      const resource = readString(entry, "resource");
      const title = readString(entry, "title") ?? "";
      if (!id || !resource) return null;
      return { id, resource, title };
    })
    .filter((entry): entry is RawSourceRef => entry !== null);
}

function validatePublicXUrl(rawUrl: string | null): string {
  if (!rawUrl || !URL.canParse(rawUrl)) {
    throw new Error(`Invalid public source URL: ${String(rawUrl)}`);
  }
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "https:" || !X_HOSTS.has(parsed.hostname.toLowerCase())) {
    throw new Error(`Non-X source URL rejected: ${rawUrl}`);
  }
  return parsed.toString();
}

async function resolvePublicSource(
  vaultDir: string,
  ref: RawSourceRef,
): Promise<PromptSource | null> {
  const match = ref.resource.match(/^\/?raw\/x\/([0-9]+)\.md$/);
  if (!match) return null;
  const tweetId = match[1];
  const rawFile = Bun.file(resolve(vaultDir, "raw", "x", `${tweetId}.md`));
  if (!(await rawFile.exists())) {
    throw new Error(`Missing curated raw X source for id ${tweetId}`);
  }
  const rawText = await rawFile.text();
  const split = splitFrontmatter(rawText);
  if (!split) {
    throw new Error(`Missing frontmatter in curated raw X source ${tweetId}`);
  }
  const meta = parseYamlRecord(split.yaml, `raw X source ${tweetId}`);
  const xUrl = validatePublicXUrl(readString(meta, "url"));
  const authorHandle = readString(meta, "author_handle");
  const authorName = readString(meta, "author_name") ?? authorHandle;
  const publishedAt = readString(meta, "created_at");
  const capturedAt = readString(meta, "captured_at") ?? "";
  if (!authorHandle || !authorName) {
    throw new Error(`Missing author metadata in curated raw X source ${tweetId}`);
  }
  if (!publishedAt || Number.isNaN(Date.parse(publishedAt))) {
    throw new Error(`Missing or invalid created_at timestamp in curated raw X source ${tweetId}`);
  }
  return {
    id: ref.id,
    title: ref.title,
    authorHandle,
    authorName,
    authorAvatar: null,
    xUrl,
    publishedAt,
    capturedAt,
    likeCount: readNumber(meta, "like_count"),
    bookmarkCount: readNumber(meta, "bookmark_count"),
  };
}

function resolveSlugFromWikiRef(
  rawHref: string,
  currentRelPath: string,
  relPathToSlug: ReadonlyMap<string, string>,
): string | null {
  const cleanHref = decodeURIComponent(rawHref.split("#")[0].split("?")[0]).trim();
  if (!cleanHref.endsWith(".md")) return null;
  const normalized = cleanHref.startsWith("/")
    ? posix.normalize(cleanHref.slice(1))
    : posix.normalize(posix.join(posix.dirname(currentRelPath), cleanHref));
  return relPathToSlug.get(normalized) ?? null;
}

function sanitizeAndMapBody(
  body: string,
  currentRelPath: string,
  relPathToSlug: ReadonlyMap<string, string>,
  rawPathToXUrl: ReadonlyMap<string, string>,
  sourceById: ReadonlyMap<string, PromptSource>,
): { bodyMarkdown: string; bodyRelatedSlugs: string[] } {
  const withoutLeadingH1 = body.replace(/^\s*#\s+[^\n]+\n+/, "");
  const discoveredSlugs: string[] = [];
  const rawXBacktickPattern = new RegExp("`/?raw/x/([0-9]+)\\.md`", "g");
  const rawXPlainPattern = new RegExp("/?raw/x/([0-9]+)\\.md", "g");
  const usersPathPattern = new RegExp("`?/Users/[^\\s`)]+`?", "g");
  const rawDirPattern = new RegExp("`?/raw/[^\\s`)]+`?", "g");

  const lines = withoutLeadingH1.split("\n");
  const mappedLines = lines.reduce<{ inFence: boolean; out: string[] }>(
    (state, line) => {
      if (/^```/.test(line)) {
        return { inFence: !state.inFence, out: [...state.out, line] };
      }
      if (state.inFence) {
        return { ...state, out: [...state.out, line] };
      }

      const withPublicRawLinks = line
        .replace(rawXBacktickPattern, (_full, tweetId: string) => {
          const xUrl = rawPathToXUrl.get(`/raw/x/${tweetId}.md`);
          return xUrl ? `[X 原帖](${xUrl})` : "X 原帖";
        })
        .replace(rawXPlainPattern, (_full, tweetId: string) => {
          const xUrl = rawPathToXUrl.get(`/raw/x/${tweetId}.md`);
          return xUrl ? `[X 原帖](${xUrl})` : "X 原帖";
        })
        .replace(usersPathPattern, "")
        .replace(rawDirPattern, "");

      const withMappedLinks = withPublicRawLinks.replace(
        /\[([^\]]+)\]\(([^)\s]+)\)/g,
        (fullMatch, label: string, href: string) => {
          if (URL.canParse(href) || href.startsWith("#")) return fullMatch;
          const targetSlug = resolveSlugFromWikiRef(href, currentRelPath, relPathToSlug);
          if (!targetSlug) return label;
          discoveredSlugs.push(targetSlug);
          return `[${label}](?prompt=${targetSlug})`;
        },
      );

      const withNamedSources = withMappedLinks
        .replace(/^(?:Source|来源)\s+\[\^([^\]\s]+)\][:：]?$/i, (_full, sourceId: string) => {
          const src = sourceById.get(sourceId);
          return src ? `来源：[@${src.authorHandle}](${src.xUrl})` : "";
        })
        .replace(/来自\s*\[\^([^\]\s]+)\]/g, (_full, sourceId: string) => {
          const src = sourceById.get(sourceId);
          return src ? `来自 [@${src.authorHandle}](${src.xUrl})` : "";
        })
        .replace(/\bfrom\s+\[\^([^\]\s]+)\]/gi, (_full, sourceId: string) => {
          const src = sourceById.get(sourceId);
          return src ? `from [@${src.authorHandle}](${src.xUrl})` : "";
        });

      const cleanedLine = withNamedSources.replace(/[ \t]*\[\^[^\]\s]+\]/g, "");

      return { ...state, out: [...state.out, cleanedLine] };
    },
    { inFence: false, out: [] },
  );

  return {
    bodyMarkdown: mappedLines.out.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
    bodyRelatedSlugs: uniqueStrings(discoveredSlugs),
  };
}

function extractEpistemicSlugs(
  frontmatter: Record<string, unknown>,
  currentRelPath: string,
  relPathToSlug: ReadonlyMap<string, string>,
): string[] {
  return Object.entries(frontmatter)
    .filter(([key]) => EPISTEMIC_EDGE_KEYS.has(key.toLowerCase()))
    .flatMap(([, value]) => {
      if (typeof value === "string") return [value];
      if (Array.isArray(value)) {
        return value.filter((item): item is string => typeof item === "string");
      }
      return [];
    })
    .map((ref) => resolveSlugFromWikiRef(ref, currentRelPath, relPathToSlug))
    .filter((slug): slug is string => slug !== null);
}

async function loadCuratedNotes(vaultDir: string): Promise<ParsedNote[]> {
  const sectionGroups = await Promise.all(
    SECTIONS.map(async (section) => {
      const sectionDir = resolve(vaultDir, "wiki", section);
      const glob = new Bun.Glob("*.md");
      const filenames = (await Array.fromAsync(glob.scan(sectionDir)))
        .filter((name) => !EXCLUDED_FILES.has(name.toLowerCase()))
        .sort((a, b) => a.localeCompare(b));

      const notes = await Promise.all(
        filenames.map(async (filename) => {
          const fullPath = resolve(sectionDir, filename);
          const rawText = await Bun.file(fullPath).text();
          const split = splitFrontmatter(rawText);
          if (!split) {
            throw new Error(`Missing YAML frontmatter in wiki/${section}/${filename}`);
          }
          const frontmatter = parseYamlRecord(split.yaml, `wiki/${section}/${filename}`);
          const status = readString(frontmatter, "status");
          if (status === "deprecated") return null;
          const slug = filename.replace(/\.md$/, "");
          return {
            section,
            slug,
            relPath: `wiki/${section}/${filename}`,
            frontmatter,
            body: split.body,
          };
        }),
      );

      return notes.filter((note): note is ParsedNote => note !== null);
    }),
  );

  return sectionGroups.flat();
}

const SITE_ORIGIN = "https://prompt-atlas-xi.vercel.app";

function escapeXml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

function buildSitemapXml(items: readonly PromptItem[]): string {
  const latestDate =
    items
      .map((item) => item.publishedAt.slice(0, 10))
      .filter((date) => date.length === 10)
      .sort((a, b) => b.localeCompare(a))[0] ?? new Date().toISOString().slice(0, 10);

  const rootEntry = `  <url>\n    <loc>${SITE_ORIGIN}/</loc>\n    <lastmod>${escapeXml(latestDate)}</lastmod>\n  </url>`;
  const itemEntries = items.map((item) => {
    const lastmod = item.publishedAt.slice(0, 10) || latestDate;
    const loc = `${SITE_ORIGIN}/?prompt=${encodeURIComponent(item.slug)}`;
    return `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n  </url>`;
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    rootEntry,
    ...itemEntries,
    "</urlset>",
    "",
  ].join("\n");
}

async function syncCuratedAvatars(
  vaultDir: string,
  publicAvatarsDir: string,
  handles: readonly string[],
): Promise<Map<string, string>> {
  await mkdir(publicAvatarsDir, { recursive: true });
  const safeHandles = uniqueStrings(handles).filter((handle) => /^[A-Za-z0-9_]{1,50}$/.test(handle));
  const copied = await Promise.all(
    safeHandles.map(async (handle) => {
      const filename = `${handle}.jpg`;
      const srcFile = Bun.file(resolve(vaultDir, "raw", "assets", "avatars", filename));
      if (!(await srcFile.exists()) || srcFile.size <= 500) {
        return null;
      }
      await Bun.write(resolve(publicAvatarsDir, filename), await srcFile.bytes());
      return { handle, filename, publicUrl: `/avatars/${filename}` };
    }),
  );
  const validEntries = copied.filter(
    (entry): entry is { handle: string; filename: string; publicUrl: string } => entry !== null,
  );
  const expectedFiles = new Set(validEntries.map((entry) => entry.filename));
  const existingFiles = await readdir(publicAvatarsDir);
  await Promise.all(
    existingFiles
      .filter((name) => !expectedFiles.has(name))
      .map((staleName) => unlink(resolve(publicAvatarsDir, staleName))),
  );
  return new Map(validEntries.map((entry) => [entry.handle, entry.publicUrl]));
}

function pickPrimaryBlocks(blocks: readonly PromptBlock[]): PromptBlock[] {
  let seenEn = false;
  let seenZh = false;
  const picked: PromptBlock[] = [];
  for (const block of blocks) {
    if (block.language === "en" && !seenEn) {
      seenEn = true;
      picked.push(block);
    } else if (block.language === "zh" && !seenZh) {
      seenZh = true;
      picked.push(block);
    }
    if (seenEn && seenZh) break;
  }
  return picked;
}

function assertPrivacyInvariant(serializedJson: string, label: string): void {
  const forbiddenPatterns: ReadonlyArray<{ name: string; pattern: RegExp }> = [
    { name: "macOS user home path", pattern: new RegExp("/Users/") },
    { name: "vault raw path", pattern: new RegExp("/raw/") },
    { name: "raw/x reference", pattern: new RegExp("raw/x") },
    { name: "private x-likes reference", pattern: new RegExp("x-likes") },
  ];

  const violations = forbiddenPatterns
    .filter(({ pattern }) => pattern.test(serializedJson))
    .map(({ name }) => name);

  if (violations.length > 0) {
    throw new Error(`Privacy invariant violated in ${label}: ${violations.join(", ")}`);
  }
}

async function main(): Promise<void> {
  const projectRoot = resolve(import.meta.dir, "..");
  const vaultDir = Bun.env.PROMPTS_VAULT_DIR
    ? resolve(Bun.env.PROMPTS_VAULT_DIR)
    : resolve(projectRoot, "..", "prompts");
  const indexOutputPath = resolve(projectRoot, "src", "data", "prompts-index.json");
  const detailsOutputPath = resolve(projectRoot, "src", "data", "prompts-details.json");

  const notes = await loadCuratedNotes(vaultDir);
  const relPathToSlug = new Map<string, string>(
    notes.map((note) => [note.relPath, note.slug]),
  );

  const items: PromptItem[] = await Promise.all(
    notes.map(async (note) => {
      const title = readString(note.frontmatter, "title");
      const description = readString(note.frontmatter, "description");
      const updated = readString(note.frontmatter, "updated");
      if (!title || !description || !updated) {
        throw new Error(`Missing required frontmatter fields in ${note.relPath}`);
      }

      const tags = readStringArray(note.frontmatter, "tags");
      const triggers = tags
        .filter((tag) => tag.startsWith("trigger/"))
        .map((tag) => tag.slice("trigger/".length));
      const domains = tags
        .filter((tag) => tag.startsWith("domain/"))
        .map((tag) => tag.slice("domain/".length));
      const kinds = tags
        .filter((tag) => tag.startsWith("kind/"))
        .map((tag) => tag.slice("kind/".length));

      const rawRefs = readRawSourceRefs(note.frontmatter);
      const resolvedPairs = await Promise.all(
        rawRefs.map(async (ref) => {
          const source = await resolvePublicSource(vaultDir, ref);
          return source ? { resource: ref.resource, source } : null;
        }),
      );
      const validPairs = resolvedPairs.filter(
        (pair): pair is { resource: string; source: PromptSource } => pair !== null,
      );
      const sources = validPairs.map((pair) => pair.source);
      const rawPathToXUrl = new Map<string, string>(
        validPairs.map((pair) => [pair.resource, pair.source.xUrl]),
      );

      const sourceById = new Map<string, PromptSource>(
        sources.map((source) => [source.id, source]),
      );

      const promptBlocks = extractPromptBlocks(note.body, note.slug);
      const variables = extractItemVariables(note.body, promptBlocks);
      const triggerScene = extractTriggerScene(note.body);
      const { bodyMarkdown, bodyRelatedSlugs } = sanitizeAndMapBody(
        note.body,
        note.relPath,
        relPathToSlug,
        rawPathToXUrl,
        sourceById,
      );
      const epistemicSlugs = extractEpistemicSlugs(
        note.frontmatter,
        note.relPath,
        relPathToSlug,
      );
      const relatedSlugs = uniqueStrings([...epistemicSlugs, ...bodyRelatedSlugs]).filter(
        (slug) => slug !== note.slug,
      );

      const aliases = readStringArray(note.frontmatter, "aliases");
      const titleEn = readString(note.frontmatter, "x-kc-title-en") ?? aliases[0] ?? title;
      const descriptionEn = readString(note.frontmatter, "x-kc-description-en") ?? description;
      const publishedAt =
        sources.find((source) => source.publishedAt.length > 0)?.publishedAt ??
        readString(note.frontmatter, "created") ??
        updated;
      const syncedAt =
        sources
          .map((source) => source.capturedAt)
          .filter((timestamp) => timestamp.length > 0)
          .sort((a, b) => b.localeCompare(a))[0] ?? "";

      return {
        slug: note.slug,
        id: `${note.section}/${note.slug}`,
        section: note.section,
        title,
        titleEn,
        description,
        descriptionEn,
        aliases,
        triggers,
        domains,
        kinds,
        publishedAt,
        syncedAt,
        updated,
        staleAfter: readString(note.frontmatter, "stale_after"),
        triggerScene,
        guideExcerpt: promptBlocks.length === 0 ? getProseExcerpt(bodyMarkdown) : null,
        variantPairCount: buildBilingualPairs(promptBlocks).length,
        promptBlocks,
        variables,
        bodyMarkdown,
        relatedSlugs,
        sources,
      };
    }),
  );

  const allHandles = items.flatMap((item) => item.sources.map((source) => source.authorHandle));
  const publicAvatarsDir = resolve(projectRoot, "public", "avatars");
  const avatarByHandle = await syncCuratedAvatars(vaultDir, publicAvatarsDir, allHandles);
  const itemsWithAvatars: PromptItem[] = items.map((item) => ({
    ...item,
    sources: item.sources.map((source) => ({
      ...source,
      authorAvatar: avatarByHandle.get(source.authorHandle) ?? null,
    })),
  }));

  const sectionRank = new Map<PromptSection, number>(
    SECTIONS.map((section, index) => [section, index]),
  );
  const sortedItems = [...itemsWithAvatars].sort((a, b) => {
    const rankDiff = (sectionRank.get(a.section) ?? 0) - (sectionRank.get(b.section) ?? 0);
    if (rankDiff !== 0) return rankDiff;
    const dateDiff = b.publishedAt.localeCompare(a.publishedAt);
    if (dateDiff !== 0) return dateDiff;
    return a.slug.localeCompare(b.slug);
  });

  const counts: PromptCounts = {
    patterns: sortedItems.filter((item) => item.section === "patterns").length,
    concepts: sortedItems.filter((item) => item.section === "concepts").length,
    synthesis: sortedItems.filter((item) => item.section === "synthesis").length,
    entities: sortedItems.filter((item) => item.section === "entities").length,
    total: sortedItems.length,
  };

  const indexItems: PromptIndexItem[] = sortedItems.map((item) => ({
    slug: item.slug,
    id: item.id,
    section: item.section,
    title: item.title,
    titleEn: item.titleEn,
    description: item.description,
    descriptionEn: item.descriptionEn,
    aliases: item.aliases,
    triggers: item.triggers,
    domains: item.domains,
    kinds: item.kinds,
    publishedAt: item.publishedAt,
    syncedAt: item.syncedAt,
    updated: item.updated,
    staleAfter: item.staleAfter,
    triggerScene: item.triggerScene,
    guideExcerpt: item.guideExcerpt,
    variantPairCount: item.variantPairCount,
    promptBlocks: pickPrimaryBlocks(item.promptBlocks),
    variables: item.variables,
    relatedSlugs: item.relatedSlugs,
    sources: item.sources,
  }));

  const detailsMap: PromptDetailsMap = Object.fromEntries(
    sortedItems.map((item) => [
      item.slug,
      {
        bodyMarkdown: item.bodyMarkdown,
        promptBlocks: item.promptBlocks,
      },
    ]),
  );

  const indexDataset: PromptIndexDataset = {
    generatedAt: new Date().toISOString(),
    counts,
    triggers: uniqueStrings(sortedItems.flatMap((item) => item.triggers)).sort((a, b) =>
      a.localeCompare(b),
    ),
    domains: uniqueStrings(sortedItems.flatMap((item) => item.domains)).sort((a, b) =>
      a.localeCompare(b),
    ),
    kinds: uniqueStrings(sortedItems.flatMap((item) => item.kinds)).sort((a, b) =>
      a.localeCompare(b),
    ),
    items: indexItems,
  };

  const serializedIndex = `${JSON.stringify(indexDataset, null, 2)}\n`;
  const serializedDetails = `${JSON.stringify(detailsMap, null, 2)}\n`;
  assertPrivacyInvariant(serializedIndex, "src/data/prompts-index.json");
  assertPrivacyInvariant(serializedDetails, "src/data/prompts-details.json");
  await Promise.all([
    Bun.write(indexOutputPath, serializedIndex),
    Bun.write(detailsOutputPath, serializedDetails),
  ]);

  const sitemapPath = resolve(projectRoot, "public", "sitemap.xml");
  await Bun.write(sitemapPath, buildSitemapXml(sortedItems));

  console.log(
    `Compiled ${counts.total} public prompts (${counts.patterns} patterns, ${counts.concepts} concepts, ${counts.synthesis} synthesis, ${counts.entities} entities) + ${avatarByHandle.size} avatars -> src/data/prompts-index.json, src/data/prompts-details.json, public/avatars/ & public/sitemap.xml`,
  );
}

await main();
