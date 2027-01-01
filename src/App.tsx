import { Moon, Search, Sun } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Toaster, toast } from "sonner";
import { AsciiAtmosphere } from "./components/AsciiAtmosphere";
import { AuthorDirectory, AuthorSpotlight } from "./components/AuthorDirectory";
import { FilterBar } from "./components/FilterBar";
import { MastheadScrollNav } from "./components/MastheadScrollNav";
import { PixelWalkerSprite } from "./components/PixelWalkerSprite";
import { PixelWalkerStage } from "./components/PixelWalkerStage";
import { PromptCard } from "./components/PromptCard";
import { PromptCompactRow } from "./components/PromptCompactRow";
import type { ReaderNavDirection } from "./components/PromptReader";
import { BOOKMARKS_STORAGE_KEY, loadBookmarks, saveBookmarks } from "./lib/bookmarks";
import { copyText } from "./lib/clipboard";
import {
  authorByHandle,
  dataset,
  filterPrompts,
  getCachedPromptDetails,
  getOrderedDomains,
  loadPromptDetails,
  mergePromptDetail,
  orderedAuthors,
  promptBySlug,
  resolveAuthorHandle,
  searchPrompts,
  sortPrompts,
} from "./lib/dataset";
import { formatCopyToastMessage, pickLuckySlug, type SlashCommandId } from "./lib/easterEggs";
import {
  DEFAULT_SORT,
  formatDomainLabel,
  formatTriggerLabel,
  GUIDES_FILTER,
  getItemTitle,
  type SortOrder,
  type UiLang,
} from "./lib/labels";
import {
  applyLangToDocument,
  applyThemeToDocument,
  buildUrl,
  readInitialLang,
  readInitialSingleKeyEnabled,
  readInitialTheme,
  readStoredViewMode,
  readUrlState,
  SINGLE_KEY_STORAGE_KEY,
  type ThemeMode,
  VIEW_MODE_STORAGE_KEY,
  type ViewMode,
} from "./lib/urlState";
import type { PromptDetailsMap } from "./types/prompt";

let readerChunkPromise: Promise<{
  default: typeof import("./components/PromptReader").PromptReader;
}> | null = null;

function loadPromptReader() {
  if (!readerChunkPromise) {
    readerChunkPromise = import("./components/PromptReader").then((mod) => ({
      default: mod.PromptReader,
    }));
  }
  return readerChunkPromise;
}

let paletteChunkPromise: Promise<{
  default: typeof import("./components/CommandPalette").CommandPalette;
}> | null = null;

function loadCommandPalette() {
  if (!paletteChunkPromise) {
    paletteChunkPromise = import("./components/CommandPalette").then((mod) => ({
      default: mod.CommandPalette,
    }));
  }
  return paletteChunkPromise;
}

let shortcutHelpChunkPromise: Promise<{
  default: typeof import("./components/ShortcutHelpDialog").ShortcutHelpDialog;
}> | null = null;

function loadShortcutHelp() {
  if (!shortcutHelpChunkPromise) {
    shortcutHelpChunkPromise = import("./components/ShortcutHelpDialog").then((mod) => ({
      default: mod.ShortcutHelpDialog,
    }));
  }
  return shortcutHelpChunkPromise;
}

const LazyPromptReader = lazy(loadPromptReader);
const LazyCommandPalette = lazy(loadCommandPalette);
const LazyShortcutHelpDialog = lazy(loadShortcutHelp);

function preloadReader() {
  void loadPromptReader();
  void loadPromptDetails();
}

function preloadPalette() {
  void loadCommandPalette();
}

const VALID_SLUG_SET = new Set<string>(dataset.items.map((item) => item.slug));
const TOP_CREATOR_PREVIEW = orderedAuthors.slice(0, 3);

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable;
}

export function App() {
  const initialUrl = useMemo(() => readUrlState(), []);
  const [activeTrigger, setActiveTrigger] = useState<string>(initialUrl.trigger);
  const [activeDomain, setActiveDomain] = useState<string>(initialUrl.domain);
  const [activeSort, setActiveSort] = useState<SortOrder>(initialUrl.sort);
  const [activeAuthor, setActiveAuthor] = useState<string>(initialUrl.author);
  const [activeQuery, setActiveQuery] = useState<string>(initialUrl.query);
  const [viewMode, setViewMode] = useState<ViewMode>(() => initialUrl.view ?? readStoredViewMode());
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [activeSlug, setActiveSlug] = useState<string | null>(initialUrl.slug);
  const [readerNavDirection, setReaderNavDirection] = useState<ReaderNavDirection>(null);
  const [readerInitialVariant, setReaderInitialVariant] = useState<number>(initialUrl.variant);
  const [readerInitialUrlVars, setReaderInitialUrlVars] = useState<Record<string, string>>(
    initialUrl.urlVars,
  );
  const [readerActivated, setReaderActivated] = useState<boolean>(initialUrl.slug !== null);
  const [detailsMap, setDetailsMap] = useState<PromptDetailsMap | null>(() =>
    getCachedPromptDetails(),
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [singleKeyEnabled, setSingleKeyEnabled] = useState<boolean>(() =>
    readInitialSingleKeyEnabled(),
  );
  const [savedSlugs, setSavedSlugs] = useState<Set<string>>(() => loadBookmarks(VALID_SLUG_SET));
  const [savedOnly, setSavedOnly] = useState(false);
  const [scrolled, setScrolled] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.scrollY > 12 : false,
  );
  const [scrolledPastFilters, setScrolledPastFilters] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());
  const [uiLang, setUiLang] = useState<UiLang>(() => readInitialLang());
  const [overdrive, setOverdrive] = useState(false);
  const [walkerPatrol, setWalkerPatrol] = useState(false);
  const [animateInitialCards, setAnimateInitialCards] = useState(true);

  const pageShellRef = useRef<HTMLDivElement | null>(null);
  const filterSentinelRef = useRef<HTMLDivElement | null>(null);
  const resultsAnchorRef = useRef<HTMLDivElement | null>(null);
  const savedSlugsRef = useRef<Set<string>>(savedSlugs);
  const savedOnlyRef = useRef<boolean>(savedOnly);
  const readerReturnFocusRef = useRef<HTMLElement | null>(null);
  const paletteReturnFocusRef = useRef<HTMLElement | null>(null);
  const shortcutReturnFocusRef = useRef<HTMLElement | null>(null);
  const brandClickTimesRef = useRef<number[]>([]);
  const lastLuckySlugRef = useRef<string | null>(null);

  const scopedBaseItems = useMemo(() => {
    const searched =
      activeQuery.length > 0 ? searchPrompts(dataset.items, activeQuery, uiLang) : dataset.items;
    const byAuthor =
      activeAuthor === "all" ? searched : filterPrompts(searched, "all", "all", activeAuthor);
    return savedOnly ? byAuthor.filter((item) => savedSlugs.has(item.slug)) : byAuthor;
  }, [activeQuery, activeAuthor, uiLang, savedOnly, savedSlugs]);

  const filteredItems = useMemo(() => {
    const matched = filterPrompts(scopedBaseItems, activeTrigger, activeDomain);
    return sortPrompts(matched, activeSort, uiLang);
  }, [scopedBaseItems, activeTrigger, activeDomain, activeSort, uiLang]);

  const domainIntersection = useMemo(() => {
    const forDomains = filterPrompts(scopedBaseItems, activeTrigger, "all");
    const counts = new Map<string, number>();
    forDomains.forEach((item) => {
      item.domains.forEach((domain) => {
        counts.set(domain, (counts.get(domain) ?? 0) + 1);
      });
    });
    return { counts, total: forDomains.length };
  }, [scopedBaseItems, activeTrigger]);

  const triggerCounts = useMemo(() => {
    const forTriggers = filterPrompts(scopedBaseItems, "all", activeDomain);
    const counts = new Map<string, number>();
    counts.set("all", forTriggers.length);
    let guidesCount = 0;
    forTriggers.forEach((item) => {
      if (item.promptBlocks.length === 0) {
        guidesCount += 1;
      }
      item.triggers.forEach((trigger) => {
        counts.set(trigger, (counts.get(trigger) ?? 0) + 1);
      });
    });
    counts.set(GUIDES_FILTER, guidesCount);
    return counts;
  }, [scopedBaseItems, activeDomain]);

  const sortedDomains = useMemo(() => getOrderedDomains(uiLang), [uiLang]);
  const activeAuthorProfile =
    activeAuthor !== "all" ? (authorByHandle.get(activeAuthor) ?? null) : null;
  const activeIndexItem = activeSlug ? (promptBySlug.get(activeSlug) ?? null) : null;
  const activeItem = useMemo(
    () =>
      activeIndexItem
        ? mergePromptDetail(activeIndexItem, detailsMap?.[activeIndexItem.slug] ?? null)
        : null,
    [activeIndexItem, detailsMap],
  );
  const activeItemIndex = useMemo(
    () => (activeSlug ? filteredItems.findIndex((entry) => entry.slug === activeSlug) : -1),
    [filteredItems, activeSlug],
  );
  const isModalOpen = activeItem !== null || paletteOpen || shortcutHelpOpen;
  const hasActiveFilters =
    activeTrigger !== "all" ||
    activeDomain !== "all" ||
    activeSort !== DEFAULT_SORT ||
    activeAuthor !== "all" ||
    activeQuery.length > 0 ||
    savedOnly;

  useEffect(() => {
    if (initialUrl.slug !== null) {
      preloadReader();
    }
  }, [initialUrl.slug]);

  useEffect(() => {
    if (!readerActivated || detailsMap !== null) return;
    let cancelled = false;
    void loadPromptDetails().then((loaded) => {
      if (!cancelled) {
        setDetailsMap(loaded);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [readerActivated, detailsMap]);

  useEffect(() => {
    const shell = pageShellRef.current;
    if (!shell) return;
    shell.inert = isModalOpen;
    return () => {
      shell.inert = false;
    };
  }, [isModalOpen]);

  useEffect(() => {
    savedSlugsRef.current = savedSlugs;
  }, [savedSlugs]);

  useEffect(() => {
    savedOnlyRef.current = savedOnly;
  }, [savedOnly]);

  useEffect(() => {
    function handleWindowScroll() {
      const next = window.scrollY > 12;
      setScrolled((prev) => (prev === next ? prev : next));
    }
    handleWindowScroll();
    window.addEventListener("scroll", handleWindowScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleWindowScroll);
  }, []);

  useEffect(() => {
    const sentinel = filterSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const past = !entry.isIntersecting && entry.boundingClientRect.top < 72;
        setScrolledPastFilters((prev) => (prev === past ? prev : past));
      },
      { rootMargin: "-68px 0px 0px 0px", threshold: 0 },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAnimateInitialCards(false);
    }, 460);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    function handleStorage(event: StorageEvent) {
      if (event.key === BOOKMARKS_STORAGE_KEY || event.key === null) {
        const nextSaved = loadBookmarks(VALID_SLUG_SET);
        setSavedSlugs(nextSaved);
        if (nextSaved.size === 0) {
          setSavedOnly(false);
        }
      }
      if (event.key === SINGLE_KEY_STORAGE_KEY || event.key === null) {
        setSingleKeyEnabled(readInitialSingleKeyEnabled());
      }
      if (event.key === VIEW_MODE_STORAGE_KEY || event.key === null) {
        setViewMode(readStoredViewMode());
      }
    }
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  useEffect(() => {
    function handlePopState() {
      const next = readUrlState();
      setActiveTrigger(next.trigger);
      setActiveDomain(next.domain);
      setActiveSort(next.sort);
      setActiveAuthor(next.author);
      setActiveQuery(next.query);
      if (next.view !== null) {
        setViewMode(next.view);
      }
      setReaderNavDirection(null);
      setActiveSlug(next.slug);
      setReaderInitialVariant(next.variant);
      setReaderInitialUrlVars(next.urlVars);
      if (next.slug !== null) {
        setReaderActivated(true);
        preloadReader();
      }
      setAnimateInitialCards(false);
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const openPalette = useCallback((returnFocusEl: HTMLElement | null) => {
    preloadPalette();
    paletteReturnFocusRef.current = returnFocusEl;
    setPaletteOpen(true);
  }, []);

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    const target = paletteReturnFocusRef.current;
    paletteReturnFocusRef.current = null;
    if (target?.isConnected) {
      window.requestAnimationFrame(() => target.focus());
    }
  }, []);

  const openShortcutHelp = useCallback((returnFocusEl: HTMLElement | null) => {
    void loadShortcutHelp();
    shortcutReturnFocusRef.current = returnFocusEl;
    setShortcutHelpOpen(true);
  }, []);

  const closeShortcutHelp = useCallback(() => {
    setShortcutHelpOpen(false);
    const target = shortcutReturnFocusRef.current;
    shortcutReturnFocusRef.current = null;
    if (target?.isConnected) {
      window.requestAnimationFrame(() => target.focus());
    }
  }, []);

  const handleToggleSingleKey = useCallback((next: boolean) => {
    setSingleKeyEnabled(next);
    try {
      window.localStorage.setItem(SINGLE_KEY_STORAGE_KEY, next ? "true" : "false");
    } catch {
      return;
    }
  }, []);

  const restoreBookmark = useCallback((slug: string, restoreSavedOnly: boolean) => {
    if (!VALID_SLUG_SET.has(slug)) return;
    const next = new Set(savedSlugsRef.current);
    next.add(slug);
    savedSlugsRef.current = next;
    setSavedSlugs(next);
    saveBookmarks(next);
    if (restoreSavedOnly) {
      savedOnlyRef.current = true;
      setSavedOnly(true);
    }
  }, []);

  const handleToggleBookmark = useCallback(
    (slug: string) => {
      if (!VALID_SLUG_SET.has(slug)) return;
      const wasSaved = savedSlugsRef.current.has(slug);
      const wasViewingSavedOnly = savedOnlyRef.current;
      const next = new Set(savedSlugsRef.current);
      if (wasSaved) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      savedSlugsRef.current = next;
      setSavedSlugs(next);
      saveBookmarks(next);
      const exitedSavedOnly = wasViewingSavedOnly && next.size === 0;
      if (exitedSavedOnly) {
        savedOnlyRef.current = false;
        setSavedOnly(false);
      }
      if (wasSaved) {
        toast(uiLang === "en" ? "Removed from saved" : "已取消收藏", {
          id: "bookmark-undo",
          duration: 4000,
          action: {
            label: uiLang === "en" ? "Undo" : "撤销",
            onClick: () => restoreBookmark(slug, exitedSavedOnly),
          },
        });
      } else {
        toast.success(uiLang === "en" ? "Saved to bookmarks" : "已加入本地收藏", {
          id: "bookmark-toggle",
        });
      }
    },
    [uiLang, restoreBookmark],
  );

  const setOverdriveWithToast = useCallback(
    (next: boolean) => {
      setOverdrive(next);
      toast(
        next
          ? uiLang === "en"
            ? "Wake up, Builder. Click >_ again to calm the rain"
            : "Wake up, Builder. 再点一次 >_ 恢复平静"
          : uiLang === "en"
            ? "Rain calmed down"
            : "数字雨已恢复平静",
        { id: "easter-matrix" },
      );
    },
    [uiLang],
  );

  useEffect(() => {
    function handleGlobalKeyDown(event: KeyboardEvent) {
      if (event.isComposing || event.defaultPrevented) return;
      if (event.key === "Escape" && !isModalOpen && overdrive) {
        event.preventDefault();
        setOverdriveWithToast(false);
        return;
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (shortcutHelpOpen) {
          setShortcutHelpOpen(false);
        }
        if (paletteOpen) {
          closePalette();
        } else {
          const active =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          openPalette(active);
        }
        return;
      }

      if (
        !singleKeyEnabled ||
        isModalOpen ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        isEditableElement(event.target)
      ) {
        return;
      }

      if (event.key === "/") {
        event.preventDefault();
        const active =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        openPalette(active);
        return;
      }

      if (event.key === "?" && !event.repeat) {
        event.preventDefault();
        const active =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        openShortcutHelp(active);
        return;
      }

      if (event.shiftKey) return;

      const lower = event.key.toLowerCase();
      if (lower === "j" || lower === "k") {
        const triggers = Array.from(
          document.querySelectorAll<HTMLButtonElement>(".prompt-entry .card-open-trigger"),
        );
        if (triggers.length === 0) return;
        event.preventDefault();
        const activeTriggerBtn =
          document.activeElement instanceof HTMLButtonElement &&
          document.activeElement.classList.contains("card-open-trigger")
            ? document.activeElement
            : null;
        const currentIdx = activeTriggerBtn ? triggers.indexOf(activeTriggerBtn) : -1;
        const nextIdx =
          lower === "j"
            ? currentIdx < 0
              ? 0
              : Math.min(triggers.length - 1, currentIdx + 1)
            : currentIdx < 0
              ? triggers.length - 1
              : Math.max(0, currentIdx - 1);
        const targetBtn = triggers[nextIdx];
        if (targetBtn) {
          targetBtn.focus();
          targetBtn.scrollIntoView({ block: "nearest" });
        }
        return;
      }

      if (lower === "c" && !event.repeat) {
        const activeEl = document.activeElement;
        if (!(activeEl instanceof HTMLElement)) return;
        const focusedCard = activeEl.closest<HTMLElement>(".prompt-entry");
        if (!focusedCard) return;
        event.preventDefault();
        const quickCopyBtn = focusedCard.querySelector<HTMLButtonElement>(".card-quick-copy");
        if (quickCopyBtn) {
          quickCopyBtn.click();
          return;
        }
        const slug = focusedCard.dataset.cardSlug;
        const focusedItem = slug ? promptBySlug.get(slug) : undefined;
        if (!focusedItem) return;
        void loadPromptDetails()
          .then((loaded) =>
            copyText(
              loaded[focusedItem.slug]?.bodyMarkdown ??
                focusedItem.guideExcerpt ??
                focusedItem.description,
            ),
          )
          .then((ok) => {
            if (ok) {
              const baseMsg = uiLang === "en" ? "Markdown copied" : "已复制 Markdown";
              toast.success(formatCopyToastMessage(focusedItem.slug, baseMsg, uiLang), {
                id: "copy-prompt",
              });
            } else {
              toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
                id: "copy-error",
              });
            }
          });
      }
    }
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [
    isModalOpen,
    paletteOpen,
    shortcutHelpOpen,
    singleKeyEnabled,
    overdrive,
    uiLang,
    openPalette,
    closePalette,
    openShortcutHelp,
    setOverdriveWithToast,
  ]);

  const updateFilters = useCallback(
    (
      nextTrigger: string,
      nextDomain: string,
      nextSort: SortOrder = activeSort,
      nextAuthor: string = activeAuthor,
      nextQuery: string = activeQuery,
      nextView: ViewMode = viewMode,
    ) => {
      setAnimateInitialCards(false);
      setActiveTrigger(nextTrigger);
      setActiveDomain(nextDomain);
      setActiveSort(nextSort);
      setActiveAuthor(nextAuthor);
      setActiveQuery(nextQuery);
      setViewMode(nextView);
      window.history.replaceState(
        null,
        "",
        buildUrl({
          trigger: nextTrigger,
          domain: nextDomain,
          sort: nextSort,
          author: nextAuthor,
          query: nextQuery,
          view: nextView,
          slug: activeSlug,
        }),
      );
    },
    [activeSort, activeAuthor, activeQuery, viewMode, activeSlug],
  );

  const handleResetFilters = useCallback(() => {
    setSavedOnly(false);
    setDirectoryOpen(false);
    updateFilters("all", "all", DEFAULT_SORT, "all", "", viewMode);
  }, [viewMode, updateFilters]);

  const handleChangeViewMode = useCallback(
    (nextView: ViewMode) => {
      updateFilters(activeTrigger, activeDomain, activeSort, activeAuthor, activeQuery, nextView);
      try {
        window.localStorage.setItem(VIEW_MODE_STORAGE_KEY, nextView);
      } catch {
        return;
      }
    },
    [activeTrigger, activeDomain, activeSort, activeAuthor, activeQuery, updateFilters],
  );

  const handleCommitQuery = useCallback(
    (rawQuery: string) => {
      const cleaned = rawQuery.trim();
      setPaletteOpen(false);
      setSavedOnly(false);
      setDirectoryOpen(false);
      updateFilters("all", "all", activeSort, "all", cleaned, viewMode);
      const target = paletteReturnFocusRef.current;
      paletteReturnFocusRef.current = null;
      if (target?.isConnected) {
        window.requestAnimationFrame(() => target.focus());
      }
    },
    [activeSort, viewMode, updateFilters],
  );

  const handleSelectAuthor = useCallback(
    (rawHandle: string) => {
      const nextAuthor = rawHandle === "all" ? "all" : (resolveAuthorHandle(rawHandle) ?? "all");
      setDirectoryOpen(false);
      updateFilters(activeTrigger, activeDomain, activeSort, nextAuthor, activeQuery, viewMode);
      if (nextAuthor !== "all" && window.scrollY > 240) {
        const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      }
    },
    [activeTrigger, activeDomain, activeSort, activeQuery, viewMode, updateFilters],
  );

  const handleSelectAuthorFromReader = useCallback(
    (rawHandle: string) => {
      const nextAuthor = resolveAuthorHandle(rawHandle) ?? "all";
      setActiveSlug(null);
      setReaderNavDirection(null);
      setReaderInitialVariant(0);
      setReaderInitialUrlVars({});
      setDirectoryOpen(false);
      setAnimateInitialCards(false);
      setActiveAuthor(nextAuthor);
      window.history.pushState(
        null,
        "",
        buildUrl({
          trigger: activeTrigger,
          domain: activeDomain,
          sort: activeSort,
          author: nextAuthor,
          query: activeQuery,
          view: viewMode,
          slug: null,
        }),
      );
      if (window.scrollY > 180) {
        window.scrollTo({ top: 0, behavior: "auto" });
      }
    },
    [activeTrigger, activeDomain, activeSort, activeQuery, viewMode],
  );

  const scrollToResults = useCallback(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const anchor = resultsAnchorRef.current;
    if (!anchor) {
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
      return;
    }
    const targetTop = Math.max(0, window.scrollY + anchor.getBoundingClientRect().top - 76);
    window.scrollTo({ top: targetTop, behavior: reduced ? "auto" : "smooth" });
  }, []);

  const handleSelectTriggerFromMasthead = useCallback(
    (nextTrigger: string) => {
      updateFilters(nextTrigger, activeDomain);
      window.requestAnimationFrame(scrollToResults);
    },
    [activeDomain, updateFilters, scrollToResults],
  );

  const handleSelectAuthorFromMasthead = useCallback(
    (rawHandle: string) => {
      const nextAuthor = rawHandle === "all" ? "all" : (resolveAuthorHandle(rawHandle) ?? "all");
      setDirectoryOpen(false);
      updateFilters(activeTrigger, activeDomain, activeSort, nextAuthor, activeQuery, viewMode);
      window.requestAnimationFrame(scrollToResults);
    },
    [
      activeTrigger,
      activeDomain,
      activeSort,
      activeQuery,
      viewMode,
      updateFilters,
      scrollToResults,
    ],
  );

  function handleBrandClick() {
    if (overdrive) {
      brandClickTimesRef.current = [];
      setOverdriveWithToast(false);
      return;
    }
    if (scrolledPastFilters) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
    } else {
      handleResetFilters();
    }
    const now = performance.now();
    const recent = brandClickTimesRef.current.filter((stamp) => now - stamp <= 1800);
    recent.push(now);
    if (recent.length >= 5) {
      brandClickTimesRef.current = [];
      setOverdriveWithToast(true);
    } else {
      brandClickTimesRef.current = recent;
    }
  }

  const handleOpenPrompt = useCallback(
    (slug: string, triggerEl: HTMLElement | null) => {
      if (!promptBySlug.has(slug)) return;
      preloadReader();
      setReaderActivated(true);
      setReaderNavDirection(null);
      setReaderInitialVariant(0);
      setReaderInitialUrlVars({});
      if (triggerEl) {
        readerReturnFocusRef.current = triggerEl;
      }
      setActiveSlug(slug);
      window.history.pushState(
        null,
        "",
        buildUrl({
          trigger: activeTrigger,
          domain: activeDomain,
          sort: activeSort,
          author: activeAuthor,
          query: activeQuery,
          view: viewMode,
          slug,
        }),
      );
    },
    [activeTrigger, activeDomain, activeSort, activeAuthor, activeQuery, viewMode],
  );

  const handleCloseReader = useCallback(() => {
    setActiveSlug(null);
    setReaderNavDirection(null);
    setReaderInitialVariant(0);
    setReaderInitialUrlVars({});
    window.history.pushState(
      null,
      "",
      buildUrl({
        trigger: activeTrigger,
        domain: activeDomain,
        sort: activeSort,
        author: activeAuthor,
        query: activeQuery,
        view: viewMode,
        slug: null,
      }),
    );
    const target = readerReturnFocusRef.current;
    readerReturnFocusRef.current = null;
    if (target?.isConnected) {
      window.requestAnimationFrame(() => target.focus());
    }
  }, [activeTrigger, activeDomain, activeSort, activeAuthor, activeQuery, viewMode]);

  const handleSelectFromReader = useCallback(
    (slug: string) => {
      if (!promptBySlug.has(slug)) return;
      setReaderNavDirection(null);
      setReaderInitialVariant(0);
      setReaderInitialUrlVars({});
      setActiveSlug(slug);
      window.history.pushState(
        null,
        "",
        buildUrl({
          trigger: activeTrigger,
          domain: activeDomain,
          sort: activeSort,
          author: activeAuthor,
          query: activeQuery,
          view: viewMode,
          slug,
        }),
      );
    },
    [activeTrigger, activeDomain, activeSort, activeAuthor, activeQuery, viewMode],
  );

  const handleStepReader = useCallback(
    (direction: "prev" | "next") => {
      if (activeItemIndex < 0) return;
      const nextIdx = direction === "next" ? activeItemIndex + 1 : activeItemIndex - 1;
      const target = filteredItems[nextIdx];
      if (!target) return;
      setReaderNavDirection(direction);
      setReaderInitialVariant(0);
      setReaderInitialUrlVars({});
      setActiveSlug(target.slug);
      window.history.replaceState(
        null,
        "",
        buildUrl({
          trigger: activeTrigger,
          domain: activeDomain,
          sort: activeSort,
          author: activeAuthor,
          query: activeQuery,
          view: viewMode,
          slug: target.slug,
        }),
      );
    },
    [
      activeItemIndex,
      filteredItems,
      activeTrigger,
      activeDomain,
      activeSort,
      activeAuthor,
      activeQuery,
      viewMode,
    ],
  );

  const handleSelectFromPalette = useCallback(
    (slug: string) => {
      setPaletteOpen(false);
      if (!promptBySlug.has(slug)) return;
      preloadReader();
      setReaderActivated(true);
      setReaderNavDirection(null);
      setReaderInitialVariant(0);
      setReaderInitialUrlVars({});
      readerReturnFocusRef.current = paletteReturnFocusRef.current;
      paletteReturnFocusRef.current = null;
      setActiveSlug(slug);
      window.history.pushState(
        null,
        "",
        buildUrl({
          trigger: activeTrigger,
          domain: activeDomain,
          sort: activeSort,
          author: activeAuthor,
          query: activeQuery,
          view: viewMode,
          slug,
        }),
      );
    },
    [activeTrigger, activeDomain, activeSort, activeAuthor, activeQuery, viewMode],
  );

  const handleToggleTheme = useCallback(() => {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyThemeToDocument(next);
    try {
      window.localStorage.setItem("prompt-atlas-theme", next);
    } catch {
      return;
    }
  }, [theme]);

  const handleToggleLang = useCallback(() => {
    const next: UiLang = uiLang === "zh" ? "en" : "zh";
    setUiLang(next);
    applyLangToDocument(next);
    try {
      window.localStorage.setItem("prompt-atlas-lang", next);
    } catch {
      return;
    }
  }, [uiLang]);

  const handleSlashCommand = useCallback(
    (commandId: SlashCommandId) => {
      setPaletteOpen(false);
      if (commandId === "lucky") {
        const pickedSlug = pickLuckySlug(
          dataset.items.map((entry) => entry.slug),
          lastLuckySlugRef.current,
        );
        if (!pickedSlug) return;
        const pickedItem = promptBySlug.get(pickedSlug);
        if (!pickedItem) return;
        lastLuckySlugRef.current = pickedSlug;
        preloadReader();
        setReaderActivated(true);
        setReaderNavDirection(null);
        setReaderInitialVariant(0);
        setReaderInitialUrlVars({});
        readerReturnFocusRef.current = paletteReturnFocusRef.current;
        paletteReturnFocusRef.current = null;
        setActiveSlug(pickedSlug);
        window.history.pushState(
          null,
          "",
          buildUrl({
            trigger: activeTrigger,
            domain: activeDomain,
            sort: activeSort,
            author: activeAuthor,
            query: activeQuery,
            view: viewMode,
            slug: pickedSlug,
          }),
        );
        const title = getItemTitle(pickedItem, uiLang);
        toast(uiLang === "en" ? `Lucky draw: ${title}` : `今日灵感抽签：${title}`, {
          id: "easter-lucky",
        });
        return;
      }
      if (commandId === "matrix") {
        setOverdriveWithToast(!overdrive);
        return;
      }
      if (commandId === "walker") {
        const next = !walkerPatrol;
        setWalkerPatrol(next);
        toast(
          next
            ? uiLang === "en"
              ? "Pixel walker is out for a stroll"
              : "方块小人已上线巡逻"
            : uiLang === "en"
              ? "Pixel walker went back backstage"
              : "方块小人已躲回幕后",
          { id: "easter-walker" },
        );
        return;
      }
      if (commandId === "poteto") {
        const targetSlug = "high-conviction-decision-audit";
        if (promptBySlug.has(targetSlug)) {
          preloadReader();
          setReaderActivated(true);
          setReaderNavDirection(null);
          setReaderInitialVariant(0);
          setReaderInitialUrlVars({});
          readerReturnFocusRef.current = paletteReturnFocusRef.current;
          paletteReturnFocusRef.current = null;
          setActiveSlug(targetSlug);
          window.history.pushState(
            null,
            "",
            buildUrl({
              trigger: activeTrigger,
              domain: activeDomain,
              sort: activeSort,
              author: activeAuthor,
              query: activeQuery,
              view: viewMode,
              slug: targetSlug,
            }),
          );
        }
        toast(
          uiLang === "en"
            ? "Are you 100% sure? Would you bet your life on this call?"
            : "你对自己的决定真有十足把握吗？",
          { id: "easter-poteto" },
        );
        return;
      }
      if (commandId === "theme") {
        handleToggleTheme();
        return;
      }
      if (commandId === "lang") {
        handleToggleLang();
        return;
      }
      if (commandId === "shortcuts") {
        openShortcutHelp(paletteReturnFocusRef.current);
      }
    },
    [
      activeTrigger,
      activeDomain,
      activeSort,
      activeAuthor,
      activeQuery,
      viewMode,
      uiLang,
      overdrive,
      walkerPatrol,
      setOverdriveWithToast,
      handleToggleTheme,
      handleToggleLang,
      openShortcutHelp,
    ],
  );

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (activeQuery.length > 0) {
      parts.push(uiLang === "en" ? `Search: ${activeQuery}` : `搜索：${activeQuery}`);
    }
    if (savedOnly) {
      parts.push(uiLang === "en" ? "Saved" : "已收藏");
    }
    if (activeAuthor !== "all") {
      parts.push(`@${activeAuthor}`);
    }
    if (activeTrigger !== "all") {
      parts.push(formatTriggerLabel(activeTrigger, uiLang));
    }
    if (activeDomain !== "all") {
      parts.push(formatDomainLabel(activeDomain, uiLang));
    }
    return parts.join(" / ");
  }, [activeQuery, savedOnly, activeAuthor, activeTrigger, activeDomain, uiLang]);

  return (
    <>
      <div data-vaul-drawer-wrapper="" className="vaul-drawer-wrapper">
        <AsciiAtmosphere theme={theme} paused={isModalOpen} overdrive={overdrive} />

        <div
          ref={pageShellRef}
          className="page-shell"
          data-overdrive={overdrive ? "true" : "false"}
        >
          <header
            className="masthead"
            data-scrolled={scrolled ? "true" : "false"}
            data-compact-nav={scrolledPastFilters ? "true" : "false"}
          >
            <div className="container masthead-inner">
              <button
                type="button"
                className="brand-button"
                aria-label={
                  scrolledPastFilters
                    ? uiLang === "en"
                      ? "Prompt Atlas — Back to top"
                      : "提示词图谱 — 返回顶部"
                    : undefined
                }
                onClick={handleBrandClick}
              >
                <span className="brand-emblem" aria-hidden="true">
                  <svg viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true">
                    <circle cx="16" cy="16" r="15" stroke="currentColor" strokeWidth="1.5" />
                    <path
                      d="M11 11.5L15.5 16L11 20.5"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      d="M16.5 20.5H21.5"
                      stroke="var(--accent-blue)"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span className="brand-title">
                  {uiLang === "en" ? "Prompt Atlas" : "提示词图谱"}
                </span>
              </button>

              {scrolledPastFilters && (
                <MastheadScrollNav
                  uiLang={uiLang}
                  isModalOpen={isModalOpen}
                  activeTrigger={activeTrigger}
                  filteredCount={filteredItems.length}
                  triggerCounts={triggerCounts}
                  authors={orderedAuthors}
                  activeAuthor={activeAuthor}
                  activeAuthorProfile={activeAuthorProfile}
                  topCreators={TOP_CREATOR_PREVIEW}
                  onSelectTrigger={handleSelectTriggerFromMasthead}
                  onSelectAuthor={handleSelectAuthorFromMasthead}
                />
              )}

              <div className="masthead-actions">
                <button
                  type="button"
                  className="search-trigger"
                  aria-label={uiLang === "en" ? "Search prompts" : "搜索提示词"}
                  onPointerEnter={preloadPalette}
                  onFocus={preloadPalette}
                  onClick={(event) => openPalette(event.currentTarget)}
                >
                  <span className="search-trigger-left">
                    <Search size={16} strokeWidth={1.6} aria-hidden="true" />
                    <span>{uiLang === "en" ? "Search" : "搜索"}</span>
                  </span>
                  <kbd className="search-kbd">⌘K</kbd>
                </button>

                <button
                  type="button"
                  className="lang-toggle"
                  aria-label={uiLang === "zh" ? "Switch interface to English" : "切换界面为中文"}
                  aria-pressed={uiLang === "en"}
                  onClick={handleToggleLang}
                >
                  <span className={uiLang === "zh" ? "lang-opt lang-opt-active" : "lang-opt"}>
                    中
                  </span>
                  <span className="lang-sep" aria-hidden="true">
                    /
                  </span>
                  <span className={uiLang === "en" ? "lang-opt lang-opt-active" : "lang-opt"}>
                    EN
                  </span>
                </button>

                <button
                  type="button"
                  className="theme-toggle-btn"
                  aria-label={
                    uiLang === "en"
                      ? theme === "dark"
                        ? "Switch to light theme"
                        : "Switch to dark theme"
                      : theme === "dark"
                        ? "切换到浅色模式"
                        : "切换到深色模式"
                  }
                  onClick={handleToggleTheme}
                >
                  {theme === "dark" ? (
                    <Sun size={18} strokeWidth={1.6} aria-hidden="true" />
                  ) : (
                    <Moon size={18} strokeWidth={1.6} aria-hidden="true" />
                  )}
                </button>
              </div>
            </div>
          </header>

          <main className="main-content">
            <div className="container">
              <section className="editorial-header">
                <h1 className="editorial-title">
                  {uiLang === "en"
                    ? "Prompts for Building Better Software"
                    : "面向软件开发的精选提示词"}
                </h1>
              </section>

              <FilterBar
                uiLang={uiLang}
                isModalOpen={isModalOpen}
                activeTrigger={activeTrigger}
                activeDomain={activeDomain}
                activeSort={activeSort}
                activeQuery={activeQuery}
                viewMode={viewMode}
                filteredCount={filteredItems.length}
                triggerCounts={triggerCounts}
                sortedDomains={sortedDomains}
                domainCounts={domainIntersection.counts}
                domainTotalCount={domainIntersection.total}
                directoryOpen={directoryOpen}
                activeAuthorProfile={activeAuthorProfile}
                topCreators={TOP_CREATOR_PREVIEW}
                totalAuthorsCount={orderedAuthors.length}
                savedCount={savedSlugs.size}
                savedOnly={savedOnly}
                hasActiveFilters={hasActiveFilters}
                onSelectTrigger={(trigger) => updateFilters(trigger, activeDomain)}
                onSelectDomain={(domain) => updateFilters(activeTrigger, domain, activeSort)}
                onSelectSort={(sort) => updateFilters(activeTrigger, activeDomain, sort)}
                onToggleDirectory={() => setDirectoryOpen((prev) => !prev)}
                onOpenPalette={openPalette}
                onClearQuery={() =>
                  updateFilters(activeTrigger, activeDomain, activeSort, activeAuthor, "")
                }
                onToggleSavedOnly={() => {
                  setAnimateInitialCards(false);
                  setSavedOnly((prev) => !prev);
                }}
                onResetFilters={handleResetFilters}
                onChangeViewMode={handleChangeViewMode}
              />

              <div ref={filterSentinelRef} className="filter-bar-sentinel" aria-hidden="true" />

              <AuthorDirectory
                open={directoryOpen}
                authors={orderedAuthors}
                activeAuthor={activeAuthor}
                uiLang={uiLang}
                onSelectAuthor={handleSelectAuthor}
                onClose={() => setDirectoryOpen(false)}
              />

              <div ref={resultsAnchorRef}>
                {activeAuthorProfile && (
                  <AuthorSpotlight
                    author={activeAuthorProfile}
                    visibleCount={filteredItems.length}
                    uiLang={uiLang}
                    onClear={() => handleSelectAuthor("all")}
                  />
                )}

                <section
                  className={
                    viewMode === "compact" && filteredItems.length > 0
                      ? "prompt-compact-list"
                      : "prompt-grid"
                  }
                  aria-label={uiLang === "en" ? "Prompt library" : "提示词列表"}
                >
                  {filteredItems.length > 0 ? (
                    viewMode === "compact" ? (
                      filteredItems.map((item) => (
                        <PromptCompactRow
                          key={item.slug}
                          item={item}
                          uiLang={uiLang}
                          activeSort={activeSort}
                          hideMomentMeta={activeTrigger !== "all"}
                          isSaved={savedSlugs.has(item.slug)}
                          onToggleBookmark={handleToggleBookmark}
                          onSelectAuthor={handleSelectAuthor}
                          onOpen={handleOpenPrompt}
                          onPreload={preloadReader}
                        />
                      ))
                    ) : (
                      filteredItems.map((item, index) => (
                        <PromptCard
                          key={item.slug}
                          item={item}
                          index={index}
                          animateInitial={animateInitialCards}
                          uiLang={uiLang}
                          activeSort={activeSort}
                          hideMomentMeta={activeTrigger !== "all"}
                          isSaved={savedSlugs.has(item.slug)}
                          onToggleBookmark={handleToggleBookmark}
                          onSelectAuthor={handleSelectAuthor}
                          onOpen={handleOpenPrompt}
                          onPreload={preloadReader}
                        />
                      ))
                    )
                  ) : (
                    <div className="empty-state">
                      <PixelWalkerSprite curious={true} className="empty-walker-sprite" />
                      <p className="empty-state-title">
                        {uiLang === "en"
                          ? `No prompts match "${activeFilterSummary}"`
                          : `未找到匹配「${activeFilterSummary}」的提示词`}
                      </p>
                      <p className="empty-state-copy">
                        {uiLang === "en"
                          ? "Try a broader moment or domain, or clear the active filters."
                          : "可尝试放宽场景或领域条件，或清空当前筛选。"}
                      </p>
                      <button type="button" className="btn-secondary" onClick={handleResetFilters}>
                        {uiLang === "en" ? "Clear filters" : "清空筛选"}
                      </button>
                    </div>
                  )}
                </section>
              </div>
            </div>
          </main>

          <PixelWalkerStage
            uiLang={uiLang}
            patrolActive={walkerPatrol || overdrive}
            paused={isModalOpen}
          />
        </div>
      </div>

      {readerActivated && (
        <Suspense fallback={null}>
          <LazyPromptReader
            item={activeItem}
            uiLang={uiLang}
            initialVariant={readerInitialVariant}
            initialUrlVars={readerInitialUrlVars}
            isSaved={activeItem ? savedSlugs.has(activeItem.slug) : false}
            escapeDisabled={paletteOpen || shortcutHelpOpen}
            currentIndex={activeItemIndex}
            totalCount={filteredItems.length}
            navDirection={readerNavDirection}
            onToggleBookmark={handleToggleBookmark}
            onSelectAuthor={handleSelectAuthorFromReader}
            onStep={handleStepReader}
            onClose={handleCloseReader}
            onSelectSlug={handleSelectFromReader}
          />
        </Suspense>
      )}

      {paletteOpen && (
        <Suspense fallback={null}>
          <LazyCommandPalette
            open={paletteOpen}
            items={dataset.items}
            uiLang={uiLang}
            initialQuery={activeQuery}
            onClose={closePalette}
            onSelect={handleSelectFromPalette}
            onCommitQuery={handleCommitQuery}
            onSlashCommand={handleSlashCommand}
          />
        </Suspense>
      )}

      {shortcutHelpOpen && (
        <Suspense fallback={null}>
          <LazyShortcutHelpDialog
            open={shortcutHelpOpen}
            uiLang={uiLang}
            singleKeyEnabled={singleKeyEnabled}
            onToggleSingleKey={handleToggleSingleKey}
            onClose={closeShortcutHelp}
          />
        </Suspense>
      )}

      <Toaster
        theme={theme}
        position="bottom-right"
        visibleToasts={2}
        style={{ zIndex: 70 }}
        mobileOffset={{
          bottom: "calc(16px + env(safe-area-inset-bottom))",
          left: "16px",
          right: "16px",
        }}
        toastOptions={{
          duration: 2200,
          classNames: {
            toast: "atlas-toast",
            actionButton: "atlas-toast-action",
            cancelButton: "atlas-toast-cancel",
          },
        }}
      />
    </>
  );
}
