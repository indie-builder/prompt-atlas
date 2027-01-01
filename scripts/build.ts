import { cp, mkdir, rm } from "node:fs/promises";
import { relative, resolve } from "node:path";

const ROOT = resolve(import.meta.dir, "..");
const ENTRY_SCRIPT_TAG = '<script type="module" src="/src/main.tsx"></script>';
const INLINE_SCRIPT_REGEX = /<script>([\s\S]*?)<\/script>/;
const CSP_HASH_REGEX = /'sha256-([A-Za-z0-9+/=]+)'/;
const REQUIRED_STATIC_FILES = [
  "favicon.svg",
  "og-image.png",
  "manifest.webmanifest",
  "sitemap.xml",
  "robots.txt",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readExpectedCspHash(): Promise<string | null> {
  const raw: unknown = JSON.parse(await Bun.file(resolve(ROOT, "vercel.json")).text());
  if (!isRecord(raw) || !Array.isArray(raw.headers)) return null;
  for (const rule of raw.headers) {
    if (!isRecord(rule) || !Array.isArray(rule.headers)) continue;
    for (const header of rule.headers) {
      if (
        isRecord(header) &&
        header.key === "Content-Security-Policy" &&
        typeof header.value === "string"
      ) {
        return header.value.match(CSP_HASH_REGEX)?.[1] ?? null;
      }
    }
  }
  return null;
}

async function verifyBuiltOutput(
  outDir: string,
  builtHtml: string,
  assetWebPaths: readonly string[],
): Promise<void> {
  if (builtHtml.includes("/src/main.tsx")) {
    throw new Error("Built index.html still references /src/main.tsx");
  }
  const inlineBody = builtHtml.match(INLINE_SCRIPT_REGEX)?.[1];
  if (!inlineBody) {
    throw new Error("Built index.html is missing inline boot script");
  }
  const actualHash = new Bun.CryptoHasher("sha256").update(inlineBody).digest("base64");
  const expectedHash = await readExpectedCspHash();
  if (expectedHash && actualHash !== expectedHash) {
    throw new Error(
      `Built index.html CSP hash mismatch: expected ${expectedHash}, got ${actualHash}`,
    );
  }
  await Promise.all(
    assetWebPaths.map(async (webPath) => {
      const file = Bun.file(resolve(outDir, webPath.slice(1)));
      if (!(await file.exists()) || file.size === 0) {
        throw new Error(`Missing or empty built asset: ${webPath}`);
      }
    }),
  );
  await Promise.all(
    REQUIRED_STATIC_FILES.map(async (relPath) => {
      const file = Bun.file(resolve(outDir, relPath));
      if (!(await file.exists()) || file.size === 0) {
        throw new Error(`Missing required static asset in build output: ${relPath}`);
      }
    }),
  );
}

export interface BuildWebOptions {
  outDir: string;
  minify: boolean;
}

export interface BuildWebResult {
  ms: number;
  assets: Array<{ path: string; size: number }>;
}

function parseOutDirArg(argv: readonly string[]): string {
  const idx = argv.indexOf("--outDir");
  if (idx >= 0) {
    const value = argv[idx + 1];
    if (value && value.length > 0) {
      return resolve(ROOT, value);
    }
  }
  return resolve(ROOT, "dist");
}

function toWebPath(outDir: string, filePath: string): string {
  return `/${relative(outDir, filePath).split("\\").join("/")}`;
}

export async function buildWeb({ outDir, minify }: BuildWebOptions): Promise<BuildWebResult> {
  const startedAt = performance.now();
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await cp(resolve(ROOT, "public"), outDir, { recursive: true });

  const result = await Bun.build({
    entrypoints: [resolve(ROOT, "src/main.tsx")],
    outdir: outDir,
    target: "browser",
    minify,
    splitting: true,
    publicPath: "/",
    define: {
      "process.env.NODE_ENV": JSON.stringify(minify ? "production" : "development"),
    },
    naming: {
      entry: "assets/[name]-[hash].[ext]",
      chunk: "assets/[name]-[hash].[ext]",
      asset: "assets/[name]-[hash].[ext]",
    },
    external: [["/fonts", "*"].join("/")],
  });

  if (!result.success) {
    result.logs.forEach((log) => {
      console.error(log);
    });
    throw new Error("Bun.build failed");
  }

  const entryJs = result.outputs.find(
    (output) => output.kind === "entry-point" && output.path.endsWith(".js"),
  );
  if (!entryJs) {
    throw new Error("Missing entry-point JS output from Bun.build");
  }

  const cssFiles = result.outputs
    .filter((output) => output.path.endsWith(".css"))
    .map((output) => toWebPath(outDir, output.path))
    .sort((a, b) => a.localeCompare(b));

  const templateHtml = await Bun.file(resolve(ROOT, "index.html")).text();
  if (!templateHtml.includes(ENTRY_SCRIPT_TAG)) {
    throw new Error("index.html is missing the expected /src/main.tsx module script tag");
  }

  const cssTags = cssFiles
    .map((href) => `    <link rel="stylesheet" crossorigin href="${href}" />`)
    .join("\n");
  const entrySrc = toWebPath(outDir, entryJs.path);
  const builtHtml = templateHtml
    .replace("</head>", `${cssTags}\n  </head>`)
    .replace(ENTRY_SCRIPT_TAG, `<script type="module" crossorigin src="${entrySrc}"></script>`);

  await Bun.write(resolve(outDir, "index.html"), builtHtml);
  await verifyBuiltOutput(outDir, builtHtml, [entrySrc, ...cssFiles]);

  const assets = result.outputs
    .map((output) => ({
      path: relative(outDir, output.path).split("\\").join("/"),
      size: output.size,
    }))
    .sort((a, b) => a.path.localeCompare(b.path));

  return {
    ms: Math.round(performance.now() - startedAt),
    assets,
  };
}

if (import.meta.main) {
  const outDir = parseOutDirArg(Bun.argv.slice(2));
  const summary = await buildWeb({ outDir, minify: true });
  summary.assets.forEach((asset) => {
    const kb = (asset.size / 1024).toFixed(2).padStart(7);
    console.log(`${asset.path.padEnd(42)} ${kb} kB`);
  });
  console.log(`Built ${summary.assets.length} asset(s) with Bun in ${summary.ms}ms`);
}
