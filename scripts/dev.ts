import { watch } from "node:fs";
import { resolve } from "node:path";
import { buildWeb } from "./build";

const ROOT = resolve(import.meta.dir, "..");
const ARGS = Bun.argv.slice(2);
const IS_PREVIEW = ARGS.includes("--preview");
const HOST = "127.0.0.1";
const PORT = IS_PREVIEW ? 4173 : 5173;
const SERVE_DIR = IS_PREVIEW ? resolve(ROOT, "dist") : "/tmp/prompts-web-bun-dev";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function readCspHeader(): Promise<string | null> {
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
        return header.value;
      }
    }
  }
  return null;
}

function safeResolve(baseDir: string, pathname: string): string | null {
  const decoded = decodeURIComponent(pathname).replace(/^\/+/, "");
  const candidate = resolve(baseDir, decoded);
  if (candidate !== baseDir && !candidate.startsWith(`${baseDir}/`)) {
    return null;
  }
  return candidate;
}

if (!IS_PREVIEW) {
  const initial = await buildWeb({ outDir: SERVE_DIR, minify: false });
  console.log(`Dev build ready in ${initial.ms}ms`);

  let rebuildTimer: ReturnType<typeof setTimeout> | null = null;
  let rebuilding = false;
  let queued = false;

  const triggerRebuild = () => {
    if (rebuildTimer !== null) clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(async () => {
      rebuildTimer = null;
      if (rebuilding) {
        queued = true;
        return;
      }
      rebuilding = true;
      try {
        const res = await buildWeb({ outDir: SERVE_DIR, minify: false });
        console.log(`Rebuilt in ${res.ms}ms`);
      } catch (err) {
        console.error(err);
      } finally {
        rebuilding = false;
        if (queued) {
          queued = false;
          triggerRebuild();
        }
      }
    }, 60);
  };

  watch(resolve(ROOT, "src"), { recursive: true }, triggerRebuild);
  watch(resolve(ROOT, "public"), { recursive: true }, triggerRebuild);
  watch(resolve(ROOT, "index.html"), triggerRebuild);
}

const cspHeader = IS_PREVIEW ? await readCspHeader() : null;

const server = Bun.serve({
  hostname: HOST,
  port: PORT,
  async fetch(request) {
    const url = new URL(request.url);
    const pathname = url.pathname === "/" ? "/index.html" : url.pathname;
    const candidate = safeResolve(SERVE_DIR, pathname);
    const headers = new Headers();
    if (cspHeader) {
      headers.set("Content-Security-Policy", cspHeader);
    }

    if (candidate) {
      const file = Bun.file(candidate);
      if (await file.exists()) {
        const isAsset = pathname.startsWith("/assets/") || pathname.startsWith("/fonts/");
        headers.set(
          "Cache-Control",
          IS_PREVIEW && isAsset ? "public, max-age=31536000, immutable" : "no-store",
        );
        return new Response(file, { headers });
      }
    }

    const fallback = Bun.file(resolve(SERVE_DIR, "index.html"));
    headers.set("Cache-Control", "no-store");
    return new Response(fallback, { headers });
  },
});

console.log(`${IS_PREVIEW ? "Preview" : "Dev"} server running at http://${HOST}:${server.port}/`);
