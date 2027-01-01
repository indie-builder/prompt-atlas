import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { UiLang } from "../lib/labels";
import { PixelWalkerSprite, type WalkerDirection, type WalkerStep } from "./PixelWalkerSprite";

interface PixelWalkerStageProps {
  uiLang: UiLang;
  patrolActive: boolean;
  paused: boolean;
  dockVisible: boolean;
}

type ClickTagKind = "top" | "wave" | null;

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const WALKER_WIDTH = 28;
const EDGE_MARGIN = 24;
const HOME_RIGHT_OFFSET = 64;
const BOTTOM_THRESHOLD_PX = 40;
const MIN_SCROLLABLE_PX = 120;
const TROT_SPEED = 115;
const PATROL_SPEED = 66;
const STEP_STRIDE_PX = 14;
const TURN_PAUSE_MS = 850;

function readScrollStatus(): { atBottom: boolean; scrolledDown: boolean } {
  if (typeof window === "undefined") {
    return { atBottom: false, scrolledDown: false };
  }
  const docHeight = document.documentElement.scrollHeight;
  const maxScroll = Math.max(0, docHeight - window.innerHeight);
  const atBottom =
    maxScroll > MIN_SCROLLABLE_PX &&
    window.scrollY + window.innerHeight >= docHeight - BOTTOM_THRESHOLD_PX;
  return { atBottom, scrolledDown: window.scrollY > MIN_SCROLLABLE_PX };
}

function getHomeX(): number {
  if (typeof window === "undefined") return 120;
  return Math.max(EDGE_MARGIN, window.innerWidth - HOME_RIGHT_OFFSET);
}

export function PixelWalkerStage({
  uiLang,
  patrolActive,
  paused,
  dockVisible,
}: PixelWalkerStageProps) {
  const [atBottom, setAtBottom] = useState(false);
  const [scrolledDown, setScrolledDown] = useState(false);
  const [facing, setFacing] = useState<WalkerDirection>("left");
  const [step, setStep] = useState<WalkerStep>(0);
  const [hopping, setHopping] = useState(false);
  const [clickTag, setClickTag] = useState<ClickTagKind>(null);

  const anchorRef = useRef<HTMLDivElement | null>(null);
  const xRef = useRef<number>(getHomeX());
  const dirRef = useRef<WalkerDirection>("left");
  const stepRef = useRef<WalkerStep>(0);
  const stridePxRef = useRef<number>(0);
  const pauseUntilRef = useRef<number>(0);
  const tagTimerRef = useRef<number | null>(null);
  const hopTimerRef = useRef<number | null>(null);
  const wasActiveRef = useRef<boolean>(false);

  useEffect(() => {
    function syncScroll() {
      const next = readScrollStatus();
      setAtBottom((prev) => (prev === next.atBottom ? prev : next.atBottom));
      setScrolledDown((prev) => (prev === next.scrolledDown ? prev : next.scrolledDown));
    }
    syncScroll();
    window.addEventListener("scroll", syncScroll, { passive: true });
    window.addEventListener("resize", syncScroll, { passive: true });
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncScroll) : null;
    observer?.observe(document.documentElement);
    return () => {
      window.removeEventListener("scroll", syncScroll);
      window.removeEventListener("resize", syncScroll);
      observer?.disconnect();
    };
  }, []);

  const active = patrolActive || atBottom;

  useLayoutEffect(() => {
    if (!active) {
      wasActiveRef.current = false;
      return;
    }
    const reduced = window.matchMedia(REDUCED_QUERY).matches;
    if (!wasActiveRef.current) {
      wasActiveRef.current = true;
      const startX = reduced ? getHomeX() : window.innerWidth + 12;
      xRef.current = startX;
      dirRef.current = "left";
      stepRef.current = 0;
      stridePxRef.current = 0;
      pauseUntilRef.current = 0;
      setFacing("left");
      setStep(0);
    }
    if (anchorRef.current) {
      anchorRef.current.style.transform = `translate3d(${xRef.current.toFixed(1)}px, 0, 0)`;
    }
  }, [active]);

  useEffect(() => {
    if (!active) return;
    const reducedQuery = window.matchMedia(REDUCED_QUERY);
    let rafId = 0;
    let glanceTimer: number | null = null;
    let lastTime = 0;
    let arrivedHome = false;

    const applyX = (nextX: number) => {
      xRef.current = nextX;
      if (anchorRef.current) {
        anchorRef.current.style.transform = `translate3d(${nextX.toFixed(1)}px, 0, 0)`;
      }
    };

    const setStepSafe = (next: WalkerStep) => {
      if (stepRef.current !== next) {
        stepRef.current = next;
        setStep(next);
      }
    };

    const setFacingSafe = (next: WalkerDirection) => {
      if (dirRef.current !== next) {
        dirRef.current = next;
        setFacing(next);
      }
    };

    const stopTimers = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (glanceTimer !== null) {
        window.clearInterval(glanceTimer);
        glanceTimer = null;
      }
      lastTime = 0;
    };

    const startGlanceIdle = () => {
      if (glanceTimer !== null || reducedQuery.matches || paused) return;
      glanceTimer = window.setInterval(() => {
        if (document.hidden || reducedQuery.matches) return;
        setFacingSafe(dirRef.current === "left" ? "right" : "left");
      }, 2200);
    };

    const tick = (now: number) => {
      rafId = 0;
      if (paused || document.hidden || reducedQuery.matches) {
        lastTime = 0;
        return;
      }
      const dt = lastTime > 0 ? Math.min(0.05, (now - lastTime) / 1000) : 0.016;
      lastTime = now;

      const minX = EDGE_MARGIN;
      const maxX = Math.max(minX, window.innerWidth - WALKER_WIDTH - EDGE_MARGIN);
      const homeX = getHomeX();

      if (patrolActive) {
        if (now < pauseUntilRef.current) {
          setStepSafe(0);
          rafId = window.requestAnimationFrame(tick);
          return;
        }
        const delta = PATROL_SPEED * dt;
        const movingLeft = dirRef.current === "left";
        const candidateX = movingLeft ? xRef.current - delta : xRef.current + delta;
        stridePxRef.current += delta;
        setStepSafe(Math.floor(stridePxRef.current / STEP_STRIDE_PX) % 2 === 0 ? 0 : 1);

        if (movingLeft && candidateX <= minX) {
          applyX(minX);
          setStepSafe(0);
          setFacingSafe("right");
          pauseUntilRef.current = now + TURN_PAUSE_MS;
        } else if (!movingLeft && candidateX >= maxX) {
          applyX(maxX);
          setStepSafe(0);
          setFacingSafe("left");
          pauseUntilRef.current = now + TURN_PAUSE_MS;
        } else {
          applyX(candidateX);
        }
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      if (!arrivedHome) {
        const diff = homeX - xRef.current;
        if (Math.abs(diff) <= 1.5) {
          applyX(homeX);
          setStepSafe(0);
          setFacingSafe("left");
          arrivedHome = true;
          startGlanceIdle();
          return;
        }
        const move = Math.min(Math.abs(diff), TROT_SPEED * dt);
        setFacingSafe(diff < 0 ? "left" : "right");
        applyX(xRef.current + Math.sign(diff) * move);
        stridePxRef.current += move;
        setStepSafe(Math.floor(stridePxRef.current / STEP_STRIDE_PX) % 2 === 0 ? 0 : 1);
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const startMotion = () => {
      stopTimers();
      if (reducedQuery.matches) {
        applyX(getHomeX());
        setStepSafe(0);
        setFacingSafe("left");
        return;
      }
      if (paused || document.hidden) return;
      if (!patrolActive && arrivedHome) {
        startGlanceIdle();
        return;
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const handleResize = () => {
      const minX = EDGE_MARGIN;
      const maxX = Math.max(minX, window.innerWidth - WALKER_WIDTH - EDGE_MARGIN);
      if (!patrolActive && (arrivedHome || reducedQuery.matches)) {
        applyX(getHomeX());
      } else {
        applyX(Math.min(maxX, Math.max(minX, xRef.current)));
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopTimers();
      } else {
        startMotion();
      }
    };

    const handleReducedChange = () => {
      startMotion();
    };

    startMotion();
    window.addEventListener("resize", handleResize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    reducedQuery.addEventListener("change", handleReducedChange);

    return () => {
      stopTimers();
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedQuery.removeEventListener("change", handleReducedChange);
    };
  }, [active, patrolActive, paused]);

  useEffect(() => {
    return () => {
      if (tagTimerRef.current !== null) window.clearTimeout(tagTimerRef.current);
      if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
    };
  }, []);

  if (!active) return null;

  function handleWalkerClick() {
    const reduced = window.matchMedia(REDUCED_QUERY).matches;
    const isScrolled = window.scrollY > MIN_SCROLLABLE_PX;

    if (tagTimerRef.current !== null) window.clearTimeout(tagTimerRef.current);
    setClickTag(isScrolled ? "top" : "wave");
    tagTimerRef.current = window.setTimeout(() => {
      setClickTag(null);
      tagTimerRef.current = null;
    }, 800);

    if (isScrolled) {
      window.scrollTo({
        top: 0,
        behavior: reduced ? "auto" : "smooth",
      });
      return;
    }

    if (!reduced) {
      if (hopTimerRef.current !== null) window.clearTimeout(hopTimerRef.current);
      setHopping(false);
      window.requestAnimationFrame(() => {
        setHopping(true);
        hopTimerRef.current = window.setTimeout(() => {
          setHopping(false);
          hopTimerRef.current = null;
        }, 340);
      });
    }
  }

  const buttonLabel = scrolledDown
    ? uiLang === "en"
      ? "Back to top"
      : "回到顶部"
    : uiLang === "en"
      ? "Pixel walker"
      : "方块像素小人";

  const hoverTagText = scrolledDown ? (uiLang === "en" ? "Top" : "↑ 顶部") : ">_";
  const activeBubbleText =
    clickTag === "top" ? (uiLang === "en" ? "Top" : "↑ 顶部") : clickTag === "wave" ? ">_" : null;

  return (
    <div
      className="pixel-walker-stage"
      data-mode={patrolActive ? "patrol" : "bottom"}
      data-dock-visible={dockVisible ? "true" : "false"}
    >
      <div ref={anchorRef} className="pixel-walker-anchor">
        <button
          type="button"
          className="pixel-walker-btn"
          data-hopping={hopping ? "true" : "false"}
          aria-label={buttonLabel}
          title={buttonLabel}
          onClick={handleWalkerClick}
        >
          <PixelWalkerSprite facing={facing} step={step} className="pixel-walker-art" />
          <span
            className="pixel-walker-tag"
            data-visible={activeBubbleText !== null ? "true" : "false"}
            aria-hidden="true"
          >
            {activeBubbleText ?? hoverTagText}
          </span>
        </button>
      </div>
    </div>
  );
}
