import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { UiLang } from "../lib/labels";

interface RopeWalkerTrackProps {
  uiLang: UiLang;
}

type MotionState = "idle" | "sliding" | "climbing";
type BubbleKind = "top" | "prompt" | null;

interface AnimState {
  targetProgress: number;
  currentProgress: number;
  sway: number;
  swayVelocity: number;
  lastScrollY: number;
  lastScrollTime: number;
  lastFrameTime: number;
  lastDir: "down" | "up";
  climbTravelPx: number;
  stepFrame: 0 | 1;
  motion: MotionState;
  rafId: number;
  railHeight: number;
  reducedMotion: boolean;
  wideViewport: boolean;
}

interface DragState {
  pointerId: number;
  startY: number;
  grabOffsetY: number;
  dragged: boolean;
}

const RAIL_WIDTH = 38;
const CENTER_X = 25;
const ROPE_TOP = 11;
const ROPE_BOTTOM_PAD = 11;
const WALKER_HALF_HEIGHT = 16;
const WALKER_EDGE_PAD = 32;
const MIN_SCROLLABLE_PX = 24;
const MAX_SWAY_PX = 4.5;
const TOP_THRESHOLD = 0.08;
const DRAG_THRESHOLD_PX = 5;
const WIDE_MEDIA_QUERY = "(min-width: 1240px)";
const REDUCED_MEDIA_QUERY = "(prefers-reduced-motion: reduce)";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function readPageScroll(): { maxScroll: number; scrollable: boolean; progress: number } {
  if (typeof window === "undefined") {
    return { maxScroll: 0, scrollable: false, progress: 0 };
  }
  const maxScroll = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const scrollable = maxScroll > MIN_SCROLLABLE_PX;
  const progress = scrollable ? clamp(window.scrollY / maxScroll, 0, 1) : 0;
  return { maxScroll, scrollable, progress };
}

function readRailHeight(trackEl: HTMLElement | null): number {
  const measured = trackEl?.clientHeight ?? 0;
  if (measured >= 100) return measured;
  if (typeof window === "undefined") return 720;
  return Math.max(120, window.innerHeight - 100);
}

function buildRopePaths(height: number, progress: number, sway: number) {
  const ropeBottom = Math.max(ROPE_TOP + 24, height - ROPE_BOTTOM_PAD);
  const minWalkerY = Math.min(WALKER_EDGE_PAD, height * 0.25);
  const maxWalkerY = Math.max(minWalkerY + 1, height - minWalkerY);
  const walkerY = minWalkerY + progress * (maxWalkerY - minWalkerY);
  const gripX = CENTER_X + sway;
  const upperMidY = (ROPE_TOP + walkerY) * 0.5;
  const lowerMidY = (walkerY + ropeBottom) * 0.5;
  const upperD = `M ${CENTER_X} ${ROPE_TOP} Q ${gripX.toFixed(2)} ${upperMidY.toFixed(2)} ${gripX.toFixed(2)} ${walkerY.toFixed(2)}`;
  const fullD = `${upperD} Q ${gripX.toFixed(2)} ${lowerMidY.toFixed(2)} ${CENTER_X} ${ropeBottom}`;
  return { fullD, upperD, walkerY };
}

export function RopeWalkerTrack({ uiLang }: RopeWalkerTrackProps) {
  const [scrollable, setScrollable] = useState<boolean>(() => readPageScroll().scrollable);
  const [railHeight, setRailHeight] = useState<number>(() => readRailHeight(null));
  const [atTop, setAtTop] = useState<boolean>(() => readPageScroll().progress <= TOP_THRESHOLD);
  const [bubbleKind, setBubbleKind] = useState<BubbleKind>(null);
  const [hopping, setHopping] = useState(false);
  const [dragging, setDragging] = useState(false);

  const trackRef = useRef<HTMLElement | null>(null);
  const basePathRef = useRef<SVGPathElement | null>(null);
  const twistPathRef = useRef<SVGPathElement | null>(null);
  const activePathRef = useRef<SVGPathElement | null>(null);
  const activeTwistPathRef = useRef<SVGPathElement | null>(null);
  const walkerAnchorRef = useRef<HTMLDivElement | null>(null);
  const walkerBtnRef = useRef<HTMLButtonElement | null>(null);
  const bubbleTimerRef = useRef<number | null>(null);
  const hopTimerRef = useRef<number | null>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressClickUntilRef = useRef<number>(0);

  const animRef = useRef<AnimState>({
    targetProgress: 0,
    currentProgress: 0,
    sway: 0,
    swayVelocity: 0,
    lastScrollY: 0,
    lastScrollTime: 0,
    lastFrameTime: 0,
    lastDir: "down",
    climbTravelPx: 0,
    stepFrame: 0,
    motion: "idle",
    rafId: 0,
    railHeight: 720,
    reducedMotion: false,
    wideViewport: false,
  });

  const paintFrame = useCallback(() => {
    const state = animRef.current;
    const { fullD, upperD, walkerY } = buildRopePaths(
      state.railHeight,
      state.currentProgress,
      state.sway,
    );
    basePathRef.current?.setAttribute("d", fullD);
    twistPathRef.current?.setAttribute("d", fullD);
    activePathRef.current?.setAttribute("d", upperD);
    activeTwistPathRef.current?.setAttribute("d", upperD);
    if (walkerAnchorRef.current) {
      const yOffset = walkerY - WALKER_HALF_HEIGHT;
      walkerAnchorRef.current.style.transform = `translate3d(${state.sway.toFixed(2)}px, ${yOffset.toFixed(2)}px, 0)`;
    }
    if (walkerBtnRef.current) {
      walkerBtnRef.current.dataset.motion = state.motion;
      walkerBtnRef.current.dataset.step = String(state.stepFrame);
    }
  }, []);

  useLayoutEffect(() => {
    const state = animRef.current;
    state.railHeight = railHeight;
    paintFrame();
  }, [railHeight, paintFrame]);

  useEffect(() => {
    const state = animRef.current;
    const reducedQuery = window.matchMedia(REDUCED_MEDIA_QUERY);
    const wideQuery = window.matchMedia(WIDE_MEDIA_QUERY);

    state.reducedMotion = reducedQuery.matches;
    state.wideViewport = wideQuery.matches;

    const initialScroll = readPageScroll();
    state.targetProgress = initialScroll.progress;
    state.currentProgress = initialScroll.progress;
    state.lastScrollY = window.scrollY;
    state.railHeight = readRailHeight(trackRef.current);
    setScrollable(initialScroll.scrollable);
    setRailHeight(state.railHeight);
    setAtTop(initialScroll.progress <= TOP_THRESHOLD);
    paintFrame();

    const stopLoop = () => {
      if (state.rafId !== 0) {
        window.cancelAnimationFrame(state.rafId);
        state.rafId = 0;
      }
      state.lastFrameTime = 0;
    };

    const step = (now: number) => {
      state.rafId = 0;
      if (state.reducedMotion || !state.wideViewport) {
        state.currentProgress = state.targetProgress;
        state.sway = 0;
        state.swayVelocity = 0;
        state.motion = "idle";
        state.lastFrameTime = 0;
        paintFrame();
        return;
      }

      const dt =
        state.lastFrameTime > 0 ? Math.min(0.05, (now - state.lastFrameTime) / 1000) : 0.016;
      state.lastFrameTime = now;

      const prevProgress = state.currentProgress;
      const diff = state.targetProgress - state.currentProgress;
      const followAlpha = 1 - Math.exp(-20 * dt);
      state.currentProgress += diff * followAlpha;

      const springAccel = -200 * state.sway - 20 * state.swayVelocity;
      state.swayVelocity += springAccel * dt;
      state.sway = clamp(state.sway + state.swayVelocity * dt, -MAX_SWAY_PX, MAX_SWAY_PX);

      const settled =
        Math.abs(state.targetProgress - state.currentProgress) < 0.0005 &&
        Math.abs(state.sway) < 0.05 &&
        Math.abs(state.swayVelocity) < 0.25;

      if (settled) {
        state.currentProgress = state.targetProgress;
        state.sway = 0;
        state.swayVelocity = 0;
        state.motion = "idle";
        state.lastFrameTime = 0;
        paintFrame();
        return;
      }

      if (diff > 0.0008) {
        state.motion = "sliding";
      } else if (diff < -0.0008) {
        state.motion = "climbing";
      } else if (now - state.lastScrollTime < 120) {
        state.motion = state.lastDir === "down" ? "sliding" : "climbing";
      } else {
        state.motion = "idle";
      }

      if (state.motion === "climbing") {
        const travel = Math.max(1, state.railHeight - WALKER_EDGE_PAD * 2);
        const stepPx = Math.abs(state.currentProgress - prevProgress) * travel;
        state.climbTravelPx += stepPx;
        state.stepFrame = Math.floor(state.climbTravelPx / 16) % 2 === 0 ? 0 : 1;
      }

      paintFrame();
      state.rafId = window.requestAnimationFrame(step);
    };

    const startLoop = () => {
      if (state.rafId === 0) {
        state.lastFrameTime = 0;
        state.rafId = window.requestAnimationFrame(step);
      }
    };

    const syncMetrics = () => {
      const nextScroll = readPageScroll();
      const nextHeight = readRailHeight(trackRef.current);
      state.railHeight = nextHeight;
      state.targetProgress = nextScroll.progress;
      setScrollable(nextScroll.scrollable);
      setRailHeight(nextHeight);
      setAtTop(nextScroll.progress <= TOP_THRESHOLD);

      if (!nextScroll.scrollable || !state.wideViewport || state.reducedMotion) {
        stopLoop();
        state.currentProgress = nextScroll.progress;
        state.sway = 0;
        state.swayVelocity = 0;
        state.motion = "idle";
        paintFrame();
        return;
      }
      if (Math.abs(state.targetProgress - state.currentProgress) >= 0.0005) {
        startLoop();
      } else {
        paintFrame();
      }
    };

    const handleScroll = () => {
      const nextScroll = readPageScroll();
      const now = performance.now();
      const deltaY = window.scrollY - state.lastScrollY;
      state.lastScrollY = window.scrollY;
      state.targetProgress = nextScroll.progress;
      setAtTop(nextScroll.progress <= TOP_THRESHOLD);

      if (!nextScroll.scrollable) {
        stopLoop();
        setScrollable(false);
        return;
      }

      if (!state.wideViewport || state.reducedMotion || dragRef.current?.dragged) {
        stopLoop();
        state.currentProgress = nextScroll.progress;
        state.sway = 0;
        state.swayVelocity = 0;
        state.motion = "idle";
        paintFrame();
        return;
      }

      if (Math.abs(deltaY) > 0.25) {
        state.lastScrollTime = now;
        state.lastDir = deltaY > 0 ? "down" : "up";
        state.motion = deltaY > 0 ? "sliding" : "climbing";
        const impulse = clamp(deltaY * 0.38, -110, 110);
        state.swayVelocity = clamp(state.swayVelocity + impulse, -135, 135);
        if (deltaY < 0) {
          state.climbTravelPx += Math.abs(deltaY) * 0.25;
          state.stepFrame = Math.floor(state.climbTravelPx / 16) % 2 === 0 ? 0 : 1;
        }
      }

      if (
        Math.abs(state.targetProgress - state.currentProgress) >= 0.0005 ||
        Math.abs(state.sway) >= 0.05 ||
        Math.abs(state.swayVelocity) >= 0.25
      ) {
        paintFrame();
        startLoop();
      }
    };

    const handleReducedChange = (event: MediaQueryListEvent) => {
      state.reducedMotion = event.matches;
      if (event.matches) {
        stopLoop();
        state.currentProgress = state.targetProgress;
        state.sway = 0;
        state.swayVelocity = 0;
        state.motion = "idle";
        paintFrame();
      }
    };

    const handleWideChange = (event: MediaQueryListEvent) => {
      state.wideViewport = event.matches;
      syncMetrics();
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("resize", syncMetrics, { passive: true });
    reducedQuery.addEventListener("change", handleReducedChange);
    wideQuery.addEventListener("change", handleWideChange);

    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(syncMetrics) : null;
    observer?.observe(document.documentElement);

    return () => {
      stopLoop();
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("resize", syncMetrics);
      reducedQuery.removeEventListener("change", handleReducedChange);
      wideQuery.removeEventListener("change", handleWideChange);
      observer?.disconnect();
      if (bubbleTimerRef.current !== null) {
        window.clearTimeout(bubbleTimerRef.current);
      }
      if (hopTimerRef.current !== null) {
        window.clearTimeout(hopTimerRef.current);
      }
    };
  }, [paintFrame]);

  function scrollToClientY(clientY: number, behavior: ScrollBehavior) {
    const trackEl = trackRef.current;
    if (!trackEl) return;
    const { maxScroll, scrollable: isScrollable } = readPageScroll();
    if (!isScrollable) return;
    const rect = trackEl.getBoundingClientRect();
    const minY = Math.min(WALKER_EDGE_PAD, rect.height * 0.25);
    const maxY = Math.max(minY + 1, rect.height - minY);
    const ratio = clamp((clientY - rect.top - minY) / (maxY - minY), 0, 1);
    window.scrollTo({
      top: Math.round(ratio * maxScroll),
      behavior,
    });
  }

  function handleRailPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      grabOffsetY: 0,
      dragged: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handleWalkerPointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const btnRect = event.currentTarget.getBoundingClientRect();
    const walkerCenterY = btnRect.top + btnRect.height / 2;
    dragRef.current = {
      pointerId: event.pointerId,
      startY: event.clientY,
      grabOffsetY: event.clientY - walkerCenterY,
      dragged: false,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (!active.dragged && Math.abs(event.clientY - active.startY) >= DRAG_THRESHOLD_PX) {
      active.dragged = true;
      setDragging(true);
    }
    if (active.dragged) {
      scrollToClientY(event.clientY - active.grabOffsetY, "auto");
    }
  }

  function finishPointerDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (active.dragged) {
      suppressClickUntilRef.current = performance.now() + 250;
    }
    dragRef.current = null;
    setDragging(false);
  }

  function handleRailClick(event: React.MouseEvent<HTMLButtonElement>) {
    if (performance.now() < suppressClickUntilRef.current) return;
    scrollToClientY(event.clientY, animRef.current.reducedMotion ? "auto" : "smooth");
  }

  function handleWalkerClick() {
    if (performance.now() < suppressClickUntilRef.current) return;
    const { progress } = readPageScroll();
    const reduced = animRef.current.reducedMotion;
    const goingTop = progress > TOP_THRESHOLD;

    if (bubbleTimerRef.current !== null) {
      window.clearTimeout(bubbleTimerRef.current);
    }
    setBubbleKind(goingTop ? "top" : "prompt");
    bubbleTimerRef.current = window.setTimeout(() => {
      setBubbleKind(null);
      bubbleTimerRef.current = null;
    }, 850);

    if (goingTop) {
      window.scrollTo({
        top: 0,
        behavior: reduced ? "auto" : "smooth",
      });
      return;
    }

    if (!reduced) {
      if (hopTimerRef.current !== null) {
        window.clearTimeout(hopTimerRef.current);
      }
      setHopping(false);
      window.requestAnimationFrame(() => {
        setHopping(true);
        hopTimerRef.current = window.setTimeout(() => {
          setHopping(false);
          hopTimerRef.current = null;
        }, 360);
      });
    }
  }

  const bottomKnotY = Math.max(ROPE_TOP + 24, railHeight - ROPE_BOTTOM_PAD);
  const walkerLabel = atTop
    ? uiLang === "en"
      ? "Page scroll indicator"
      : "页面阅读进度指示"
    : uiLang === "en"
      ? "Back to top"
      : "回到顶部";

  const bubbleText =
    bubbleKind === "top"
      ? uiLang === "en"
        ? "Top"
        : "↑ 顶部"
      : bubbleKind === "prompt"
        ? ">_"
        : null;

  return (
    <aside
      ref={trackRef}
      className="rope-walker-track"
      data-scrollable={scrollable ? "true" : "false"}
      data-dragging={dragging ? "true" : "false"}
      aria-label={uiLang === "en" ? "Page scroll rope" : "页面阅读进度绳索"}
      hidden={!scrollable}
    >
      <button
        type="button"
        className="rope-rail-hit"
        tabIndex={-1}
        aria-label={uiLang === "en" ? "Jump to scroll position" : "跳转到对应阅读位置"}
        onPointerDown={handleRailPointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerDrag}
        onPointerCancel={finishPointerDrag}
        onClick={handleRailClick}
      >
        <svg
          className="rope-svg"
          viewBox={`0 0 ${RAIL_WIDTH} ${railHeight}`}
          width={RAIL_WIDTH}
          height={railHeight}
          aria-hidden="true"
        >
          <circle cx={CENTER_X} cy="5.5" r="3.5" className="rope-anchor-ring" />
          <rect x={CENTER_X - 3} y="9" width="6" height="3.5" rx="1.6" className="rope-knot" />

          <path ref={basePathRef} className="rope-strand-base" />
          <path ref={twistPathRef} className="rope-strand-twist" />
          <path ref={activePathRef} className="rope-strand-active" />
          <path ref={activeTwistPathRef} className="rope-strand-active-twist" />

          <rect
            x={CENTER_X - 3}
            y={bottomKnotY - 1.5}
            width="6"
            height="3.5"
            rx="1.6"
            className="rope-knot"
          />
          <path
            d={`M ${CENTER_X - 1.5} ${bottomKnotY + 2} L ${CENTER_X - 3.5} ${railHeight - 2} M ${CENTER_X} ${bottomKnotY + 2} L ${CENTER_X} ${railHeight - 1} M ${CENTER_X + 1.5} ${bottomKnotY + 2} L ${CENTER_X + 3.5} ${railHeight - 2}`}
            className="rope-tassel"
          />
        </svg>
      </button>

      <div ref={walkerAnchorRef} className="rope-walker-anchor">
        <button
          ref={walkerBtnRef}
          type="button"
          className="rope-walker-btn"
          data-hopping={hopping ? "true" : "false"}
          aria-label={walkerLabel}
          title={walkerLabel}
          onPointerDown={handleWalkerPointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={finishPointerDrag}
          onPointerCancel={finishPointerDrag}
          onClick={handleWalkerClick}
        >
          <svg
            className="rope-walker-art"
            viewBox="0 0 28 32"
            width="28"
            height="32"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <g className="walker-wind" fill="var(--walker-fill)">
              <rect x="4" y="-6" width="2" height="4" />
              <rect x="16" y="-8" width="2" height="4" />
            </g>

            <g fill="var(--walker-fill)">
              <rect x="4" y="0" width="4" height="4" />
              <rect x="16" y="0" width="4" height="4" />
              <rect x="0" y="4" width="24" height="4" />
              <rect x="0" y="8" width="4" height="4" />
              <rect x="8" y="8" width="4" height="4" />
              <rect x="16" y="8" width="8" height="4" />
              <rect x="0" y="12" width="24" height="4" />
              <rect x="4" y="16" width="20" height="8" />
            </g>

            <g className="walker-pose-idle" fill="var(--walker-fill)">
              <rect x="24" y="16" width="4" height="4" />
              <rect x="8" y="24" width="16" height="4" />
              <rect x="8" y="28" width="4" height="4" />
              <rect x="16" y="28" width="4" height="4" />
            </g>

            <g className="walker-pose-slide" fill="var(--walker-fill)">
              <rect x="24" y="16" width="4" height="8" />
              <rect x="8" y="24" width="12" height="4" />
              <rect x="8" y="28" width="8" height="4" />
            </g>

            <g className="walker-pose-climb-0" fill="var(--walker-fill)">
              <rect x="24" y="12" width="4" height="4" />
              <rect x="24" y="20" width="4" height="4" />
              <rect x="4" y="24" width="16" height="4" />
              <rect x="16" y="28" width="4" height="4" />
            </g>

            <g className="walker-pose-climb-1" fill="var(--walker-fill)">
              <rect x="24" y="16" width="4" height="4" />
              <rect x="8" y="24" width="16" height="4" />
              <rect x="8" y="28" width="4" height="4" />
            </g>
          </svg>
        </button>

        {bubbleText && (
          <span className="rope-walker-bubble" role="status" aria-live="polite">
            {bubbleText}
          </span>
        )}
      </div>
    </aside>
  );
}
