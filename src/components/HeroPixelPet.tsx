import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { UiLang } from "../lib/labels";
import { playBoop } from "../lib/sound";
import { PixelWalkerSprite, type WalkerDirection, type WalkerStep } from "./PixelWalkerSprite";

interface HeroPixelPetProps {
  uiLang: UiLang;
  paused: boolean;
  exiting: boolean;
  onRequestDismiss: () => void;
}

interface DragSample {
  x: number;
  y: number;
  t: number;
}

interface DragState {
  pointerId: number;
  active: boolean;
  startClientX: number;
  startClientY: number;
  originX: number;
  originY: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  wiggleDist: number;
  lastClientX: number;
  samples: DragSample[];
}

interface SpringState {
  active: boolean;
  targetX: number;
  vx: number;
  vy: number;
  strideAccum: number;
}

interface HopState {
  active: boolean;
  start: number;
  duration: number;
  height: number;
  flip: boolean;
}

type AthleticMode = "trot" | "dash" | "pause";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const PET_WIDTH = 28;
const EDGE_PAD = 4;
const DRAG_THRESHOLD_PX = 6;
const TROT_SPEED = 76;
const DASH_SPEED = 138;
const DASH_DURATION_MS = 950;
const PAUSE_DURATION_MS = 520;
const SPRING_STIFFNESS = 210;
const SPRING_DAMPING = 16;
const MAX_RELEASE_VELOCITY = 1400;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function easeInOutQuad(p: number): number {
  return p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
}

export function HeroPixelPet({ uiLang, paused, exiting, onRequestDismiss }: HeroPixelPetProps) {
  const [facing, setFacing] = useState<WalkerDirection>("right");
  const [step, setStep] = useState<WalkerStep>(0);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const facingRef = useRef<WalkerDirection>("right");
  const stepRef = useRef<WalkerStep>(0);
  const posRef = useRef({ x: EDGE_PAD, y: 0 });
  const dirRef = useRef<1 | -1>(1);
  const modeRef = useRef<AthleticMode>("trot");
  const modeUntilRef = useRef<number>(0);
  const strideRef = useRef<number>(0);
  const hopRef = useRef<HopState>({
    active: false,
    start: 0,
    duration: 440,
    height: 17,
    flip: false,
  });
  const nextHopAtRef = useRef<number>(0);
  const nextTrickAtRef = useRef<number>(0);
  const hopCountRef = useRef<number>(0);
  const trickCountRef = useRef<number>(0);
  const suppressClickRef = useRef<boolean>(false);

  const dragRef = useRef<DragState>({
    pointerId: -1,
    active: false,
    startClientX: 0,
    startClientY: 0,
    originX: EDGE_PAD,
    originY: 0,
    minX: -120,
    maxX: 600,
    minY: -120,
    maxY: 260,
    wiggleDist: 0,
    lastClientX: 0,
    samples: [],
  });

  const springRef = useRef<SpringState>({
    active: false,
    targetX: EDGE_PAD,
    vx: 0,
    vy: 0,
    strideAccum: 0,
  });

  const setFacingSafe = useCallback((next: WalkerDirection) => {
    if (facingRef.current !== next) {
      facingRef.current = next;
      setFacing(next);
    }
  }, []);

  const setStepSafe = useCallback((next: WalkerStep) => {
    if (stepRef.current !== next) {
      stepRef.current = next;
      setStep(next);
    }
  }, []);

  const getTrackMaxX = useCallback((): number => {
    const stageWidth = stageRef.current?.clientWidth ?? 320;
    return Math.max(EDGE_PAD, stageWidth - PET_WIDTH - EDGE_PAD);
  }, []);

  const applyAnchorTransform = useCallback((x: number, y: number, rotDeg: number) => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    anchor.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rotDeg.toFixed(1)}deg)`;
  }, []);

  useLayoutEffect(() => {
    const reduced = window.matchMedia(REDUCED_QUERY).matches;
    const maxX = getTrackMaxX();
    const initialX = reduced ? maxX : EDGE_PAD;
    posRef.current = { x: initialX, y: 0 };
    dirRef.current = reduced ? -1 : 1;
    modeRef.current = "trot";
    strideRef.current = 0;
    hopCountRef.current = 0;
    trickCountRef.current = 0;
    hopRef.current.active = false;
    const now = performance.now();
    nextHopAtRef.current = now + 700;
    nextTrickAtRef.current = now + 2100;
    setFacingSafe(reduced ? "left" : "right");
    setStepSafe(0);
    applyAnchorTransform(initialX, 0, 0);
  }, [getTrackMaxX, setFacingSafe, setStepSafe, applyAnchorTransform]);

  useEffect(() => {
    const reducedQuery = window.matchMedia(REDUCED_QUERY);
    let rafId = 0;
    let lastTime = 0;

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (paused || exiting || document.hidden || reducedQuery.matches) {
        lastTime = 0;
        return;
      }

      const dt = lastTime > 0 ? Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000)) : 0.016;
      lastTime = now;

      if (dragRef.current.active) {
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const pos = posRef.current;
      const spring = springRef.current;

      if (spring.active) {
        const dx = pos.x - spring.targetX;
        const dy = pos.y;
        const ax = -SPRING_STIFFNESS * dx - SPRING_DAMPING * spring.vx;
        const ay = -SPRING_STIFFNESS * dy - SPRING_DAMPING * spring.vy;
        spring.vx += ax * dt;
        spring.vy += ay * dt;
        pos.x += spring.vx * dt;
        pos.y += spring.vy * dt;

        const speed = Math.hypot(spring.vx, spring.vy);
        const dist = Math.hypot(pos.x - spring.targetX, pos.y);
        if (dist < 0.4 && speed < 5) {
          pos.x = spring.targetX;
          pos.y = 0;
          spring.active = false;
          spring.vx = 0;
          spring.vy = 0;
          if (btnRef.current) {
            delete btnRef.current.dataset.springing;
          }
          modeRef.current = "trot";
          nextHopAtRef.current = now + 1400;
          applyAnchorTransform(pos.x, 0, 0);
          setStepSafe(0);
        } else {
          const tilt = clamp(spring.vx * 0.015, -24, 24);
          applyAnchorTransform(pos.x, pos.y, tilt);
          if (Math.abs(spring.vx) > 40) {
            const nextDir: 1 | -1 = spring.vx < 0 ? -1 : 1;
            dirRef.current = nextDir;
            setFacingSafe(nextDir < 0 ? "left" : "right");
          }
          if (speed > 95) {
            spring.strideAccum += speed * dt;
            setStepSafe(Math.floor(spring.strideAccum / 22) % 2 === 0 ? 0 : 1);
          } else {
            setStepSafe(0);
          }
        }
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const maxX = getTrackMaxX();
      const mode = modeRef.current;

      if (mode === "pause") {
        setStepSafe(0);
        if (now >= modeUntilRef.current) {
          modeRef.current = "trot";
          setFacingSafe(dirRef.current < 0 ? "left" : "right");
        }
      } else {
        const isDash = mode === "dash";
        if (isDash && now >= modeUntilRef.current) {
          modeRef.current = "trot";
        }
        const speed = isDash ? DASH_SPEED : TROT_SPEED;
        const stridePx = isDash ? 10 : 14;
        const move = speed * dt;
        const nextX = pos.x + dirRef.current * move;
        strideRef.current += move;
        setStepSafe(Math.floor(strideRef.current / stridePx) % 2 === 0 ? 0 : 1);
        setFacingSafe(dirRef.current < 0 ? "left" : "right");

        if (dirRef.current === 1 && nextX >= maxX) {
          pos.x = maxX;
          dirRef.current = -1;
          modeRef.current = "pause";
          modeUntilRef.current = now + PAUSE_DURATION_MS;
          setFacingSafe("left");
          setStepSafe(0);
        } else if (dirRef.current === -1 && nextX <= EDGE_PAD) {
          pos.x = EDGE_PAD;
          dirRef.current = 1;
          modeRef.current = "pause";
          modeUntilRef.current = now + PAUSE_DURATION_MS;
          setFacingSafe("right");
          setStepSafe(0);
        } else {
          pos.x = nextX;
        }

        if (modeRef.current === "trot" && !hopRef.current.active && now >= nextTrickAtRef.current) {
          trickCountRef.current += 1;
          nextTrickAtRef.current = now + 2600 + ((trickCountRef.current * 421) % 1000);
          if (trickCountRef.current % 2 === 1) {
            modeRef.current = "dash";
            modeUntilRef.current = now + DASH_DURATION_MS;
          } else {
            modeRef.current = "pause";
            modeUntilRef.current = now + 460;
            setFacingSafe(dirRef.current < 0 ? "right" : "left");
            setStepSafe(0);
          }
        }
      }

      const hop = hopRef.current;
      if (!hop.active && modeRef.current !== "pause" && now >= nextHopAtRef.current) {
        const count = hopCountRef.current;
        hopCountRef.current += 1;
        const shouldFlip = count % 3 === 2;
        hop.active = true;
        hop.start = now;
        hop.duration = shouldFlip ? 520 : 440;
        hop.height = shouldFlip ? 22 : 17;
        hop.flip = shouldFlip;
        nextHopAtRef.current = now + 2300 + ((count * 317) % 900);
      }

      let hopY = 0;
      let rotDeg = modeRef.current === "dash" ? dirRef.current * 6 : 0;
      if (hop.active) {
        const p = clamp((now - hop.start) / hop.duration, 0, 1);
        hopY = -4 * hop.height * p * (1 - p);
        if (hop.flip) {
          rotDeg = dirRef.current * 360 * easeInOutQuad(p);
        }
        if (p >= 1) {
          hop.active = false;
          hopY = 0;
          rotDeg = modeRef.current === "dash" ? dirRef.current * 6 : 0;
        }
      }

      pos.y = hopY;
      applyAnchorTransform(pos.x, hopY, rotDeg);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      stopLoop();
      if (reducedQuery.matches) {
        const maxX = getTrackMaxX();
        posRef.current = { x: maxX, y: 0 };
        applyAnchorTransform(maxX, 0, 0);
        setFacingSafe("left");
        setStepSafe(0);
        return;
      }
      if (paused || exiting || document.hidden) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const handleResize = () => {
      const maxX = getTrackMaxX();
      if (reducedQuery.matches) {
        posRef.current = { x: maxX, y: 0 };
        applyAnchorTransform(maxX, 0, 0);
      } else {
        posRef.current.x = clamp(posRef.current.x, EDGE_PAD, maxX);
        applyAnchorTransform(posRef.current.x, posRef.current.y, 0);
      }
    };

    const handleVisibility = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    startLoop();
    window.addEventListener("resize", handleResize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);
    reducedQuery.addEventListener("change", startLoop);

    return () => {
      stopLoop();
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedQuery.removeEventListener("change", startLoop);
    };
  }, [paused, exiting, getTrackMaxX, setFacingSafe, setStepSafe, applyAnchorTransform]);

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (exiting) return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const btn = btnRef.current;
    const anchor = anchorRef.current;
    const stage = stageRef.current;
    if (!btn || !anchor || !stage) return;

    springRef.current.active = false;
    delete btn.dataset.springing;
    hopRef.current.active = false;

    const stageRect = stage.getBoundingClientRect();
    const anchorRect = anchor.getBoundingClientRect();
    const anchorBaseLeft = stageRect.left;
    const anchorBaseTop = anchorRect.top - posRef.current.y;

    const drag = dragRef.current;
    drag.pointerId = event.pointerId;
    drag.active = false;
    drag.startClientX = event.clientX;
    drag.startClientY = event.clientY;
    drag.originX = posRef.current.x;
    drag.originY = posRef.current.y;
    drag.minX = -anchorBaseLeft + 8;
    drag.maxX = Math.max(EDGE_PAD, window.innerWidth - anchorBaseLeft - PET_WIDTH - 8);
    drag.minY = -anchorBaseTop + 8;
    drag.maxY = Math.max(0, window.innerHeight - anchorBaseTop - 32 - 8);
    drag.wiggleDist = 0;
    drag.lastClientX = event.clientX;
    drag.samples = [{ x: posRef.current.x, y: posRef.current.y, t: performance.now() }];
    btn.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId || exiting) return;
    if (window.matchMedia(REDUCED_QUERY).matches) return;

    const rawDx = event.clientX - drag.startClientX;
    const rawDy = event.clientY - drag.startClientY;

    if (!drag.active) {
      if (Math.hypot(rawDx, rawDy) < DRAG_THRESHOLD_PX) return;
      drag.active = true;
      if (btnRef.current) {
        btnRef.current.dataset.dragging = "true";
      }
    }

    const nextX = clamp(drag.originX + rawDx, drag.minX, drag.maxX);
    const nextY = clamp(drag.originY + rawDy, drag.minY, drag.maxY);
    const deltaX = event.clientX - drag.lastClientX;
    const moveStep = Math.hypot(nextX - posRef.current.x, nextY - posRef.current.y);
    drag.lastClientX = event.clientX;
    posRef.current = { x: nextX, y: nextY };

    const now = performance.now();
    drag.samples.push({ x: nextX, y: nextY, t: now });
    while (drag.samples.length > 5) {
      drag.samples.shift();
    }
    while (drag.samples.length > 2) {
      const oldest = drag.samples[0];
      if (!oldest || now - oldest.t <= 80) break;
      drag.samples.shift();
    }

    const tilt = clamp(deltaX * 1.4, -22, 22);
    applyAnchorTransform(nextX, nextY, tilt);

    if (Math.abs(deltaX) > 1.5) {
      const nextDir: 1 | -1 = deltaX < 0 ? -1 : 1;
      dirRef.current = nextDir;
      setFacingSafe(nextDir < 0 ? "left" : "right");
    }
    drag.wiggleDist += moveStep;
    setStepSafe(Math.floor(drag.wiggleDist / 16) % 2 === 0 ? 0 : 1);
  }

  function finishDrag(event: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) return;
    const btn = btnRef.current;
    if (btn?.hasPointerCapture(event.pointerId)) {
      btn.releasePointerCapture(event.pointerId);
    }
    const wasDragging = drag.active;
    drag.pointerId = -1;
    drag.active = false;
    if (btn) {
      delete btn.dataset.dragging;
    }

    if (!wasDragging) return;

    suppressClickRef.current = true;
    const now = performance.now();
    const samples = drag.samples;
    const newest = samples[samples.length - 1];
    const oldest = samples[0];
    let vx = 0;
    let vy = 0;
    if (!cancelled && newest && oldest && now - newest.t <= 55) {
      const dtSec = Math.max(0.012, (newest.t - oldest.t) / 1000);
      vx = (newest.x - oldest.x) / dtSec;
      vy = (newest.y - oldest.y) / dtSec;
    }
    playBoop();
    const maxX = getTrackMaxX();
    springRef.current = {
      active: true,
      targetX: clamp(posRef.current.x, EDGE_PAD, maxX),
      vx: clamp(vx, -MAX_RELEASE_VELOCITY, MAX_RELEASE_VELOCITY),
      vy: clamp(vy, -MAX_RELEASE_VELOCITY, MAX_RELEASE_VELOCITY),
      strideAccum: 0,
    };
    if (btn) {
      btn.dataset.springing = "true";
    }
  }

  function handleClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    if (exiting) return;
    onRequestDismiss();
  }

  const label =
    uiLang === "en"
      ? "Pixel pet — click to dismiss, or drag and toss"
      : "方块像素小宠——轻点收起，或拖拽抛掷";

  return (
    <div ref={stageRef} className="hero-pet-stage" data-exiting={exiting ? "true" : "false"}>
      <div ref={anchorRef} className="hero-pet-anchor">
        <button
          ref={btnRef}
          type="button"
          className="hero-pet-btn"
          data-exiting={exiting ? "true" : "false"}
          aria-label={label}
          title={label}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={(event) => finishDrag(event, false)}
          onPointerCancel={(event) => finishDrag(event, true)}
          onClick={handleClick}
        >
          <PixelWalkerSprite facing={facing} step={step} className="hero-pet-art" />
        </button>
      </div>
    </div>
  );
}
