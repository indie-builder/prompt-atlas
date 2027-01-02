export const BOOKMARKS_STORAGE_KEY = "prompt-atlas-bookmarks:v1";
export const HEARTS_STORAGE_KEY = "prompt-atlas-hearts";

function loadSlugSet(key: string, validSlugs: ReadonlySet<string>): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(key);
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

function saveSlugSet(key: string, slugs: ReadonlySet<string>): void {
  if (typeof window === "undefined") return;
  try {
    const sorted = [...slugs].sort((a, b) => a.localeCompare(b));
    if (sorted.length === 0) {
      window.localStorage.removeItem(key);
      return;
    }
    window.localStorage.setItem(key, JSON.stringify(sorted));
  } catch {
    return;
  }
}

export function loadBookmarks(validSlugs: ReadonlySet<string>): Set<string> {
  return loadSlugSet(BOOKMARKS_STORAGE_KEY, validSlugs);
}

export function saveBookmarks(slugs: ReadonlySet<string>): void {
  saveSlugSet(BOOKMARKS_STORAGE_KEY, slugs);
}

export function loadHearts(validSlugs: ReadonlySet<string>): Set<string> {
  return loadSlugSet(HEARTS_STORAGE_KEY, validSlugs);
}

export function saveHearts(slugs: ReadonlySet<string>): void {
  saveSlugSet(HEARTS_STORAGE_KEY, slugs);
}
