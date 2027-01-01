import { resolve } from "node:path";
import { parsePromptDetailsMap, parsePromptIndexDataset } from "../src/types/prompt";

const ROOT = resolve(import.meta.dir, "..");

const PRIVACY_PATTERNS: ReadonlyArray<{ label: string; regex: RegExp }> = [
  { label: "macOS home path", regex: new RegExp("[/]Users[/]") },
  { label: "vault raw path", regex: new RegExp("[/]raw[/]") },
  { label: "raw x path", regex: new RegExp("raw[/]x") },
  { label: "private likes path", regex: new RegExp("x" + "-likes") },
  { label: "obsidian metadata", regex: new RegExp("[.]obsid" + "ian") },
];

const BLOCK_COMMENT_REGEX = new RegExp("[/][*]");
const LINE_COMMENT_REGEX = new RegExp("(^|[^:])[/][/]");
const EXPLICIT_ANY_REGEX = new RegExp(`\\b${"a"}ny\\b`);
const AS_CAST_REGEX = new RegExp("\\s" + "as" + "\\s+[A-Za-z{\\[(\"'`]");
const TRANSITION_ALL_REGEX = new RegExp("transition:\\s*" + "all\\b");
const RAW_VH_REGEX = new RegExp("\\b\\d+" + "vh\\b");
const GOOGLE_FONTS_REGEX = new RegExp("fonts\\.(googleapis|gstatic)\\.com");
const LOCAL_FONT_URL_REGEX = new RegExp("url\\([\"']?(/fonts/[^\"')]+\\.woff2)[\"']?\\)", "g");
const INLINE_SCRIPT_REGEX = new RegExp("<script>([\\s\\S]*?)</script>");
const CSP_HASH_REGEX = new RegExp("'sha256-([A-Za-z0-9+/=]+)'");
const CJK_REGEX = /[\u4e00-\u9fff]/;
const CSS_CLASS_REGEX = /\.([a-z][a-z0-9_-]*)(?=[\s,.:{[>+~)])/g;
const EXPORT_SYMBOL_REGEX =
  /export\s+(?:async\s+)?(?:function|const|type|interface)\s+([A-Za-z0-9_]+)/g;

function isValidIsoTimestamp(value: string): boolean {
  return value.length >= 10 && !Number.isNaN(Date.parse(value));
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stripUrls(source: string): string {
  return source.replace(/https?:\/\/[^\s"'`)]+/g, "");
}

async function scanFiles(pattern: string): Promise<string[]> {
  const glob = new Bun.Glob(pattern);
  const files = await Array.fromAsync(glob.scan(ROOT));
  return files.sort((a, b) => a.localeCompare(b));
}

function extractVercelCsp(vercelJson: unknown): string | null {
  if (!isObjectRecord(vercelJson) || !Array.isArray(vercelJson.headers)) return null;
  for (const rule of vercelJson.headers) {
    if (!isObjectRecord(rule) || !Array.isArray(rule.headers)) continue;
    for (const header of rule.headers) {
      if (
        isObjectRecord(header) &&
        header.key === "Content-Security-Policy" &&
        typeof header.value === "string"
      ) {
        return header.value;
      }
    }
  }
  return null;
}

function readPngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24) return null;
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  if (!sig.every((byte, idx) => bytes[idx] === byte)) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function hasValidImageMagic(bytes: Uint8Array): boolean {
  if (bytes.length <= 500) return false;
  const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  const isWebp =
    bytes.length > 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50;
  return isJpeg || isPng || isWebp;
}

async function main(): Promise<void> {
  const failures: string[] = [];

  const [rawIndexText, rawDetailsText] = await Promise.all([
    Bun.file(resolve(ROOT, "src/data/prompts-index.json")).text(),
    Bun.file(resolve(ROOT, "src/data/prompts-details.json")).text(),
  ]);
  const parsed = parsePromptIndexDataset(JSON.parse(rawIndexText));
  const parsedDetails = parsePromptDetailsMap(JSON.parse(rawDetailsText));
  const slugSet = new Set(parsed.items.map((item) => item.slug));
  const detailSlugs = Object.keys(parsedDetails);

  if (detailSlugs.length !== parsed.items.length) {
    failures.push(
      `Slug count mismatch between prompts-index.json (${parsed.items.length}) and prompts-details.json (${detailSlugs.length})`,
    );
  }
  detailSlugs.forEach((slug) => {
    if (!slugSet.has(slug)) {
      failures.push(`Extra slug in prompts-details.json not present in index: ${slug}`);
    }
  });

  parsed.items.forEach((item) => {
    const detail = parsedDetails[item.slug];
    if (!detail) {
      failures.push(`Missing detail entry in prompts-details.json for slug: ${item.slug}`);
      return;
    }
    if (!isValidIsoTimestamp(item.publishedAt)) {
      failures.push(`Invalid item publishedAt on ${item.slug}: ${item.publishedAt}`);
    }
    item.sources.forEach((source) => {
      if (!isValidIsoTimestamp(source.publishedAt)) {
        failures.push(
          `Invalid source publishedAt on ${item.slug}/${source.id}: ${source.publishedAt}`,
        );
      }
    });
    item.relatedSlugs.forEach((related) => {
      if (!slugSet.has(related)) {
        failures.push(`Broken relatedSlug on ${item.slug}: ${related}`);
      }
    });
    if (detail.promptBlocks.length < item.promptBlocks.length) {
      failures.push(`Detail promptBlocks fewer than index promptBlocks on ${item.slug}`);
    }
    if (item.promptBlocks.length === 0) {
      if (!item.guideExcerpt || item.guideExcerpt.trim().length === 0) {
        failures.push(`Guide ${item.slug} is missing guideExcerpt in prompts-index.json`);
      }
      if (detail.bodyMarkdown.trim().length === 0) {
        failures.push(`Guide ${item.slug} has empty bodyMarkdown in prompts-details.json`);
      }
    }
    if (item.section === "patterns") {
      const hasIndexEn = item.promptBlocks.some((block) => block.language === "en");
      const hasIndexZh = item.promptBlocks.some((block) => block.language === "zh");
      const hasDetailEn = detail.promptBlocks.some((block) => block.language === "en");
      const hasDetailZh = detail.promptBlocks.some((block) => block.language === "zh");
      if (!hasIndexEn || !hasIndexZh || !hasDetailEn || !hasDetailZh) {
        failures.push(`Pattern ${item.slug} is missing bilingual promptBlocks`);
      }
    }
    if (item.titleEn.trim().length === 0 || CJK_REGEX.test(item.titleEn)) {
      failures.push(`Invalid or untranslated titleEn on ${item.slug}`);
    }
    if (item.descriptionEn.trim().length === 0 || CJK_REGEX.test(item.descriptionEn)) {
      failures.push(`Invalid or untranslated descriptionEn on ${item.slug}`);
    }
  });

  PRIVACY_PATTERNS.forEach(({ label, regex }) => {
    if (regex.test(rawIndexText)) {
      failures.push(`Privacy violation (${label}) in src/data/prompts-index.json`);
    }
    if (regex.test(rawDetailsText)) {
      failures.push(`Privacy violation (${label}) in src/data/prompts-details.json`);
    }
  });

  const srcFiles = await scanFiles(["src", "**", "*.{ts,tsx,css}"].join("/"));
  const scriptFiles = await scanFiles(["scripts", "**", "*.ts"].join("/"));

  await Promise.all(
    srcFiles.map(async (relPath) => {
      const text = await Bun.file(resolve(ROOT, relPath)).text();
      PRIVACY_PATTERNS.forEach(({ label, regex }) => {
        if (regex.test(text)) {
          failures.push(`Privacy violation (${label}) in ${relPath}`);
        }
      });
    }),
  );

  await Promise.all(
    [...srcFiles, ...scriptFiles].map(async (relPath) => {
      const text = await Bun.file(resolve(ROOT, relPath)).text();
      const withoutUrls = stripUrls(text);
      const isCss = relPath.endsWith(".css");

      if (BLOCK_COMMENT_REGEX.test(withoutUrls) || LINE_COMMENT_REGEX.test(withoutUrls)) {
        failures.push(`Code comment found in ${relPath}`);
      }
      if (!isCss && EXPLICIT_ANY_REGEX.test(text)) {
        failures.push(`Forbidden explicit-a${"ny"} type found in ${relPath}`);
      }
      if (!isCss && AS_CAST_REGEX.test(text)) {
        failures.push(`Type assertion cast found in ${relPath}`);
      }
      if (TRANSITION_ALL_REGEX.test(text)) {
        failures.push(`transition-all rule found in ${relPath}`);
      }
      if (RAW_VH_REGEX.test(text)) {
        failures.push(`Raw vh unit found in ${relPath}`);
      }
    }),
  );

  const indexHtml = await Bun.file(resolve(ROOT, "index.html")).text();
  if (GOOGLE_FONTS_REGEX.test(indexHtml)) {
    failures.push("index.html still references external Google Fonts");
  }
  if (!indexHtml.includes('<html lang="en">')) {
    failures.push('index.html must keep <html lang="en"> for default public language');
  }

  const codeEntries = await Promise.all(
    [...srcFiles.filter((rel) => !rel.endsWith(".css")), ...scriptFiles].map(async (relPath) => ({
      relPath,
      text: await Bun.file(resolve(ROOT, relPath)).text(),
    })),
  );
  const fullCodeCorpus = [...codeEntries.map((entry) => entry.text), indexHtml].join("\n");

  const srcTsEntries = codeEntries.filter(
    (entry) =>
      entry.relPath.startsWith("src/") &&
      entry.relPath !== "src/main.tsx" &&
      entry.relPath !== "src/env.d.ts",
  );
  srcTsEntries.forEach(({ relPath, text }) => {
    const baseName = relPath
      .split("/")
      .pop()
      ?.replace(/\.(ts|tsx)$/, "");
    if (baseName) {
      const importRegex = new RegExp(`["'/]${baseName}["']`);
      if (!importRegex.test(fullCodeCorpus)) {
        failures.push(`Orphaned unimported source file: ${relPath}`);
      }
    }
    const otherCorpus = codeEntries
      .filter((entry) => entry.relPath !== relPath)
      .map((entry) => entry.text)
      .join("\n");
    for (const match of text.matchAll(EXPORT_SYMBOL_REGEX)) {
      const sym = match[1];
      if (!sym) continue;
      if (!new RegExp(`\\b${sym}\\b`).test(otherCorpus)) {
        failures.push(`Unused export ${sym} in ${relPath}`);
      }
    }
  });

  const cssFiles = srcFiles.filter((rel) => rel.endsWith(".css"));
  const seenCssClasses = new Set<string>();
  await Promise.all(
    cssFiles.map(async (relPath) => {
      const cssText = await Bun.file(resolve(ROOT, relPath)).text();
      for (const match of cssText.matchAll(CSS_CLASS_REGEX)) {
        const cls = match[1];
        if (!cls || seenCssClasses.has(cls)) continue;
        seenCssClasses.add(cls);
        if (!new RegExp(`(^|[^a-zA-Z0-9_-])${cls}([^a-zA-Z0-9_-]|$)`).test(fullCodeCorpus)) {
          failures.push(`Unused CSS class .${cls} in ${relPath}`);
        }
      }
    }),
  );

  const inlineMatch = indexHtml.match(INLINE_SCRIPT_REGEX);
  const inlineBody = inlineMatch?.[1];
  if (!inlineBody) {
    failures.push("Missing inline boot script in index.html");
  } else {
    const expectedHash = new Bun.CryptoHasher("sha256").update(inlineBody).digest("base64");
    const vercelConfig: unknown = JSON.parse(await Bun.file(resolve(ROOT, "vercel.json")).text());
    const cspHeader = extractVercelCsp(vercelConfig);
    if (!cspHeader) {
      failures.push("Missing Content-Security-Policy header in vercel.json");
    } else {
      const hashMatch = cspHeader.match(CSP_HASH_REGEX);
      const declaredHash = hashMatch?.[1];
      if (declaredHash !== expectedHash) {
        failures.push(
          `CSP inline script SHA-256 mismatch: vercel.json has ${String(declaredHash)}, index.html computes ${expectedHash}`,
        );
      }
      if (!cspHeader.includes("manifest-src 'self'")) {
        failures.push("Content-Security-Policy in vercel.json is missing manifest-src 'self'");
      }
    }
  }

  const baseCss = await Bun.file(resolve(ROOT, "src/styles/base.css")).text();
  const fontUrls = Array.from(baseCss.matchAll(LOCAL_FONT_URL_REGEX), (match) => match[1]).filter(
    (entry): entry is string => typeof entry === "string" && entry.length > 0,
  );
  if (fontUrls.length === 0) {
    failures.push("src/styles/base.css does not declare a self-hosted woff2 font file");
  }
  await Promise.all(
    fontUrls.map(async (fontUrl) => {
      const fontPath = resolve(ROOT, "public", fontUrl.slice(1));
      const fontFile = Bun.file(fontPath);
      if (!(await fontFile.exists())) {
        failures.push(`Missing self-hosted font asset: public${fontUrl}`);
        return;
      }
      const header = new TextDecoder().decode((await fontFile.bytes()).slice(0, 4));
      if (header !== "wOF2") {
        failures.push(`Invalid woff2 header in public${fontUrl}: ${header}`);
      }
    }),
  );

  const ogFile = Bun.file(resolve(ROOT, "public/og-image.png"));
  if (!(await ogFile.exists())) {
    failures.push("Missing public/og-image.png");
  } else {
    const dims = readPngDimensions(await ogFile.bytes());
    if (dims?.width !== 1200 || dims?.height !== 630) {
      failures.push(
        `public/og-image.png must be 1200x630 PNG (got ${dims ? `${dims.width}x${dims.height}` : "invalid"})`,
      );
    }
  }

  const manifestFile = Bun.file(resolve(ROOT, "public/manifest.webmanifest"));
  if (!(await manifestFile.exists())) {
    failures.push("Missing public/manifest.webmanifest");
  } else {
    try {
      const manifestRaw: unknown = JSON.parse(await manifestFile.text());
      if (
        !isObjectRecord(manifestRaw) ||
        typeof manifestRaw.name !== "string" ||
        typeof manifestRaw.short_name !== "string" ||
        typeof manifestRaw.start_url !== "string" ||
        !Array.isArray(manifestRaw.icons) ||
        manifestRaw.icons.length < 2
      ) {
        failures.push("public/manifest.webmanifest is missing required PWA fields");
      }
    } catch {
      failures.push("public/manifest.webmanifest is not valid JSON");
    }
  }

  const pwaIcons: ReadonlyArray<{ path: string; size: number }> = [
    { path: "public/icon-192.png", size: 192 },
    { path: "public/icon-512.png", size: 512 },
  ];
  await Promise.all(
    pwaIcons.map(async ({ path, size }) => {
      const iconFile = Bun.file(resolve(ROOT, path));
      if (!(await iconFile.exists())) {
        failures.push(`Missing ${path}`);
        return;
      }
      const dims = readPngDimensions(await iconFile.bytes());
      if (dims?.width !== size || dims?.height !== size) {
        failures.push(
          `${path} must be ${size}x${size} PNG (got ${dims ? `${dims.width}x${dims.height}` : "invalid"})`,
        );
      }
    }),
  );

  const avatarPaths = Array.from(
    new Set(
      parsed.items
        .flatMap((item) => item.sources)
        .map((source) => source.authorAvatar)
        .filter((avatar): avatar is string => avatar !== null),
    ),
  ).sort((a, b) => a.localeCompare(b));

  const missingAvatarSources = parsed.items
    .flatMap((item) => item.sources)
    .filter((source) => source.authorAvatar === null)
    .map((source) => source.authorHandle);
  if (missingAvatarSources.length > 0) {
    failures.push(
      `Missing authorAvatar in src/data/prompts-index.json for: ${Array.from(new Set(missingAvatarSources)).join(", ")}`,
    );
  }

  await Promise.all(
    avatarPaths.map(async (avatarUrl) => {
      if (!/^\/avatars\/[A-Za-z0-9_]+\.(jpg|png|webp)$/.test(avatarUrl)) {
        failures.push(`Invalid authorAvatar path format: ${avatarUrl}`);
        return;
      }
      const avatarFile = Bun.file(resolve(ROOT, "public", avatarUrl.slice(1)));
      if (!(await avatarFile.exists())) {
        failures.push(`Missing self-hosted avatar asset: public${avatarUrl}`);
        return;
      }
      const bytes = await avatarFile.bytes();
      if (!hasValidImageMagic(bytes)) {
        failures.push(`Invalid image magic or size in public${avatarUrl}`);
      }
    }),
  );

  const diskAvatars = await scanFiles(["public", "avatars", "*"].join("/"));
  const usedAvatarRelSet = new Set(avatarPaths.map((avatarUrl) => `public${avatarUrl}`));
  diskAvatars.forEach((relPath) => {
    if (!usedAvatarRelSet.has(relPath)) {
      failures.push(`Orphaned avatar file not referenced in dataset: ${relPath}`);
    }
  });

  const sitemapFile = Bun.file(resolve(ROOT, "public/sitemap.xml"));
  if (!(await sitemapFile.exists())) {
    failures.push("Missing public/sitemap.xml");
  } else {
    const sitemapText = await sitemapFile.text();
    parsed.items.forEach((item) => {
      const expectedQuery = `?prompt=${encodeURIComponent(item.slug)}`;
      if (!sitemapText.includes(expectedQuery)) {
        failures.push(`public/sitemap.xml missing slug: ${item.slug}`);
      }
    });
  }

  if (failures.length > 0) {
    failures.forEach((msg) => {
      console.error(`FAIL: ${msg}`);
    });
    process.exit(1);
  }

  console.log(
    `OK: ${parsed.counts.total} items (${parsed.counts.patterns} bilingual patterns), ${srcFiles.length} src files, ${scriptFiles.length} scripts, ${fontUrls.length} self-hosted font(s), ${avatarPaths.length} self-hosted avatar(s), strict CSP hash + manifest-src, PWA manifest + icons, og-image (1200x630), and sitemap.xml verified.`,
  );
}

await main();
