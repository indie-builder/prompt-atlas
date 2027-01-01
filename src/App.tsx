import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  GalleryHorizontalEnd,
  LayoutGrid,
  Moon,
  Search,
  Sun,
} from "lucide-react";
import { MotionConfig, motion } from "motion/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Toaster } from "sonner";
import { AsciiAtmosphere } from "./components/AsciiAtmosphere";
import { CommandPalette } from "./components/CommandPalette";
import { PromptCard } from "./components/PromptCard";
import { PromptReader } from "./components/PromptReader";
import {
  dataset,
  filterPrompts,
  getOrderedDomains,
  orderedDomains,
  orderedTriggers,
  promptBySlug,
} from "./lib/dataset";
import {
  formatDomainLabel,
  formatTriggerLabel,
  GUIDES_FILTER,
  type UiLang,
} from "./lib/labels";

type ThemeMode = "light" | "dark";
type GalleryLayout = "rail" | "grid";

interface UrlState {
  trigger: string;
  domain: string;
  slug: string | null;
}

interface FloatingTooltipState {
  id: string;
  text: string;
  x: number;
  y: number;
  instant: boolean;
}

const ALL_TRIGGER_OPTIONS: readonly string[] = [
  "all",
  ...orderedTriggers,
  GUIDES_FILTER,
];

function isValidTrigger(value: string | null): value is string {
  return value !== null && ALL_TRIGGER_OPTIONS.includes(value);
}

function isValidDomain(value: string | null): value is string {
  return value !== null && (value === "all" || orderedDomains.includes(value));
}

function readUrlState(): UrlState {
  if (typeof window === "undefined") {
    return { trigger: "all", domain: "all", slug: null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawTrigger = params.get("trigger");
  const rawDomain = params.get("domain");
  const queryPrompt = params.get("prompt");
  const hashPrompt = window.location.hash.startsWith("#prompt=")
    ? decodeURIComponent(window.location.hash.slice("#prompt=".length))
    : null;
  const candidateSlug = queryPrompt ?? hashPrompt;

  return {
    trigger: isValidTrigger(rawTrigger) ? rawTrigger : "all",
    domain: isValidDomain(rawDomain) ? rawDomain : "all",
    slug: candidateSlug && promptBySlug.has(candidateSlug) ? candidateSlug : null,
  };
}

function buildUrl(state: UrlState): string {
  const params = new URLSearchParams();
  if (state.trigger !== "all") params.set("trigger", state.trigger);
  if (state.domain !== "all") params.set("domain", state.domain);
  if (state.slug) params.set("prompt", state.slug);
  const query = params.toString();
  return query ? `${window.location.pathname}?${query}` : window.location.pathname;
}

function readInitialTheme(): ThemeMode {
  if (typeof document === "undefined") return "light";
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

function readInitialLang(): UiLang {
  if (typeof document === "undefined") return "zh";
  return document.documentElement.dataset.lang === "en" ? "en" : "zh";
}

function applyThemeToDocument(theme: ThemeMode): void {
  document.documentElement.dataset.theme = theme;
  const color = theme === "dark" ? "#202020" : "#FFFFFF";
  const metas = document.querySelectorAll('meta[name="theme-color"]');
  metas.forEach((meta) => {
    meta.setAttribute("content", color);
  });
}

function applyLangToDocument(lang: UiLang): void {
  document.documentElement.dataset.lang = lang;
  document.documentElement.lang = lang === "en" ? "en" : "zh-CN";
  document.title = lang === "en" ? "Prompt Atlas" : "提示词图谱";
}

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === "INPUT" ||
    tag === "TEXTAREA" ||
    tag === "SELECT" ||
    target.isContentEditable
  );
}

export function App() {
  const initialUrl = useMemo(() => readUrlState(), []);
  const [activeTrigger, setActiveTrigger] = useState<string>(initialUrl.trigger);
  const [activeDomain, setActiveDomain] = useState<string>(initialUrl.domain);
  const [activeSlug, setActiveSlug] = useState<string | null>(initialUrl.slug);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => readInitialTheme());
  const [uiLang, setUiLang] = useState<UiLang>(() => readInitialLang());
  const [layoutMode, setLayoutMode] = useState<GalleryLayout>("rail");
  const [animateInitialCards, setAnimateInitialCards] = useState(true);
  const [triggerTooltip, setTriggerTooltip] = useState<FloatingTooltipState | null>(null);
  const [canScrollPrev, setCanScrollPrev] = useState(false);
  const [canScrollNext, setCanScrollNext] = useState(true);

  const railViewportRef = useRef<HTMLDivElement | null>(null);
  const tabButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const readerReturnFocusRef = useRef<HTMLElement | null>(null);
  const paletteReturnFocusRef = useRef<HTMLElement | null>(null);
  const tooltipOpenTimerRef = useRef<number | null>(null);
  const tooltipWarmUntilRef = useRef<number>(0);

  const filteredItems = useMemo(
    () => filterPrompts(dataset.items, activeTrigger, activeDomain),
    [activeTrigger, activeDomain],
  );

  const sortedDomains = useMemo(() => getOrderedDomains(uiLang), [uiLang]);
  const activeItem = activeSlug ? (promptBySlug.get(activeSlug) ?? null) : null;
  const hasActiveFilters = activeTrigger !== "all" || activeDomain !== "all";

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setAnimateInitialCards(false);
    }, 460);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    return () => {
      if (tooltipOpenTimerRef.current !== null) {
        window.clearTimeout(tooltipOpenTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    function handlePopState() {
      const next = readUrlState();
      setActiveTrigger(next.trigger);
      setActiveDomain(next.domain);
      setActiveSlug(next.slug);
      setAnimateInitialCards(false);
    }
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const updateRailScrollEdges = useCallback(() => {
    const viewport = railViewportRef.current;
    if (!viewport) return;
    const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
    setCanScrollPrev(viewport.scrollLeft > 4);
    setCanScrollNext(viewport.scrollLeft < maxScroll - 4);
  }, []);

  useEffect(() => {
    if (layoutMode !== "rail") return;
    const viewport = railViewportRef.current;
    if (!viewport) return;
    viewport.scrollLeft = 0;
    const frameId = window.requestAnimationFrame(updateRailScrollEdges);
    window.addEventListener("resize", updateRailScrollEdges, { passive: true });
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("resize", updateRailScrollEdges);
    };
  }, [layoutMode, activeTrigger, activeDomain, filteredItems.length, updateRailScrollEdges]);

  useEffect(() => {
    if (layoutMode !== "rail") return;
    const viewport = railViewportRef.current;
    if (!viewport) return;
    function handleWheel(event: WheelEvent) {
      if (!viewport) return;
      if (activeItem || paletteOpen) return;
      if (event.ctrlKey || Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
      const maxScroll = viewport.scrollWidth - viewport.clientWidth;
      if (maxScroll <= 0) return;
      const goingRight = event.deltaY > 0;
      const atStart = viewport.scrollLeft <= 0;
      const atEnd = viewport.scrollLeft >= maxScroll - 1;
      if ((goingRight && atEnd) || (!goingRight && atStart)) return;
      event.preventDefault();
      viewport.scrollLeft += event.deltaY;
    }
    viewport.addEventListener("wheel", handleWheel, { passive: false });
    return () => viewport.removeEventListener("wheel", handleWheel);
  }, [layoutMode, activeItem, paletteOpen]);

  function stepRail(direction: -1 | 1) {
    const viewport = railViewportRef.current;
    if (!viewport) return;
    const firstEntry = viewport.querySelector<HTMLElement>(".timeline-entry");
    const stepSize = firstEntry ? firstEntry.getBoundingClientRect().width : 380;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    viewport.scrollBy({
      left: direction * stepSize,
      behavior: reduced ? "auto" : "smooth",
    });
  }

  const hideTriggerTooltip = useCallback(() => {
    if (tooltipOpenTimerRef.current !== null) {
      window.clearTimeout(tooltipOpenTimerRef.current);
      tooltipOpenTimerRef.current = null;
    }
    setTriggerTooltip((prev) => {
      if (prev) {
        tooltipWarmUntilRef.current = performance.now() + 260;
      }
      return null;
    });
  }, []);

  const showTriggerTooltip = useCallback(
    (trigger: string, target: HTMLElement, immediate: boolean) => {
      if (tooltipOpenTimerRef.current !== null) {
        window.clearTimeout(tooltipOpenTimerRef.current);
        tooltipOpenTimerRef.current = null;
      }
      const rect = target.getBoundingClientRect();
      const clampedX = Math.max(48, Math.min(window.innerWidth - 48, rect.left + rect.width / 2));
      const y = rect.bottom + 8;
      const counterpartLang: UiLang = uiLang === "zh" ? "en" : "zh";
      const text = formatTriggerLabel(trigger, counterpartLang);
      const isWarm =
        immediate || performance.now() < tooltipWarmUntilRef.current || triggerTooltip !== null;

      if (isWarm) {
        setTriggerTooltip({ id: trigger, text, x: clampedX, y, instant: true });
        return;
      }
      tooltipOpenTimerRef.current = window.setTimeout(() => {
        setTriggerTooltip({ id: trigger, text, x: clampedX, y, instant: false });
        tooltipOpenTimerRef.current = null;
      }, 120);
    },
    [uiLang, triggerTooltip],
  );

  useEffect(() => {
    if (!triggerTooltip) return;
    window.addEventListener("scroll", hideTriggerTooltip, { passive: true });
    return () => window.removeEventListener("scroll", hideTriggerTooltip);
  }, [triggerTooltip, hideTriggerTooltip]);

  const openPalette = useCallback(
    (returnFocusEl: HTMLElement | null) => {
      hideTriggerTooltip();
      paletteReturnFocusRef.current = returnFocusEl;
      setPaletteOpen(true);
    },
    [hideTriggerTooltip],
  );

  const closePalette = useCallback(() => {
    setPaletteOpen(false);
    const target = paletteReturnFocusRef.current;
    paletteReturnFocusRef.current = null;
    if (target && target.isConnected) {
      window.requestAnimationFrame(() => target.focus());
    }
  }, []);

  useEffect(() => {
    function handleGlobalKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (paletteOpen) {
          closePalette();
        } else {
          const active =
            document.activeElement instanceof HTMLElement
              ? document.activeElement
              : null;
          openPalette(active);
        }
        return;
      }
      if (
        event.key === "/" &&
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        !paletteOpen &&
        !isEditableElement(event.target)
      ) {
        event.preventDefault();
        const active =
          document.activeElement instanceof HTMLElement
            ? document.activeElement
            : null;
        openPalette(active);
      }
    }
    window.addEventListener("keydown", handleGlobalKeyDown);
    return () => window.removeEventListener("keydown", handleGlobalKeyDown);
  }, [paletteOpen, openPalette, closePalette]);

  function updateFilters(nextTrigger: string, nextDomain: string) {
    setAnimateInitialCards(false);
    setActiveTrigger(nextTrigger);
    setActiveDomain(nextDomain);
    window.history.replaceState(
      null,
      "",
      buildUrl({ trigger: nextTrigger, domain: nextDomain, slug: activeSlug }),
    );
  }

  function handleResetFilters() {
    updateFilters("all", "all");
  }

  function handleOpenPrompt(slug: string, triggerEl: HTMLElement | null) {
    if (!promptBySlug.has(slug)) return;
    hideTriggerTooltip();
    if (triggerEl) {
      readerReturnFocusRef.current = triggerEl;
    }
    setActiveSlug(slug);
    window.history.pushState(
      null,
      "",
      buildUrl({ trigger: activeTrigger, domain: activeDomain, slug }),
    );
  }

  const handleCloseReader = useCallback(() => {
    setActiveSlug(null);
    window.history.pushState(
      null,
      "",
      buildUrl({ trigger: activeTrigger, domain: activeDomain, slug: null }),
    );
    const target = readerReturnFocusRef.current;
    readerReturnFocusRef.current = null;
    if (target && target.isConnected) {
      window.requestAnimationFrame(() => target.focus());
    }
  }, [activeTrigger, activeDomain]);

  const handleSelectFromReader = useCallback(
    (slug: string) => {
      if (!promptBySlug.has(slug)) return;
      setActiveSlug(slug);
      window.history.pushState(
        null,
        "",
        buildUrl({ trigger: activeTrigger, domain: activeDomain, slug }),
      );
    },
    [activeTrigger, activeDomain],
  );

  const handleSelectFromPalette = useCallback(
    (slug: string) => {
      setPaletteOpen(false);
      if (!promptBySlug.has(slug)) return;
      readerReturnFocusRef.current = paletteReturnFocusRef.current;
      paletteReturnFocusRef.current = null;
      setActiveSlug(slug);
      window.history.pushState(
        null,
        "",
        buildUrl({ trigger: activeTrigger, domain: activeDomain, slug }),
      );
    },
    [activeTrigger, activeDomain],
  );

  function handleToggleTheme() {
    const next: ThemeMode = theme === "dark" ? "light" : "dark";
    setTheme(next);
    applyThemeToDocument(next);
    try {
      window.localStorage.setItem("prompt-atlas-theme", next);
    } catch {
      return;
    }
  }

  function handleToggleLang() {
    hideTriggerTooltip();
    const next: UiLang = uiLang === "zh" ? "en" : "zh";
    setUiLang(next);
    applyLangToDocument(next);
    try {
      window.localStorage.setItem("prompt-atlas-lang", next);
    } catch {
      return;
    }
  }

  function handleTriggerTabKeyDown(
    event: React.KeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) {
    let nextIndex = -1;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % ALL_TRIGGER_OPTIONS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + ALL_TRIGGER_OPTIONS.length) % ALL_TRIGGER_OPTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = ALL_TRIGGER_OPTIONS.length - 1;
    }
    if (nextIndex < 0) return;
    const nextTrigger = ALL_TRIGGER_OPTIONS[nextIndex];
    if (!nextTrigger) return;
    event.preventDefault();
    updateFilters(nextTrigger, activeDomain);
    const nextBtn = tabButtonRefs.current.get(nextTrigger);
    if (nextBtn) {
      nextBtn.focus();
      showTriggerTooltip(nextTrigger, nextBtn, true);
    }
  }

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (activeTrigger !== "all") {
      parts.push(formatTriggerLabel(activeTrigger, uiLang));
    }
    if (activeDomain !== "all") {
      parts.push(formatDomainLabel(activeDomain, uiLang));
    }
    return parts.join(" / ");
  }, [activeTrigger, activeDomain, uiLang]);

  return (
    <MotionConfig reducedMotion="user">
      <AsciiAtmosphere theme={theme} />

      <div className="page-shell">
        <header className="masthead">
          <div className="masthead-inner">
            <button
              type="button"
              className="brand-button"
              onClick={handleResetFilters}
            >
              <span className="brand-emblem" aria-hidden="true">
                <svg viewBox="0 0 32 32" width="32" height="32" fill="none">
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
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
              <h1 className="brand-title">
                {uiLang === "en" ? "Prompt Atlas" : "提示词图谱"}
              </h1>
            </button>

            <div className="masthead-actions">
              <button
                type="button"
                className="search-trigger"
                aria-label={uiLang === "en" ? "Search prompts" : "搜索提示词"}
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
                aria-label={
                  uiLang === "zh" ? "Switch interface to English" : "切换界面为中文"
                }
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

        <main className="main-workspace">
          <section
            className="filter-strip-container"
            aria-label={uiLang === "en" ? "Filter prompts" : "筛选提示词"}
          >
            <div className="filter-bar">
              <div className="trigger-strip-wrap">
                <div
                  className="trigger-strip"
                  role="tablist"
                  aria-label={uiLang === "en" ? "Engineering moment" : "研发场景"}
                  onScroll={hideTriggerTooltip}
                  onPointerLeave={(event) => {
                    if (event.pointerType === "mouse") hideTriggerTooltip();
                  }}
                >
                  {ALL_TRIGGER_OPTIONS.map((trigger, index) => {
                    const selected = trigger === activeTrigger;
                    const label = formatTriggerLabel(trigger, uiLang);
                    return (
                      <button
                        key={trigger}
                        ref={(node) => {
                          if (node) {
                            tabButtonRefs.current.set(trigger, node);
                          } else {
                            tabButtonRefs.current.delete(trigger);
                          }
                        }}
                        type="button"
                        role="tab"
                        aria-selected={selected}
                        tabIndex={selected ? 0 : -1}
                        className="trigger-pill"
                        onPointerEnter={(event) => {
                          if (event.pointerType === "mouse") {
                            showTriggerTooltip(trigger, event.currentTarget, false);
                          }
                        }}
                        onFocus={(event) => {
                          if (event.currentTarget.matches(":focus-visible")) {
                            showTriggerTooltip(trigger, event.currentTarget, true);
                          }
                        }}
                        onBlur={hideTriggerTooltip}
                        onClick={() => updateFilters(trigger, activeDomain)}
                        onKeyDown={(event) => handleTriggerTabKeyDown(event, index)}
                      >
                        {selected && (
                          <motion.span
                            layoutId="active-trigger"
                            className="trigger-pill-bg"
                            transition={{ type: "spring", duration: 0.26, bounce: 0 }}
                          />
                        )}
                        <span className="trigger-pill-label">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="filter-controls">
                <button
                  type="button"
                  className={
                    hasActiveFilters
                      ? "reset-filter-btn"
                      : "reset-filter-btn reset-filter-btn-hidden"
                  }
                  disabled={!hasActiveFilters}
                  aria-hidden={!hasActiveFilters}
                  tabIndex={hasActiveFilters ? 0 : -1}
                  onClick={handleResetFilters}
                >
                  {uiLang === "en" ? "Reset" : "重置"}
                </button>

                <div className="domain-select-wrap">
                  <label htmlFor="domain-filter" className="sr-only">
                    {uiLang === "en" ? "Filter by domain" : "按领域筛选"}
                  </label>
                  <select
                    id="domain-filter"
                    className="domain-select"
                    value={activeDomain}
                    onChange={(event) =>
                      updateFilters(activeTrigger, event.target.value)
                    }
                  >
                    <option value="all">
                      {uiLang === "en" ? "All domains" : "全部领域"}
                    </option>
                    {sortedDomains.map((domain) => (
                      <option key={domain} value={domain}>
                        {formatDomainLabel(domain, uiLang)}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    size={14}
                    strokeWidth={1.8}
                    className="domain-select-chevron"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>
          </section>

          {filteredItems.length > 0 ? (
            layoutMode === "rail" ? (
              <section
                className="timeline-section"
                aria-label={uiLang === "en" ? "Prompt gallery" : "提示词长廊"}
              >
                <div
                  ref={railViewportRef}
                  className="timeline-viewport"
                  onScroll={updateRailScrollEdges}
                >
                  <ol className="timeline-entries">
                    {filteredItems.map((item, index) => (
                      <li key={item.slug} className="timeline-entry">
                        <PromptCard
                          item={item}
                          index={index}
                          animateInitial={animateInitialCards}
                          uiLang={uiLang}
                          layoutMode="rail"
                          onOpen={handleOpenPrompt}
                        />
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            ) : (
              <section
                className="grid-section"
                aria-label={uiLang === "en" ? "Prompt library" : "提示词列表"}
              >
                <div className="prompt-grid">
                  {filteredItems.map((item, index) => (
                    <PromptCard
                      key={item.slug}
                      item={item}
                      index={index}
                      animateInitial={animateInitialCards}
                      uiLang={uiLang}
                      layoutMode="grid"
                      onOpen={handleOpenPrompt}
                    />
                  ))}
                </div>
              </section>
            )
          ) : (
            <section className="grid-section">
              <div className="empty-state">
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
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleResetFilters}
                >
                  {uiLang === "en" ? "Clear filters" : "清空筛选"}
                </button>
              </div>
            </section>
          )}

          <footer className="timeline-footer">
            <div className="footer-left">
              <span className="footer-count tabular-nums">
                {uiLang === "en"
                  ? `${filteredItems.length} / ${dataset.counts.total} prompts`
                  : `${filteredItems.length} / ${dataset.counts.total} 篇`}
              </span>

              <button
                type="button"
                className="layout-mode-btn"
                aria-label={
                  layoutMode === "rail"
                    ? uiLang === "en"
                      ? "Switch to grid view"
                      : "切换为网格视图"
                    : uiLang === "en"
                      ? "Switch to rail view"
                      : "切换为时间轴长廊视图"
                }
                aria-pressed={layoutMode === "grid"}
                onClick={() =>
                  setLayoutMode((prev) => (prev === "rail" ? "grid" : "rail"))
                }
              >
                {layoutMode === "rail" ? (
                  <>
                    <LayoutGrid size={15} strokeWidth={1.6} aria-hidden="true" />
                    <span>{uiLang === "en" ? "Grid" : "网格"}</span>
                  </>
                ) : (
                  <>
                    <GalleryHorizontalEnd size={15} strokeWidth={1.6} aria-hidden="true" />
                    <span>{uiLang === "en" ? "Rail" : "长廊"}</span>
                  </>
                )}
              </button>
            </div>

            {layoutMode === "rail" && filteredItems.length > 0 && (
              <div className="rail-nav-controls">
                <button
                  type="button"
                  className="rail-step-btn rail-step-prev"
                  aria-label={uiLang === "en" ? "Previous prompt" : "向左浏览"}
                  disabled={!canScrollPrev}
                  onClick={() => stepRail(-1)}
                >
                  <ArrowLeft size={18} strokeWidth={1.6} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  className="rail-step-btn rail-step-next"
                  aria-label={uiLang === "en" ? "Next prompt" : "向右浏览"}
                  disabled={!canScrollNext}
                  onClick={() => stepRail(1)}
                >
                  <ArrowRight size={18} strokeWidth={1.6} aria-hidden="true" />
                </button>
              </div>
            )}
          </footer>
        </main>
      </div>

      {triggerTooltip && (
        <div
          role="tooltip"
          className="floating-counterpart-tooltip"
          data-instant={triggerTooltip.instant ? "true" : "false"}
          style={{ left: `${triggerTooltip.x}px`, top: `${triggerTooltip.y}px` }}
        >
          {triggerTooltip.text}
        </div>
      )}

      <PromptReader
        item={activeItem}
        uiLang={uiLang}
        escapeDisabled={paletteOpen}
        onClose={handleCloseReader}
        onSelectSlug={handleSelectFromReader}
      />

      <CommandPalette
        open={paletteOpen}
        items={dataset.items}
        uiLang={uiLang}
        onClose={closePalette}
        onSelect={handleSelectFromPalette}
      />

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
          duration: 2000,
          style: {
            fontFamily: "var(--font-sans)",
            borderRadius: "10px",
          },
        }}
      />
    </MotionConfig>
  );
}
