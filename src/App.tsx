import { Dices, Moon, Search, Sun } from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { Toaster, toast } from "sonner";
import { AsciiAtmosphere } from "./components/AsciiAtmosphere";
import { AuthorDirectory, AuthorSpotlight } from "./components/AuthorDirectory";
import { FilterBar } from "./components/FilterBar";
import { FloatingDock } from "./components/FloatingDock";
import { HeroPixelPet } from "./components/HeroPixelPet";
import { PixelWalkerSprite } from "./components/PixelWalkerSprite";
import { PixelWalkerStage } from "./components/PixelWalkerStage";
import { PromptCard } from "./components/PromptCard";
import { PromptCompactRow } from "./components/PromptCompactRow";
import type { ReaderNavDirection } from "./components/PromptReader";
import { ScrambleTitle } from "./components/ScrambleTitle";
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
import {
  EGG_PROGRESS_STORAGE_KEY,
  getCopyComboEasterEgg,
  loadDiscoveredEggs,
  pickLuckySlug,
  recordEggDiscovery,
  SECRETS_CATALOG,
  type SecretEggId,
  type SlashCommandId,
} from "./lib/easterEggs";
import { HEARTS_STORAGE_KEY, loadHearts, saveHearts } from "./lib/hearts";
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
  loadSoundEnabled,
  playBoop,
  playCopy,
  playHeart,
  playLucky,
  playTick,
  SOUND_STORAGE_KEY,
  saveSoundEnabled,
} from "./lib/sound";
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

let colophonChunkPromise: Promise<{
  default: typeof import("./components/ColophonDialog").ColophonDialog;
}> | null = null;

function loadColophonDialog() {
  if (!colophonChunkPromise) {
    colophonChunkPromise = import("./components/ColophonDialog").then((mod) => ({
      default: mod.ColophonDialog,
    }));
  }
  return colophonChunkPromise;
}

const LazyPromptReader = lazy(loadPromptReader);
const LazyCommandPalette = lazy(loadCommandPalette);
const LazyShortcutHelpDialog = lazy(loadShortcutHelp);
const LazyColophonDialog = lazy(loadColophonDialog);

function preloadReader() {
  void loadPromptReader();
  void loadPromptDetails();
}

function preloadPalette() {
  void loadCommandPalette();
}

function preloadColophon() {
  void loadColophonDialog();
}

const VALID_SLUG_SET = new Set<string>(dataset.items.map((item) => item.slug));
const PATTERN_SLUGS = dataset.items
  .filter((item) => item.section === "patterns")
  .map((item) => item.slug);
const LUCKY_POOL_SLUGS =
  PATTERN_SLUGS.length > 0 ? PATTERN_SLUGS : dataset.items.map((item) => item.slug);
const LUCKY_FORTUNES_EN: readonly string[] = [
  "Lucky draw",
  "Today's spark",
  "Serendipity",
  "Fresh roll",
];
const LUCKY_FORTUNES_ZH: readonly string[] = ["盲盒灵感", "手气不错", "随机精选", "今日抽签"];
const DICE_CONFETTI_INDICES: readonly number[] = [0, 1, 2, 3, 4, 5, 6, 7];
const TOP_CREATOR_PREVIEW = orderedAuthors.slice(0, 3);
const MOBILE_VIEWPORT_MEDIA = "(max-width: 767px)";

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
  const [readerExiting, setReaderExiting] = useState(false);
  const [detailsMap, setDetailsMap] = useState<PromptDetailsMap | null>(() =>
    getCachedPromptDetails(),
  );
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [shortcutHelpOpen, setShortcutHelpOpen] = useState(false);
  const [colophonOpen, setColophonOpen] = useState(false);
  const [colophonMountedOnce, setColophonMountedOnce] = useState(false);
  const [colophonExiting, setColophonExiting] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState<boolean>(() =>
    typeof window !== "undefined" ? window.matchMedia(MOBILE_VIEWPORT_MEDIA).matches : false,
  );
  const [singleKeyEnabled, setSingleKeyEnabled] = useState<boolean>(() =>
    readInitialSingleKeyEnabled(),
  );
  const [savedSlugs, setSavedSlugs] = useState<Set<string>>(() => loadBookmarks(VALID_SLUG_SET));
  const [heartedSlugs, setHeartedSlugs] = useState<Set<string>>(() => loadHearts(VALID_SLUG_SET));
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => loadSoundEnabled());
  const [discoveredEggs, setDiscoveredEggs] = useState<Set<SecretEggId>>(() =>
    loadDiscoveredEggs(),
  );
  const [diceSpinning, setDiceSpinning] = useState(false);
  const [diceBurstKey, setDiceBurstKey] = useState(0);
  const [brandPulsing, setBrandPulsing] = useState(false);
  const [savedOnly, setSavedOnly] = useState(false);
  const [scrolledPastFilters, setScrolledPastFilters] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());
  const [uiLang, setUiLang] = useState<UiLang>(() => readInitialLang());
  const [overdrive, setOverdrive] = useState(false);
  const [heroPetActive, setHeroPetActive] = useState(false);
  const [heroPetMounted, setHeroPetMounted] = useState(false);
  const [animateInitialCards, setAnimateInitialCards] = useState(true);

  const pageShellRef = useRef<HTMLDivElement | null>(null);
  const editorialTitleRef = useRef<HTMLHeadingElement | null>(null);
  const filterSentinelRef = useRef<HTMLDivElement | null>(null);
  const resultsAnchorRef = useRef<HTMLDivElement | null>(null);
  const themeToggleRef = useRef<HTMLButtonElement | null>(null);
  const emblemGlyphRef = useRef<SVGGElement | null>(null);
  const savedSlugsRef = useRef<Set<string>>(savedSlugs);
  const heartedSlugsRef = useRef<Set<string>>(heartedSlugs);
  const savedOnlyRef = useRef<boolean>(savedOnly);
  const readerReturnFocusRef = useRef<HTMLElement | null>(null);
  const paletteReturnFocusRef = useRef<HTMLElement | null>(null);
  const shortcutReturnFocusRef = useRef<HTMLElement | null>(null);
  const colophonReturnFocusRef = useRef<HTMLElement | null>(null);
  const modalStateRef = useRef<{
    hasActiveItem: boolean;
    readerExiting: boolean;
    paletteOpen: boolean;
    shortcutHelpOpen: boolean;
    colophonOpen: boolean;
    colophonExiting: boolean;
  }>({
    hasActiveItem: initialUrl.slug !== null,
    readerExiting: false,
    paletteOpen: false,
    shortcutHelpOpen: false,
    colophonOpen: false,
    colophonExiting: false,
  });
  const brandClickTimesRef = useRef<number[]>([]);
  const lastLuckySlugRef = useRef<string | null>(null);
  const luckyCountRef = useRef<number>(0);
  const diceTimerRef = useRef<number | null>(null);
  const diceBurstTimerRef = useRef<number | null>(null);
  const luckyOpenTimerRef = useRef<number | null>(null);
  const brandPulseTimerRef = useRef<number | null>(null);
  const heroPetExitTimerRef = useRef<number | null>(null);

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
  const isModalOpen = activeItem !== null || paletteOpen || shortcutHelpOpen || colophonOpen;
  const isDockVisible = scrolledPastFilters && !isModalOpen && !readerExiting && !colophonExiting;
  const isMobileReaderActive = isMobileViewport && (activeItem !== null || readerExiting);
  const shouldLockBodyScroll =
    paletteOpen ||
    shortcutHelpOpen ||
    colophonOpen ||
    colophonExiting ||
    (!isMobileViewport && (activeItem !== null || readerExiting));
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
    const query = window.matchMedia(MOBILE_VIEWPORT_MEDIA);
    function handleChange(event: MediaQueryListEvent) {
      setIsMobileViewport(event.matches);
    }
    setIsMobileViewport(query.matches);
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  useEffect(() => {
    modalStateRef.current = {
      hasActiveItem: activeItem !== null,
      readerExiting,
      paletteOpen,
      shortcutHelpOpen,
      colophonOpen,
      colophonExiting,
    };
  }, [activeItem, readerExiting, paletteOpen, shortcutHelpOpen, colophonOpen, colophonExiting]);

  useEffect(() => {
    if (!shouldLockBodyScroll) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [shouldLockBodyScroll]);

  useEffect(() => {
    const shell = pageShellRef.current;
    if (!shell) return;
    shell.inert = isModalOpen || readerExiting || colophonExiting;
    return () => {
      shell.inert = false;
    };
  }, [isModalOpen, readerExiting, colophonExiting]);

  useEffect(() => {
    savedSlugsRef.current = savedSlugs;
  }, [savedSlugs]);

  useEffect(() => {
    heartedSlugsRef.current = heartedSlugs;
  }, [heartedSlugs]);

  useEffect(() => {
    savedOnlyRef.current = savedOnly;
  }, [savedOnly]);

  useEffect(() => {
    return () => {
      if (diceTimerRef.current !== null) window.clearTimeout(diceTimerRef.current);
      if (diceBurstTimerRef.current !== null) window.clearTimeout(diceBurstTimerRef.current);
      if (luckyOpenTimerRef.current !== null) window.clearTimeout(luckyOpenTimerRef.current);
      if (brandPulseTimerRef.current !== null) window.clearTimeout(brandPulseTimerRef.current);
      if (heroPetExitTimerRef.current !== null) window.clearTimeout(heroPetExitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    const sentinel = filterSentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        const past = !entry.isIntersecting && entry.boundingClientRect.top <= 0;
        setScrolledPastFilters((prev) => (prev === past ? prev : past));
      },
      { rootMargin: "0px", threshold: 0 },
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
      if (event.key === HEARTS_STORAGE_KEY || event.key === null) {
        const nextHearts = loadHearts(VALID_SLUG_SET);
        heartedSlugsRef.current = nextHearts;
        setHeartedSlugs(nextHearts);
      }
      if (event.key === SOUND_STORAGE_KEY || event.key === null) {
        setSoundEnabled(loadSoundEnabled());
      }
      if (event.key === EGG_PROGRESS_STORAGE_KEY || event.key === null) {
        setDiscoveredEggs(loadDiscoveredEggs());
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
        setReaderExiting(false);
        setReaderActivated(true);
        preloadReader();
      } else if (modalStateRef.current.hasActiveItem) {
        setReaderExiting(true);
      }
      setAnimateInitialCards(false);
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const resolveOverlayTrigger = useCallback((candidate: HTMLElement | null) => {
    if (!candidate) return null;
    if (candidate.closest(".colophon-layer")) {
      return colophonReturnFocusRef.current;
    }
    if (candidate.closest(".dialog-layer, [data-vaul-drawer]")) {
      return readerReturnFocusRef.current;
    }
    return candidate;
  }, []);

  const openPalette = useCallback((returnFocusEl: HTMLElement | null) => {
    preloadPalette();
    if (returnFocusEl?.closest(".colophon-layer")) {
      paletteReturnFocusRef.current = colophonReturnFocusRef.current;
    } else if (
      modalStateRef.current.readerExiting &&
      returnFocusEl?.closest(".dialog-layer, [data-vaul-drawer]")
    ) {
      paletteReturnFocusRef.current = readerReturnFocusRef.current;
    } else {
      paletteReturnFocusRef.current = returnFocusEl;
    }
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

  const unlockEgg = useCallback(
    (id: SecretEggId) => {
      const result = recordEggDiscovery(id);
      if (!result.newlyDiscovered) return;
      setDiscoveredEggs(result.discovered);
      if (result.discovered.size === SECRETS_CATALOG.length) {
        toast.success(
          uiLang === "en"
            ? "All 6/6 secrets discovered! Open Colophon to inspect."
            : "全部 6/6 站点彩蛋已集齐！可打开底部策展手记查看。",
          { id: "secrets-complete", duration: 4000 },
        );
      }
    },
    [uiLang],
  );

  const openColophon = useCallback((returnFocusEl: HTMLElement | null) => {
    preloadColophon();
    colophonReturnFocusRef.current = returnFocusEl;
    setColophonMountedOnce(true);
    setColophonExiting(false);
    setColophonOpen(true);
  }, []);

  const closeColophon = useCallback(() => {
    if (!modalStateRef.current.colophonOpen) return;
    setColophonOpen(false);
    setColophonExiting(true);
  }, []);

  const handleColophonExitComplete = useCallback(() => {
    setColophonExiting(false);
    if (modalStateRef.current.colophonOpen) return;
    const target = colophonReturnFocusRef.current;
    colophonReturnFocusRef.current = null;
    if (
      modalStateRef.current.hasActiveItem ||
      modalStateRef.current.readerExiting ||
      modalStateRef.current.paletteOpen ||
      modalStateRef.current.shortcutHelpOpen
    ) {
      return;
    }
    const currentActive = document.activeElement;
    const userMovedFocus =
      currentActive instanceof HTMLElement &&
      currentActive !== document.body &&
      currentActive !== document.documentElement &&
      !currentActive.closest(".colophon-layer");
    if (target?.isConnected && !userMovedFocus) {
      window.requestAnimationFrame(() => target.focus());
    }
  }, []);

  const handleToggleSound = useCallback(
    (next: boolean) => {
      saveSoundEnabled(next);
      setSoundEnabled(next);
      if (next) {
        playTick(true);
        unlockEgg("sound-synth");
      }
    },
    [unlockEgg],
  );

  const handleToggleHeart = useCallback(
    (slug: string) => {
      if (!VALID_SLUG_SET.has(slug)) return;
      const wasHearted = heartedSlugsRef.current.has(slug);
      const next = new Set(heartedSlugsRef.current);
      if (wasHearted) {
        next.delete(slug);
      } else {
        next.add(slug);
      }
      heartedSlugsRef.current = next;
      setHeartedSlugs(next);
      saveHearts(next);
      if (!wasHearted) {
        playHeart();
        unlockEgg("heart-spark");
      } else {
        playTick();
      }
    },
    [unlockEgg],
  );

  const handleWalkerBoop = useCallback(() => {
    playBoop();
    unlockEgg("walker-boop");
  }, [unlockEgg]);

  const summonHeroPet = useCallback(() => {
    if (heroPetExitTimerRef.current !== null) {
      window.clearTimeout(heroPetExitTimerRef.current);
      heroPetExitTimerRef.current = null;
    }
    setHeroPetMounted(true);
    setHeroPetActive(true);
    playBoop();
    unlockEgg("walker-boop");
  }, [unlockEgg]);

  const dismissHeroPet = useCallback(() => {
    if (heroPetExitTimerRef.current !== null) {
      window.clearTimeout(heroPetExitTimerRef.current);
    }
    setHeroPetActive(false);
    playTick();
    const exitDelayMs = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 140 : 210;
    heroPetExitTimerRef.current = window.setTimeout(() => {
      heroPetExitTimerRef.current = null;
      setHeroPetMounted(false);
    }, exitDelayMs);
  }, []);

  const toggleHeroPet = useCallback(() => {
    if (heroPetActive) {
      dismissHeroPet();
    } else {
      summonHeroPet();
    }
  }, [heroPetActive, dismissHeroPet, summonHeroPet]);

  const handleToggleSingleKey = useCallback((next: boolean) => {
    setSingleKeyEnabled(next);
    try {
      window.localStorage.setItem(SINGLE_KEY_STORAGE_KEY, next ? "true" : "false");
    } catch {
      return;
    }
  }, []);

  const handleToggleBookmark = useCallback((slug: string) => {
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
    playTick();
    if (wasViewingSavedOnly && next.size === 0) {
      savedOnlyRef.current = false;
      setSavedOnly(false);
    }
  }, []);

  const setOverdriveWithToast = useCallback(
    (next: boolean) => {
      setOverdrive(next);
      if (next) {
        unlockEgg("matrix-rain");
      }
      toast(
        next
          ? uiLang === "en"
            ? "Wake up, Builder. Click Prompt Atlas or press Esc to calm the rain"
            : "Wake up, Builder. 点击左上角标题或按 Esc 恢复平静"
          : uiLang === "en"
            ? "Rain calmed down"
            : "数字雨已恢复平静",
        { id: "easter-matrix", duration: 4000 },
      );
    },
    [uiLang, unlockEgg],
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
        const active =
          document.activeElement instanceof HTMLElement ? document.activeElement : null;
        const nextPaletteReturnFocus =
          colophonOpen && active?.closest(".colophon-layer")
            ? colophonReturnFocusRef.current
            : active;
        if (shortcutHelpOpen) {
          setShortcutHelpOpen(false);
        }
        if (colophonOpen) {
          setColophonOpen(false);
          setColophonExiting(true);
          colophonReturnFocusRef.current = null;
        }
        if (paletteOpen) {
          closePalette();
        } else {
          openPalette(nextPaletteReturnFocus);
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
              playCopy();
              const combo = getCopyComboEasterEgg(focusedItem.slug, uiLang);
              if (combo) {
                toast.success(combo, { id: "copy-prompt" });
              } else {
                toast.success(uiLang === "en" ? "Copied Markdown" : "已复制 Markdown", {
                  id: "copy-prompt",
                });
              }
            } else {
              toast.error(uiLang === "en" ? "Could not access clipboard" : "无法访问剪贴板", {
                id: "copy-error",
                duration: 4000,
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
    colophonOpen,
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
    playTick();
    setSavedOnly(false);
    setDirectoryOpen(false);
    updateFilters("all", "all", DEFAULT_SORT, "all", "", viewMode);
  }, [viewMode, updateFilters]);

  const handleChangeViewMode = useCallback(
    (nextView: ViewMode) => {
      playTick();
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
      if (modalStateRef.current.hasActiveItem) {
        setReaderExiting(true);
      }
      readerReturnFocusRef.current = null;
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
    const targetTop = Math.max(0, window.scrollY + anchor.getBoundingClientRect().top - 16);
    window.scrollTo({ top: targetTop, behavior: reduced ? "auto" : "smooth" });
  }, []);

  const handleScrollTop = useCallback(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" });
  }, []);

  const handleSelectTriggerFromDock = useCallback(
    (nextTrigger: string) => {
      playTick();
      updateFilters(nextTrigger, activeDomain);
      window.requestAnimationFrame(scrollToResults);
    },
    [activeDomain, updateFilters, scrollToResults],
  );

  const handleSelectTriggerFromColophon = useCallback(
    (nextTrigger: string) => {
      playTick();
      if (modalStateRef.current.colophonOpen) {
        setColophonOpen(false);
        setColophonExiting(true);
      }
      colophonReturnFocusRef.current = null;
      updateFilters(nextTrigger, activeDomain);
      window.requestAnimationFrame(scrollToResults);
    },
    [activeDomain, updateFilters, scrollToResults],
  );

  const handleSelectAuthorFromDock = useCallback(
    (rawHandle: string) => {
      playTick();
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

  function handleBrandPointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType !== "mouse") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const glyph = emblemGlyphRef.current;
    if (!glyph) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const relX = (event.clientX - (rect.left + rect.width / 2)) / Math.max(1, rect.width / 2);
    const relY = (event.clientY - (rect.top + rect.height / 2)) / Math.max(1, rect.height / 2);
    const tx = Math.max(-3.5, Math.min(3.5, relX * 3.5));
    const ty = Math.max(-3.5, Math.min(3.5, relY * 3.5));
    glyph.dataset.magnetic = "true";
    glyph.style.transform = `translate3d(${tx.toFixed(2)}px, ${ty.toFixed(2)}px, 0)`;
  }

  function handleBrandPointerLeave() {
    const glyph = emblemGlyphRef.current;
    if (!glyph) return;
    delete glyph.dataset.magnetic;
    glyph.style.transform = "translate3d(0, 0, 0)";
  }

  function handleEmblemClick() {
    if (brandPulseTimerRef.current !== null) window.clearTimeout(brandPulseTimerRef.current);
    setBrandPulsing(false);
    window.requestAnimationFrame(() => {
      setBrandPulsing(true);
      brandPulseTimerRef.current = window.setTimeout(() => {
        setBrandPulsing(false);
        brandPulseTimerRef.current = null;
      }, 210);
    });
    toggleHeroPet();
  }

  function handleBrandTitleClick() {
    if (overdrive) {
      brandClickTimesRef.current = [];
      setOverdriveWithToast(false);
      return;
    }
    handleResetFilters();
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
      setReaderExiting(false);
      setReaderActivated(true);
      setReaderNavDirection(null);
      setReaderInitialVariant(0);
      setReaderInitialUrlVars({});
      if (triggerEl) {
        readerReturnFocusRef.current = resolveOverlayTrigger(triggerEl);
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
    [
      activeTrigger,
      activeDomain,
      activeSort,
      activeAuthor,
      activeQuery,
      viewMode,
      resolveOverlayTrigger,
    ],
  );

  const handleCloseReader = useCallback(() => {
    if (modalStateRef.current.hasActiveItem) {
      setReaderExiting(true);
    }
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
  }, [activeTrigger, activeDomain, activeSort, activeAuthor, activeQuery, viewMode]);

  const handleReaderExitComplete = useCallback(() => {
    setReaderExiting(false);
    if (modalStateRef.current.hasActiveItem) return;
    const target = readerReturnFocusRef.current;
    readerReturnFocusRef.current = null;
    if (
      modalStateRef.current.paletteOpen ||
      modalStateRef.current.shortcutHelpOpen ||
      modalStateRef.current.colophonOpen ||
      modalStateRef.current.colophonExiting
    ) {
      return;
    }
    const currentActive = document.activeElement;
    const userMovedFocus =
      currentActive instanceof HTMLElement &&
      currentActive !== document.body &&
      currentActive !== document.documentElement &&
      !currentActive.closest(".dialog-layer, [data-vaul-drawer]");
    if (target?.isConnected && !userMovedFocus) {
      window.requestAnimationFrame(() => target.focus());
    }
  }, []);

  const handleSelectFromReader = useCallback(
    (slug: string) => {
      if (!promptBySlug.has(slug)) return;
      setReaderExiting(false);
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
      setReaderExiting(false);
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
      setReaderExiting(false);
      setReaderActivated(true);
      setReaderNavDirection(null);
      setReaderInitialVariant(0);
      setReaderInitialUrlVars({});
      const nextReturnFocus = resolveOverlayTrigger(paletteReturnFocusRef.current);
      if (nextReturnFocus) {
        readerReturnFocusRef.current = nextReturnFocus;
      } else if (!modalStateRef.current.hasActiveItem) {
        readerReturnFocusRef.current = null;
      }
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
    [
      activeTrigger,
      activeDomain,
      activeSort,
      activeAuthor,
      activeQuery,
      viewMode,
      resolveOverlayTrigger,
    ],
  );

  const handleToggleTheme = useCallback(
    (origin?: { x: number; y: number }) => {
      const next: ThemeMode = theme === "dark" ? "light" : "dark";
      const commitTheme = () => {
        setTheme(next);
        applyThemeToDocument(next);
      };
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (!reduced && typeof document.startViewTransition === "function") {
        const rect = themeToggleRef.current?.getBoundingClientRect();
        const x = origin?.x ?? (rect ? rect.left + rect.width / 2 : window.innerWidth / 2);
        const y = origin?.y ?? (rect ? rect.top + rect.height / 2 : window.innerHeight / 2);
        const endRadius = Math.hypot(
          Math.max(x, window.innerWidth - x),
          Math.max(y, window.innerHeight - y),
        );
        const transition = document.startViewTransition(() => {
          flushSync(commitTheme);
        });
        void transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${endRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 420,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                pseudoElement: "::view-transition-new(root)",
              },
            );
          })
          .catch(() => {});
      } else {
        commitTheme();
      }
      playTick();
      unlockEgg("theme-wave");
      try {
        window.localStorage.setItem("prompt-atlas-theme", next);
      } catch {
        return;
      }
    },
    [theme, unlockEgg],
  );

  const handleToggleLang = useCallback(() => {
    const next: UiLang = uiLang === "zh" ? "en" : "zh";
    setUiLang(next);
    applyLangToDocument(next);
    playTick();
    try {
      window.localStorage.setItem("prompt-atlas-lang", next);
    } catch {
      return;
    }
  }, [uiLang]);

  const handleLuckyDraw = useCallback(
    (returnFocusEl?: HTMLElement | null, openDelayMs = 0) => {
      if (diceTimerRef.current !== null) window.clearTimeout(diceTimerRef.current);
      if (diceBurstTimerRef.current !== null) window.clearTimeout(diceBurstTimerRef.current);
      if (luckyOpenTimerRef.current !== null) {
        window.clearTimeout(luckyOpenTimerRef.current);
        luckyOpenTimerRef.current = null;
      }
      setDiceSpinning(false);
      setDiceBurstKey((prev) => prev + 1);
      window.requestAnimationFrame(() => {
        setDiceSpinning(true);
        diceTimerRef.current = window.setTimeout(() => {
          setDiceSpinning(false);
          diceTimerRef.current = null;
        }, 380);
      });
      diceBurstTimerRef.current = window.setTimeout(() => {
        setDiceBurstKey(0);
        diceBurstTimerRef.current = null;
      }, 460);
      const pickedSlug = pickLuckySlug(LUCKY_POOL_SLUGS, lastLuckySlugRef.current);
      if (!pickedSlug) return;
      const pickedItem = promptBySlug.get(pickedSlug);
      if (!pickedItem) return;
      lastLuckySlugRef.current = pickedSlug;
      playLucky();
      unlockEgg("lucky-draw");
      preloadReader();

      const openPicked = () => {
        setReaderExiting(false);
        setReaderActivated(true);
        setReaderNavDirection(null);
        setReaderInitialVariant(0);
        setReaderInitialUrlVars({});
        if (returnFocusEl !== undefined) {
          readerReturnFocusRef.current = returnFocusEl;
        }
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
        const idx = luckyCountRef.current;
        luckyCountRef.current += 1;
        const prefix =
          uiLang === "en"
            ? LUCKY_FORTUNES_EN[idx % LUCKY_FORTUNES_EN.length]
            : LUCKY_FORTUNES_ZH[idx % LUCKY_FORTUNES_ZH.length];
        toast(`${prefix} · ${title}`, { id: "easter-lucky" });
      };

      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (openDelayMs > 0 && !reduced) {
        luckyOpenTimerRef.current = window.setTimeout(() => {
          luckyOpenTimerRef.current = null;
          openPicked();
        }, openDelayMs);
      } else {
        openPicked();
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
      unlockEgg,
    ],
  );

  const handleSlashCommand = useCallback(
    (commandId: SlashCommandId) => {
      setPaletteOpen(false);
      if (commandId === "lucky") {
        const returnFocus = resolveOverlayTrigger(paletteReturnFocusRef.current);
        paletteReturnFocusRef.current = null;
        handleLuckyDraw(returnFocus);
        return;
      }
      if (commandId === "matrix") {
        setOverdriveWithToast(!overdrive);
        return;
      }
      if (commandId === "walker") {
        const next = !heroPetActive;
        if (next) {
          summonHeroPet();
        } else {
          dismissHeroPet();
        }
        toast(
          next
            ? uiLang === "en"
              ? "Pixel pet is out for a run"
              : "像素小宠已出来运动"
            : uiLang === "en"
              ? "Pixel pet went back inside"
              : "像素小宠已收起",
          { id: "easter-walker" },
        );
        return;
      }
      if (commandId === "sound") {
        const next = !soundEnabled;
        handleToggleSound(next);
        toast(
          next
            ? uiLang === "en"
              ? "Tactile micro-sound enabled"
              : "已开启机械微音效"
            : uiLang === "en"
              ? "Tactile micro-sound muted"
              : "已静音机械微音效",
          { id: "easter-sound" },
        );
        return;
      }
      if (commandId === "poteto") {
        const targetSlug = "high-conviction-decision-audit";
        if (promptBySlug.has(targetSlug)) {
          preloadReader();
          setReaderExiting(false);
          setReaderActivated(true);
          setReaderNavDirection(null);
          setReaderInitialVariant(0);
          setReaderInitialUrlVars({});
          const nextReturnFocus = resolveOverlayTrigger(paletteReturnFocusRef.current);
          if (nextReturnFocus) {
            readerReturnFocusRef.current = nextReturnFocus;
          } else if (!modalStateRef.current.hasActiveItem) {
            readerReturnFocusRef.current = null;
          }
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
          { id: "easter-poteto", duration: 4000 },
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
      heroPetActive,
      soundEnabled,
      summonHeroPet,
      dismissHeroPet,
      handleLuckyDraw,
      handleToggleSound,
      setOverdriveWithToast,
      handleToggleTheme,
      handleToggleLang,
      openShortcutHelp,
      resolveOverlayTrigger,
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
          <header className="masthead">
            <div className="container masthead-inner">
              <div className="brand-group">
                <button
                  type="button"
                  className="brand-emblem-btn"
                  aria-pressed={heroPetActive}
                  data-pet-active={heroPetActive ? "true" : "false"}
                  aria-label={
                    uiLang === "en"
                      ? heroPetActive
                        ? "Dismiss pixel pet"
                        : "Summon pixel pet"
                      : heroPetActive
                        ? "收起像素小宠"
                        : "召唤像素小宠"
                  }
                  title={
                    uiLang === "en"
                      ? heroPetActive
                        ? "Dismiss pixel pet"
                        : "Summon pixel pet"
                      : heroPetActive
                        ? "收起像素小宠"
                        : "召唤像素小宠"
                  }
                  onPointerMove={handleBrandPointerMove}
                  onPointerLeave={handleBrandPointerLeave}
                  onClick={handleEmblemClick}
                >
                  <span className="brand-emblem" aria-hidden="true">
                    <svg viewBox="0 0 32 32" width="32" height="32" fill="none" aria-hidden="true">
                      <circle cx="16" cy="16" r="15" stroke="currentColor" strokeWidth="1.5" />
                      <g ref={emblemGlyphRef} className="brand-emblem-glyph">
                        <path
                          className="brand-chevron"
                          data-pulsing={brandPulsing ? "true" : "false"}
                          d="M11 11.5L15.5 16L11 20.5"
                          stroke="currentColor"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        <path
                          className="brand-cursor-bar"
                          d="M16.5 20.5H21.5"
                          stroke="var(--accent-blue)"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                      </g>
                    </svg>
                  </span>
                </button>

                <button type="button" className="brand-title-btn" onClick={handleBrandTitleClick}>
                  <span className="brand-title">
                    {uiLang === "en" ? "Prompt Atlas" : "提示词图谱"}
                  </span>
                </button>
              </div>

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
                  className="lucky-draw-btn"
                  data-spinning={diceSpinning ? "true" : "false"}
                  aria-label={uiLang === "en" ? "Lucky prompt draw" : "随机抽一条精选提示词"}
                  title={uiLang === "en" ? "Lucky prompt draw" : "盲盒手气：随机抽一条"}
                  onPointerEnter={preloadReader}
                  onFocus={preloadReader}
                  onClick={(event) => handleLuckyDraw(event.currentTarget, 150)}
                >
                  <Dices size={17} strokeWidth={1.75} aria-hidden="true" />
                  {diceBurstKey > 0 && (
                    <span key={diceBurstKey} className="dice-confetti-burst" aria-hidden="true">
                      {DICE_CONFETTI_INDICES.map((idx) => (
                        <span key={idx} className="dice-confetti-pixel" />
                      ))}
                    </span>
                  )}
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
                  ref={themeToggleRef}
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
                  onClick={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const isPointer = event.clientX !== 0 || event.clientY !== 0;
                    handleToggleTheme(
                      isPointer
                        ? { x: event.clientX, y: event.clientY }
                        : { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 },
                    );
                  }}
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
                <h1
                  ref={editorialTitleRef}
                  className="editorial-title"
                  onDoubleClick={() => handleLuckyDraw()}
                >
                  <ScrambleTitle
                    text={
                      uiLang === "en"
                        ? "Prompts for Building Better Software"
                        : "面向软件开发的精选提示词"
                    }
                    lang={uiLang}
                  />
                </h1>
                {heroPetMounted && (
                  <HeroPixelPet
                    uiLang={uiLang}
                    titleRef={editorialTitleRef}
                    paused={isModalOpen}
                    exiting={!heroPetActive}
                    onRequestDismiss={dismissHeroPet}
                  />
                )}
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
                onSelectTrigger={(trigger) => {
                  playTick();
                  updateFilters(trigger, activeDomain);
                }}
                onSelectDomain={(domain) => {
                  playTick();
                  updateFilters(activeTrigger, domain, activeSort);
                }}
                onSelectSort={(sort) => {
                  playTick();
                  updateFilters(activeTrigger, activeDomain, sort);
                }}
                onToggleDirectory={() => setDirectoryOpen((prev) => !prev)}
                onClearAuthor={() => handleSelectAuthor("all")}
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
                          isHearted={heartedSlugs.has(item.slug)}
                          onToggleBookmark={handleToggleBookmark}
                          onToggleHeart={handleToggleHeart}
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
                          isHearted={heartedSlugs.has(item.slug)}
                          onToggleBookmark={handleToggleBookmark}
                          onToggleHeart={handleToggleHeart}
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

              <footer className="colophon-bar">
                <button
                  type="button"
                  className="colophon-trigger tabular-nums"
                  onPointerEnter={preloadColophon}
                  onFocus={preloadColophon}
                  onClick={(event) => openColophon(event.currentTarget)}
                >
                  {uiLang === "en"
                    ? `${dataset.counts.total} bilingual prompts · ${orderedAuthors.length} creators · Colophon · ${discoveredEggs.size}/${SECRETS_CATALOG.length}`
                    : `${dataset.counts.total} 条精选 · ${orderedAuthors.length} 位创作者 · 策展手记 · ${discoveredEggs.size}/${SECRETS_CATALOG.length}`}
                </button>
              </footer>
            </div>
          </main>

          {!heroPetMounted && (
            <PixelWalkerStage
              uiLang={uiLang}
              patrolActive={overdrive}
              paused={isModalOpen}
              dockVisible={isDockVisible}
              onWalkerBoop={handleWalkerBoop}
              onLuckyDraw={() => handleLuckyDraw()}
            />
          )}
        </div>
      </div>

      <FloatingDock
        visible={isDockVisible}
        uiLang={uiLang}
        activeTrigger={activeTrigger}
        filteredCount={filteredItems.length}
        triggerCounts={triggerCounts}
        authors={orderedAuthors}
        activeAuthor={activeAuthor}
        activeAuthorProfile={activeAuthorProfile}
        topCreators={TOP_CREATOR_PREVIEW}
        onSelectTrigger={handleSelectTriggerFromDock}
        onSelectAuthor={handleSelectAuthorFromDock}
        onOpenPalette={openPalette}
        onPreloadPalette={preloadPalette}
        onScrollTop={handleScrollTop}
      />

      {readerActivated && (
        <Suspense fallback={null}>
          <LazyPromptReader
            item={activeItem}
            uiLang={uiLang}
            initialVariant={readerInitialVariant}
            initialUrlVars={readerInitialUrlVars}
            isSaved={activeItem ? savedSlugs.has(activeItem.slug) : false}
            escapeDisabled={paletteOpen || shortcutHelpOpen || colophonOpen}
            currentIndex={activeItemIndex}
            totalCount={filteredItems.length}
            navDirection={readerNavDirection}
            onToggleBookmark={handleToggleBookmark}
            onSelectAuthor={handleSelectAuthorFromReader}
            onStep={handleStepReader}
            onClose={handleCloseReader}
            onSelectSlug={handleSelectFromReader}
            onExitComplete={handleReaderExitComplete}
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

      {colophonMountedOnce && (
        <Suspense fallback={null}>
          <LazyColophonDialog
            open={colophonOpen}
            uiLang={uiLang}
            discoveredEggs={discoveredEggs}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            onSelectTrigger={handleSelectTriggerFromColophon}
            onClose={closeColophon}
            onExitComplete={handleColophonExitComplete}
          />
        </Suspense>
      )}

      <Toaster
        theme={theme}
        position="bottom-right"
        className={isMobileReaderActive ? "atlas-toaster atlas-toaster-top" : "atlas-toaster"}
        visibleToasts={2}
        style={{ zIndex: 70 }}
        offset={
          isMobileReaderActive
            ? {
                top: "calc(12px + env(safe-area-inset-top, 0px))",
                left: "calc(16px + env(safe-area-inset-left, 0px))",
                right: "calc(16px + env(safe-area-inset-right, 0px))",
              }
            : {
                bottom:
                  isMobileViewport && isDockVisible
                    ? "calc(76px + env(safe-area-inset-bottom, 0px))"
                    : "calc(24px + env(safe-area-inset-bottom, 0px))",
                right: "calc(24px + env(safe-area-inset-right, 0px))",
                left: "24px",
              }
        }
        mobileOffset={
          isMobileReaderActive
            ? {
                top: "calc(12px + env(safe-area-inset-top, 0px))",
                left: "calc(16px + env(safe-area-inset-left, 0px))",
                right: "calc(16px + env(safe-area-inset-right, 0px))",
              }
            : {
                bottom: isDockVisible
                  ? "calc(76px + env(safe-area-inset-bottom, 0px))"
                  : "calc(16px + env(safe-area-inset-bottom, 0px))",
                left: "calc(16px + env(safe-area-inset-left, 0px))",
                right: "calc(16px + env(safe-area-inset-right, 0px))",
              }
        }
        toastOptions={{
          duration: 2200,
          classNames: {
            toast: "atlas-toast",
          },
        }}
      />
    </>
  );
}
