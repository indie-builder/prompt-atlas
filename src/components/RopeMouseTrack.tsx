import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { UiLang } from "../lib/labels";

interface RopeMouseTrackProps {
  uiLang: UiLang;
}

type MotionState = "idle" | "sliding" | "climbing";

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
  pawFrame: 0 | 1;
  motion: MotionState;
  rafId: number;
  railHeight: number;
  reducedMotion: boolean;
  wideViewport: boolean;
}

const RAIL_WIDTH = 38;
const CENTER_X = 19;
const ROPE_TOP = 11;
const ROPE_BOTTOM_PAD = 11;
const MOUSE_HALF_HEIGHT = 18;
const MOUSE_EDGE_PAD = 34;
const MIN_SCROLLABLE_PX = 24;
const MAX_SWAY_PX = 4.5;
const TOP_THRESHOLD = 0.08;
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
  const minMouseY = Math.min(MOUSE_EDGE_PAD, height * 0.25);
  const maxMouseY = Math.max(minMouseY + 1, height - minMouseY);
  const mouseY = minMouseY + progress * (maxMouseY - minMouseY);
  const gripX = CENTER_X + sway;
  const upperMidY = (ROPE_TOP + mouseY) * 0.5;
  const lowerMidY = (mouseY + ropeBottom) * 0.5;
  const upperD = `M ${CENTER_X} ${ROPE_TOP} Q ${gripX.toFixed(2)} ${upperMidY.toFixed(2)} ${gripX.toFixed(2)} ${mouseY.toFixed(2)}`;
  const fullD = `${upperD} Q ${gripX.toFixed(2)} ${lowerMidY.toFixed(2)} ${CENTER_X} ${ropeBottom}`;
  return { fullD, upperD, mouseY, travel: maxMouseY - minMouseY };
}

export function RopeMouseTrack({ uiLang }: RopeMouseTrackProps) {
  const [scrollable, setScrollable] = useState<boolean>(() => readPageScroll().scrollable);
  const [railHeight, setRailHeight] = useState<number>(() => readRailHeight(null));
  const [atTop, setAtTop] = useState<boolean>(() => readPageScroll().progress <= TOP_THRESHOLD);
  const [squeaking, setSqueaking] = useState(false);
  const [hopping, setHopping] = useState(false);

  const trackRef = useRef<HTMLElement | null>(null);
  const basePathRef = useRef<SVGPathElement | null>(null);
  const twistPathRef = useRef<SVGPathElement | null>(null);
  const activePathRef = useRef<SVGPathElement | null>(null);
  const activeTwistPathRef = useRef<SVGPathElement | null>(null);
  const mouseAnchorRef = useRef<HTMLDivElement | null>(null);
  const mouseBtnRef = useRef<HTMLButtonElement | null>(null);
  const squeakTimerRef = useRef<number | null>(null);
  const hopTimerRef = useRef<number | null>(null);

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
    pawFrame: 0,
    motion: "idle",
    rafId: 0,
    railHeight: 720,
    reducedMotion: false,
    wideViewport: false,
  });

  const paintFrame = useCallback(() => {
    const state = animRef.current;
    const { fullD, upperD, mouseY } = buildRopePaths(
      state.railHeight,
      state.currentProgress,
      state.sway,
    );
    basePathRef.current?.setAttribute("d", fullD);
    twistPathRef.current?.setAttribute("d", fullD);
    activePathRef.current?.setAttribute("d", upperD);
    activeTwistPathRef.current?.setAttribute("d", upperD);
    if (mouseAnchorRef.current) {
      const yOffset = mouseY - MOUSE_HALF_HEIGHT;
      mouseAnchorRef.current.style.transform = `translate3d(${state.sway.toFixed(2)}px, ${yOffset.toFixed(2)}px, 0)`;
    }
    if (mouseBtnRef.current) {
      mouseBtnRef.current.dataset.motion = state.motion;
      mouseBtnRef.current.dataset.pawFrame = String(state.pawFrame);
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
        const travel = Math.max(1, state.railHeight - MOUSE_EDGE_PAD * 2);
        const stepPx = Math.abs(state.currentProgress - prevProgress) * travel;
        state.climbTravelPx += stepPx;
        state.pawFrame = Math.floor(state.climbTravelPx / 16) % 2 === 0 ? 0 : 1;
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

      if (!state.wideViewport || state.reducedMotion) {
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
          state.pawFrame = Math.floor(state.climbTravelPx / 16) % 2 === 0 ? 0 : 1;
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
      if (squeakTimerRef.current !== null) {
        window.clearTimeout(squeakTimerRef.current);
      }
      if (hopTimerRef.current !== null) {
        window.clearTimeout(hopTimerRef.current);
      }
    };
  }, [paintFrame]);

  function handleRailClick(event: React.MouseEvent<HTMLButtonElement>) {
    const { maxScroll, scrollable: isScrollable } = readPageScroll();
    if (!isScrollable) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const minY = Math.min(MOUSE_EDGE_PAD, rect.height * 0.25);
    const maxY = Math.max(minY + 1, rect.height - minY);
    const ratio = clamp((event.clientY - rect.top - minY) / (maxY - minY), 0, 1);
    window.scrollTo({
      top: Math.round(ratio * maxScroll),
      behavior: animRef.current.reducedMotion ? "auto" : "smooth",
    });
  }

  function handleMouseClick() {
    if (squeakTimerRef.current !== null) {
      window.clearTimeout(squeakTimerRef.current);
    }
    setSqueaking(true);
    squeakTimerRef.current = window.setTimeout(() => {
      setSqueaking(false);
      squeakTimerRef.current = null;
    }, 850);

    const { progress } = readPageScroll();
    const reduced = animRef.current.reducedMotion;
    if (progress > TOP_THRESHOLD) {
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
  const mouseLabel = atTop
    ? uiLang === "en"
      ? "Rope mouse — squeak"
      : "爬绳小老鼠 — 点一下吱吱叫"
    : uiLang === "en"
      ? "Scroll back to top"
      : "回到页面顶部";

  return (
    <aside
      ref={trackRef}
      className="rope-mouse-track"
      data-scrollable={scrollable ? "true" : "false"}
      aria-label={uiLang === "en" ? "Reading progress rope" : "阅读进度绳索"}
      hidden={!scrollable}
    >
      <button
        type="button"
        className="rope-rail-hit"
        tabIndex={-1}
        aria-label={uiLang === "en" ? "Jump to scroll position" : "跳转到对应阅读位置"}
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
          <rect x="16" y="9" width="6" height="3.5" rx="1.6" className="rope-knot" />

          <path ref={basePathRef} className="rope-strand-base" />
          <path ref={twistPathRef} className="rope-strand-twist" />
          <path ref={activePathRef} className="rope-strand-active" />
          <path ref={activeTwistPathRef} className="rope-strand-active-twist" />

          <rect
            x="16"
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

      <div ref={mouseAnchorRef} className="rope-mouse-anchor">
        <button
          ref={mouseBtnRef}
          type="button"
          className="rope-mouse-btn"
          data-hopping={hopping ? "true" : "false"}
          aria-label={mouseLabel}
          title={mouseLabel}
          onClick={handleMouseClick}
        >
          <svg
            className="rope-mouse-art"
            viewBox="0 0 14 18"
            width="28"
            height="36"
            shapeRendering="crispEdges"
            aria-hidden="true"
          >
            <g className="mouse-wind" fill="var(--mouse-wind)">
              <rect x="0" y="0" width="1" height="2" />
              <rect x="1" y="3" width="1" height="1" />
              <rect x="13" y="0" width="1" height="2" />
              <rect x="12" y="3" width="1" height="1" />
            </g>

            <g className="mouse-tail-idle" fill="var(--mouse-tail)">
              <rect x="6" y="14" width="2" height="1" />
              <rect x="5" y="15" width="1" height="1" />
              <rect x="3" y="16" width="2" height="1" />
              <rect x="2" y="15" width="1" height="1" />
            </g>

            <g className="mouse-tail-slide" fill="var(--mouse-tail)">
              <rect x="3" y="13" width="1" height="1" />
              <rect x="2" y="12" width="1" height="1" />
              <rect x="1" y="10" width="1" height="2" />
              <rect x="0" y="8" width="1" height="2" />
            </g>

            <g className="mouse-tail-climb-0" fill="var(--mouse-tail)">
              <rect x="6" y="14" width="1" height="1" />
              <rect x="5" y="15" width="1" height="1" />
              <rect x="3" y="16" width="2" height="1" />
            </g>

            <g className="mouse-tail-climb-1" fill="var(--mouse-tail)">
              <rect x="7" y="14" width="1" height="1" />
              <rect x="8" y="15" width="1" height="1" />
              <rect x="9" y="16" width="2" height="1" />
            </g>

            <g fill="var(--mouse-body)">
              <rect x="2" y="1" width="3" height="1" />
              <rect x="1" y="2" width="5" height="1" />
              <rect x="1" y="3" width="12" height="1" />
              <rect x="9" y="1" width="3" height="1" />
              <rect x="8" y="2" width="5" height="1" />
              <rect x="2" y="4" width="10" height="1" />
              <rect x="3" y="5" width="8" height="2" />
              <rect x="4" y="7" width="6" height="1" />
              <rect x="3" y="8" width="8" height="1" />
              <rect x="2" y="9" width="10" height="3" />
              <rect x="3" y="12" width="8" height="1" />
              <rect x="4" y="13" width="6" height="1" />
            </g>

            <g fill="var(--mouse-ear)">
              <rect x="2" y="2" width="2" height="2" />
              <rect x="10" y="2" width="2" height="2" />
            </g>

            <g fill="var(--mouse-shade)">
              <rect x="5" y="4" width="4" height="1" />
              <rect x="4" y="9" width="6" height="3" />
            </g>

            <g fill="var(--mouse-eye)">
              <rect x="4" y="5" width="1" height="1" />
              <rect x="9" y="5" width="1" height="1" />
            </g>

            <rect x="6" y="6" width="2" height="1" fill="var(--mouse-nose)" />

            <g className="mouse-paws-rest" fill="var(--mouse-paw)">
              <rect x="4" y="9" width="2" height="1" />
              <rect x="5" y="10" width="1" height="1" />
              <rect x="8" y="9" width="2" height="1" />
              <rect x="8" y="10" width="1" height="1" />
              <rect x="5" y="12" width="2" height="1" />
              <rect x="7" y="12" width="2" height="1" />
            </g>

            <g className="mouse-paws-climb-0" fill="var(--mouse-paw)">
              <rect x="5" y="8" width="2" height="1" />
              <rect x="4" y="9" width="2" height="1" />
              <rect x="8" y="10" width="2" height="1" />
              <rect x="7" y="11" width="2" height="1" />
              <rect x="5" y="13" width="2" height="1" />
              <rect x="7" y="12" width="2" height="1" />
            </g>

            <g className="mouse-paws-climb-1" fill="var(--mouse-paw)">
              <rect x="7" y="8" width="2" height="1" />
              <rect x="8" y="9" width="2" height="1" />
              <rect x="4" y="10" width="2" height="1" />
              <rect x="5" y="11" width="2" height="1" />
              <rect x="7" y="13" width="2" height="1" />
              <rect x="5" y="12" width="2" height="1" />
            </g>
          </svg>
        </button>

        {squeaking && (
          <span className="rope-mouse-bubble" role="status" aria-live="polite">
            {uiLang === "en" ? "Squeak!" : "吱~"}
          </span>
        )}
      </div>
    </aside>
  );
}
