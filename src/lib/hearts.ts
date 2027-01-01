export const HEARTS_STORAGE_KEY = "prompt-atlas-hearts";

export function loadHearts(validSlugs: ReadonlySet<string>): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(HEARTS_STORAGE_KEY);
    if (!raw) return new Set();
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    const next = new Set<string>();
    parsed.forEach((entry) => {
      if (typeof entry === "string" && validSlugs.has(entry)) {
        next.add(entry);
      }
    });
    return next;
  } catch {
    return new Set();
  }
}

export function saveHearts(slugs: ReadonlySet<string>): void {
  if (typeof window === "undefined") return;
  try {
    const sorted = [...slugs].sort((a, b) => a.localeCompare(b));
    if (sorted.length === 0) {
      window.localStorage.removeItem(HEARTS_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(HEARTS_STORAGE_KEY, JSON.stringify(sorted));
  } catch {
    return;
  }
}
