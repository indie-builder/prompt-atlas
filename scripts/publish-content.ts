import { resolve } from "node:path";
import { parsePromptDataset } from "../src/types/prompt";

const PROJECT_ROOT = resolve(import.meta.dir, "..");
const VAULT_DIR = Bun.env.PROMPTS_VAULT_DIR
  ? resolve(Bun.env.PROMPTS_VAULT_DIR)
  : resolve(PROJECT_ROOT, "..", "prompts");

async function runStep(
  label: string,
  cmd: string[],
  envOverrides: Record<string, string> = {},
): Promise<string> {
  const proc = Bun.spawn(cmd, {
    cwd: PROJECT_ROOT,
    env: { ...Bun.env, ...envOverrides },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [stdout, stderr, exitCode] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  if (exitCode !== 0) {
    throw new Error(`${label} failed (exit ${exitCode}):\n${stderr || stdout}`);
  }
  return stdout;
}

async function readSlugMap(jsonPath: string): Promise<Map<string, string>> {
  const file = Bun.file(jsonPath);
  if (!(await file.exists())) return new Map();
  const parsed = parsePromptDataset(JSON.parse(await file.text()));
  return new Map(parsed.items.map((item) => [item.slug, JSON.stringify(item)]));
}

async function main(): Promise<void> {
  const dataPath = resolve(PROJECT_ROOT, "src/data/prompts.json");
  const beforeMap = await readSlugMap(dataPath);

  const lintOut = await runStep("vault-lint", ["vault-lint", VAULT_DIR, "--strict", "--json"]);
  const lintJson: unknown = JSON.parse(lintOut);
  if (
    typeof lintJson !== "object" ||
    lintJson === null ||
    !("strict_passed" in lintJson) ||
    lintJson.strict_passed !== true
  ) {
    throw new Error(`vault-lint strict check did not pass:\n${lintOut}`);
  }
  console.log("1/4 vault-lint --strict passed");

  const buildContentOut = await runStep("build-content", ["bun", "scripts/build-content.ts"]);
  console.log(`2/4 ${buildContentOut.trim()}`);

  await runStep("check", ["bun", "run", "check"]);
  console.log("3/4 bun run check passed");

  await runStep("isolated build", ["bun", "run", "build"], {
    PROMPTS_VAULT_DIR: "/nonexistent",
  });
  console.log("4/4 isolated production build passed");

  const afterMap = await readSlugMap(dataPath);
  const added = [...afterMap.keys()].filter((slug) => !beforeMap.has(slug));
  const removed = [...beforeMap.keys()].filter((slug) => !afterMap.has(slug));
  const updated = [...afterMap.entries()]
    .filter(([slug, payload]) => {
      const prev = beforeMap.get(slug);
      return prev !== undefined && prev !== payload;
    })
    .map(([slug]) => slug);

  console.log(
    JSON.stringify(
      {
        total: afterMap.size,
        added,
        updated,
        removed,
      },
      null,
      2,
    ),
  );

  const diffStat = await runStep("git diff --stat", ["git", "diff", "--stat"]);
  console.log(diffStat.trim() || "Working tree clean.");
}

await main();
