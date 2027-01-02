import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { WALKER_QUIPS } from "../lib/easterEggs";
import type { UiLang } from "../lib/labels";
import { PixelWalkerSprite, type WalkerDirection, type WalkerStep } from "./PixelWalkerSprite";

interface PixelWalkerStageProps {
  uiLang: UiLang;
  patrolActive: boolean;
  paused: boolean;
  dockVisible: boolean;
  onWalkerBoop: () => void;
  onLuckyDraw: () => void;
}

type WalkerMotionKind = "idle" | "jump" | "flip";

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
const TRIPLE_CLICK_WINDOW_MS = 1200;
const BUBBLE_DURATION_MS = 2600;

function getHomeX(): number {
  if (typeof window === "undefined") return 120;
  return Math.max(EDGE_MARGIN, window.innerWidth - HOME_RIGHT_OFFSET);
}

export function PixelWalkerStage({
  uiLang,
  patrolActive,
  paused,
  dockVisible,
  onWalkerBoop,
  onLuckyDraw,
}: PixelWalkerStageProps) {
  const [atBottom, setAtBottom] = useState(false);
  const [facing, setFacing] = useState<WalkerDirection>("left");
  const [step, setStep] = useState<WalkerStep>(0);
  const [motionKind, setMotionKind] = useState<WalkerMotionKind>("idle");
  const [speechText, setSpeechText] = useState<string | null>(null);
  const [bubbleSide, setBubbleSide] = useState<"left" | "right">("right");

  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const xRef = useRef<number>(getHomeX());
  const dirRef = useRef<WalkerDirection>("left");
  const stepRef = useRef<WalkerStep>(0);
  const stridePxRef = useRef<number>(0);
  const pauseUntilRef = useRef<number>(0);
  const quipIndexRef = useRef<number>(0);
  const clickStampsRef = useRef<number[]>([]);
  const speechTimerRef = useRef<number | null>(null);
  const motionTimerRef = useRef<number | null>(null);
  const luckyTimerRef = useRef<number | null>(null);
  const wasActiveRef = useRef<boolean>(false);

  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    let isIntersecting = false;
    let hasScrollRange = false;
    const syncAtBottom = () => {
      const next = isIntersecting && hasScrollRange;
      setAtBottom((prev) => (prev === next ? prev : next));
    };
    const syncScrollRange = () => {
      hasScrollRange =
        document.documentElement.scrollHeight - window.innerHeight > MIN_SCROLLABLE_PX;
      syncAtBottom();
    };
    const io = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (!entry) return;
        isIntersecting = entry.isIntersecting;
        syncScrollRange();
      },
      { rootMargin: `0px 0px ${BOTTOM_THRESHOLD_PX}px 0px`, threshold: 0 },
    );
    io.observe(sentinel);
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncScrollRange) : null;
    ro?.observe(document.documentElement);
    window.addEventListener("resize", syncScrollRange, { passive: true });
    return () => {
      io.disconnect();
      ro?.disconnect();
      window.removeEventListener("resize", syncScrollRange);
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
      const startX = reduced
        ? getHomeX()
        : patrolActive
          ? window.innerWidth >= 768
            ? Math.max(EDGE_MARGIN, window.innerWidth - 420)
            : getHomeX()
          : window.innerWidth + 12;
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
  }, [active, patrolActive]);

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
      if (speechTimerRef.current !== null) window.clearTimeout(speechTimerRef.current);
      if (motionTimerRef.current !== null) window.clearTimeout(motionTimerRef.current);
      if (luckyTimerRef.current !== null) window.clearTimeout(luckyTimerRef.current);
    };
  }, []);

  function triggerMotion(kind: "jump" | "flip", durationMs: number) {
    if (window.matchMedia(REDUCED_QUERY).matches) return;
    if (motionTimerRef.current !== null) window.clearTimeout(motionTimerRef.current);
    setMotionKind("idle");
    window.requestAnimationFrame(() => {
      setMotionKind(kind);
      motionTimerRef.current = window.setTimeout(() => {
        setMotionKind("idle");
        motionTimerRef.current = null;
      }, durationMs);
    });
  }

  function showBubble(message: string) {
    if (speechTimerRef.current !== null) window.clearTimeout(speechTimerRef.current);
    setSpeechText(message);
    speechTimerRef.current = window.setTimeout(() => {
      setSpeechText(null);
      speechTimerRef.current = null;
    }, BUBBLE_DURATION_MS);
  }

  function handleWalkerClick() {
    onWalkerBoop();
    setBubbleSide(xRef.current < 260 ? "left" : "right");
    const now = performance.now();
    const recent = clickStampsRef.current.filter((stamp) => now - stamp <= TRIPLE_CLICK_WINDOW_MS);
    recent.push(now);

    if (recent.length >= 3) {
      clickStampsRef.current = [];
      triggerMotion("flip", 440);
      showBubble(uiLang === "en" ? "Flip bonus! Rolling a gem →" : "翻跟头成功！送你一条精选 →");
      if (luckyTimerRef.current !== null) window.clearTimeout(luckyTimerRef.current);
      luckyTimerRef.current = window.setTimeout(() => {
        luckyTimerRef.current = null;
        onLuckyDraw();
      }, 280);
      return;
    }

    clickStampsRef.current = recent;
    triggerMotion("jump", 340);
    const quip = WALKER_QUIPS[quipIndexRef.current % WALKER_QUIPS.length];
    quipIndexRef.current += 1;
    if (quip) {
      showBubble(uiLang === "en" ? quip.en : quip.zh);
    }
  }

  const buttonLabel = uiLang === "en" ? "Boop the pixel walker mascot" : "戳一戳方块像素小人";

  return (
    <>
      <div ref={sentinelRef} className="pixel-walker-sentinel" aria-hidden="true" />
      {active && (
        <div
          className="pixel-walker-stage"
          data-mode={patrolActive ? "patrol" : "bottom"}
          data-dock-visible={dockVisible ? "true" : "false"}
        >
          <div ref={anchorRef} className="pixel-walker-anchor">
            <button
              type="button"
              className="pixel-walker-hit"
              data-motion={motionKind}
              aria-label={buttonLabel}
              title={buttonLabel}
              onClick={handleWalkerClick}
            >
              <PixelWalkerSprite facing={facing} step={step} className="pixel-walker-art" />
              {speechText && (
                <span
                  className="walker-speech-bubble"
                  data-side={bubbleSide}
                  role="status"
                  aria-live="polite"
                >
                  {speechText}
                </span>
              )}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
