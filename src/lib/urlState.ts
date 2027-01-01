import { orderedDomains, orderedTriggers, promptBySlug, resolveAuthorHandle } from "./dataset";
import { DEFAULT_SORT, GUIDES_FILTER, isSortOrder, type SortOrder, type UiLang } from "./labels";
import { parseAllowlistedUrlVars } from "./variableMemory";

export type ThemeMode = "light" | "dark";
export type ViewMode = "grid" | "compact";

export const SINGLE_KEY_STORAGE_KEY = "prompt-atlas-single-key-shortcuts";
export const VIEW_MODE_STORAGE_KEY = "prompt-atlas-view-mode";

export const ALL_TRIGGER_OPTIONS: readonly string[] = ["all", ...orderedTriggers, GUIDES_FILTER];

export interface UrlState {
  trigger: string;
  domain: string;
  sort: SortOrder;
  author: string;
  query: string;
  view: ViewMode | null;
  slug: string | null;
  variant: number;
  urlVars: Record<string, string>;
}

function isValidTrigger(value: string | null): value is string {
  return value !== null && ALL_TRIGGER_OPTIONS.includes(value);
}

function isValidDomain(value: string | null): value is string {
  return value !== null && (value === "all" || orderedDomains.includes(value));
}

export function readStoredViewMode(): ViewMode {
  if (typeof window === "undefined") return "grid";
  try {
    return window.localStorage.getItem(VIEW_MODE_STORAGE_KEY) === "compact" ? "compact" : "grid";
  } catch {
    return "grid";
  }
}

export function readUrlState(): UrlState {
  if (typeof window === "undefined") {
    return {
      trigger: "all",
      domain: "all",
      sort: DEFAULT_SORT,
      author: "all",
      query: "",
      view: null,
      slug: null,
      variant: 0,
      urlVars: {},
    };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTrigger = params.get("trigger");
  const rawDomain = params.get("domain");
  const rawSort = params.get("sort");
  const rawQuery = (params.get("q") ?? "").trim();
  const rawView = params.get("view");
  const view: ViewMode | null =
    rawView === "compact" ? "compact" : rawView === "grid" ? "grid" : null;
  const resolvedAuthor = resolveAuthorHandle(params.get("author"));
  const queryPrompt = params.get("prompt");
  const hashPrompt = window.location.hash.startsWith("#")
    ? new URLSearchParams(window.location.hash.slice(1)).get("prompt")
    : null;
  const candidateSlug = queryPrompt ?? hashPrompt;
  const validItem = candidateSlug ? (promptBySlug.get(candidateSlug) ?? null) : null;
  const rawVariant = Number.parseInt(params.get("variant") ?? "0", 10);
  const variant = Number.isFinite(rawVariant) && rawVariant > 0 ? rawVariant : 0;
  const allowedVarNames = validItem ? validItem.variables.map((variable) => variable.name) : [];
  const urlVars = validItem ? parseAllowlistedUrlVars(params, allowedVarNames) : {};

  return {
    trigger: isValidTrigger(rawTrigger) ? rawTrigger : "all",
    domain: isValidDomain(rawDomain) ? rawDomain : "all",
    sort: isSortOrder(rawSort) ? rawSort : DEFAULT_SORT,
    author: resolvedAuthor ?? "all",
    query: rawQuery,
    view,
    slug: validItem ? validItem.slug : null,
    variant,
    urlVars,
  };
}

export function buildUrl(state: {
  trigger: string;
  domain: string;
  sort: SortOrder;
  author: string;
  query: string;
  view: ViewMode;
  slug: string | null;
}): string {
  const params = new URLSearchParams();
  if (state.trigger !== "all") params.set("trigger", state.trigger);
  if (state.domain !== "all") params.set("domain", state.domain);
  if (state.sort !== DEFAULT_SORT) params.set("sort", state.sort);
  if (state.author !== "all") params.set("author", state.author);
  if (state.query.length > 0) params.set("q", state.query);
  if (state.view === "compact") params.set("view", "compact");
  if (state.slug) params.set("prompt", state.slug);
  const query = params.toString();
  return query ? `${window.location.pathname}?${query}` : window.location.pathname;
}

export function readInitialTheme(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function readInitialLang(): UiLang {
  if (typeof document === "undefined") return "en";
  return document.documentElement.dataset.lang === "zh" ? "zh" : "en";
}

export function readInitialSingleKeyEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SINGLE_KEY_STORAGE_KEY) !== "false";
  } catch {
    return true;
  }
}

export function applyThemeToDocument(theme: ThemeMode): void {
  document.documentElement.dataset.theme = theme;
  const color = theme === "dark" ? "#181A1F" : "#F7F9FC";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta) => {
    meta.setAttribute("content", color);
  });
}

export function applyLangToDocument(lang: UiLang): void {
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  document.title = lang === "en" ? "Prompt Atlas" : "提示词图谱";
}
