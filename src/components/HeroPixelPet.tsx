import { type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import type { UiLang } from "../lib/labels";
import { playBoop } from "../lib/sound";
import { PixelWalkerSprite, type WalkerDirection, type WalkerStep } from "./PixelWalkerSprite";

interface HeroPixelPetProps {
  uiLang: UiLang;
  titleRef: RefObject<HTMLHeadingElement | null>;
  paused: boolean;
  exiting: boolean;
  onRequestDismiss: () => void;
}

type LedgeId = "title" | "pills";

interface PetLedge {
  minX: number;
  maxX: number;
  y: number;
}

interface LedgeLayout {
  title: PetLedge;
  pills: PetLedge | null;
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
  targetLedge: LedgeId;
  targetX: number;
  targetY: number;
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

interface LedgeJumpState {
  active: boolean;
  targetLedge: LedgeId;
  start: number;
  duration: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  arcLift: number;
  flip: boolean;
}

type AthleticMode = "trot" | "dash" | "pause";

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const PET_WIDTH = 28;
const PET_HEIGHT = 32;
const EDGE_PAD = 2;
const TITLE_CAP_RATIO = 0.14;
const PILL_FOOT_INSET = 6;
const DRAG_THRESHOLD_PX = 6;
const TROT_SPEED = 78;
const DASH_SPEED = 136;
const DASH_DURATION_MS = 860;
const PAUSE_DURATION_MS = 460;
const EDGE_PEEK_MS = 230;
const LAND_SETTLE_MS = 100;
const JUMP_DOWN_MS = 450;
const JUMP_UP_MS = 490;
const MIN_PILLS_STAY_MS = 1800;
const SPRING_STIFFNESS = 210;
const SPRING_DAMPING = 16;
const MAX_RELEASE_VELOCITY = 1400;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function easeInOutQuad(p: number): number {
  return p < 0.5 ? 2 * p * p : 1 - 2 * (1 - p) * (1 - p);
}

function measureLedges(
  stage: HTMLDivElement | null,
  titleEl: HTMLHeadingElement | null,
): LedgeLayout {
  const fallback: LedgeLayout = {
    title: { minX: EDGE_PAD, maxX: 280, y: -14 },
    pills: null,
  };
  if (!stage) return fallback;

  const stageRect = stage.getBoundingClientRect();
  let titleLedge = fallback.title;

  if (titleEl) {
    const range = document.createRange();
    range.selectNodeContents(titleEl);
    const textRects = Array.from(range.getClientRects())
      .map((rect) => ({
        left: rect.left - stageRect.left,
        right: rect.right - stageRect.left,
        top: rect.top - stageRect.top,
        height: rect.height,
        width: rect.width,
      }))
      .filter((rect) => rect.width > 0 && rect.height > 0);

    if (textRects.length > 0) {
      const minTop = Math.min(...textRects.map((rect) => rect.top));
      const line0 = textRects.filter(
        (rect) => Math.abs(rect.top - minTop) <= Math.max(8, rect.height * 0.45),
      );
      const rawLeft = Math.min(...line0.map((rect) => rect.left));
      const rawRight = Math.max(...line0.map((rect) => rect.right));
      const lineHeight = Math.max(...line0.map((rect) => rect.height));
      const minX = Math.max(0, rawLeft + EDGE_PAD);
      const maxX = Math.max(minX, rawRight - PET_WIDTH - EDGE_PAD);
      const y = minTop + lineHeight * TITLE_CAP_RATIO - PET_HEIGHT;
      titleLedge = { minX, maxX, y };
    } else {
      const rect = titleEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const minX = Math.max(0, rect.left - stageRect.left + EDGE_PAD);
        const maxX = Math.max(minX, rect.right - stageRect.left - PET_WIDTH - EDGE_PAD);
        const y = rect.top - stageRect.top + rect.height * TITLE_CAP_RATIO - PET_HEIGHT;
        titleLedge = { minX, maxX, y };
      }
    }
  }

  let pillsLedge: PetLedge | null = null;
  const stripEl = stage.closest(".container")?.querySelector(".trigger-strip") ?? null;
  if (stripEl) {
    const stripRect = stripEl.getBoundingClientRect();
    const pillRects = Array.from(stripEl.querySelectorAll(".trigger-pill"))
      .map((el) => el.getBoundingClientRect())
      .filter((rect) => rect.width > 0 && rect.height > 0);

    if (pillRects.length > 0 && stripRect.width > 0) {
      const pillsLeft = Math.min(...pillRects.map((rect) => rect.left));
      const pillsRight = Math.max(...pillRects.map((rect) => rect.right));
      const pillTop = Math.min(...pillRects.map((rect) => rect.top));
      const hasFadeMask = stripEl.scrollWidth > stripEl.clientWidth + 4;
      const visibleLeft = Math.max(stripRect.left, pillsLeft) - stageRect.left;
      const visibleRight =
        Math.min(stripRect.right - (hasFadeMask ? 26 : 0), pillsRight) - stageRect.left;
      const minX = Math.max(0, visibleLeft + 6);
      const maxX = Math.max(minX, visibleRight - PET_WIDTH - 6);
      const y = pillTop - stageRect.top - PET_HEIGHT + PILL_FOOT_INSET;
      if (maxX - minX >= 40 && y > titleLedge.y + 24) {
        pillsLedge = { minX, maxX, y };
      }
    }
  }

  return { title: titleLedge, pills: pillsLedge };
}

export function HeroPixelPet({
  uiLang,
  titleRef,
  paused,
  exiting,
  onRequestDismiss,
}: HeroPixelPetProps) {
  const [facing, setFacing] = useState<WalkerDirection>("right");
  const [step, setStep] = useState<WalkerStep>(0);
  const [activeLedge, setActiveLedge] = useState<LedgeId>("title");

  const stageRef = useRef<HTMLDivElement | null>(null);
  const anchorRef = useRef<HTMLDivElement | null>(null);
  const btnRef = useRef<HTMLButtonElement | null>(null);

  const facingRef = useRef<WalkerDirection>("right");
  const stepRef = useRef<WalkerStep>(0);
  const ledgeRef = useRef<LedgeId>("title");
  const ledgesRef = useRef<LedgeLayout>({
    title: { minX: EDGE_PAD, maxX: 280, y: -14 },
    pills: null,
  });
  const posRef = useRef({ x: EDGE_PAD, y: -14 });
  const dirRef = useRef<1 | -1>(1);
  const modeRef = useRef<AthleticMode>("trot");
  const modeUntilRef = useRef<number>(0);
  const pendingJumpRef = useRef<LedgeId | null>(null);
  const strideRef = useRef<number>(0);
  const titleRightHitsRef = useRef<number>(0);
  const pillsEnteredAtRef = useRef<number>(0);
  const pillsEdgeHitsRef = useRef<number>(0);
  const jumpUpCountRef = useRef<number>(0);
  const hopRef = useRef<HopState>({
    active: false,
    start: 0,
    duration: 440,
    height: 17,
    flip: false,
  });
  const ledgeJumpRef = useRef<LedgeJumpState>({
    active: false,
    targetLedge: "pills",
    start: 0,
    duration: JUMP_DOWN_MS,
    startX: 0,
    startY: 0,
    endX: 0,
    endY: 0,
    arcLift: 34,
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
    originY: -14,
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
    targetLedge: "title",
    targetX: EDGE_PAD,
    targetY: -14,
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

  const setLedgeSafe = useCallback((next: LedgeId) => {
    if (ledgeRef.current !== next) {
      ledgeRef.current = next;
      setActiveLedge(next);
    }
  }, []);

  const getLedgeRect = useCallback((id: LedgeId): PetLedge => {
    const layout = ledgesRef.current;
    if (id === "pills" && layout.pills) {
      return layout.pills;
    }
    return layout.title;
  }, []);

  const applyAnchorTransform = useCallback((x: number, y: number, rotDeg: number) => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    anchor.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${rotDeg.toFixed(1)}deg)`;
  }, []);

  const syncLedges = useCallback(
    (snapPosition: boolean) => {
      const next = measureLedges(stageRef.current, titleRef.current);
      ledgesRef.current = next;
      if (ledgeRef.current === "pills" && !next.pills) {
        setLedgeSafe("title");
      }
      const reduced = window.matchMedia(REDUCED_QUERY).matches;
      if (reduced) {
        const drag = dragRef.current;
        if (drag.pointerId !== -1 && btnRef.current?.hasPointerCapture(drag.pointerId)) {
          btnRef.current.releasePointerCapture(drag.pointerId);
        }
        drag.pointerId = -1;
        drag.active = false;
        springRef.current.active = false;
        springRef.current.vx = 0;
        springRef.current.vy = 0;
        hopRef.current.active = false;
        ledgeJumpRef.current.active = false;
        pendingJumpRef.current = null;
        if (btnRef.current) {
          delete btnRef.current.dataset.dragging;
          delete btnRef.current.dataset.springing;
        }
        posRef.current = { x: next.title.maxX, y: next.title.y };
        setLedgeSafe("title");
        setFacingSafe("left");
        setStepSafe(0);
        applyAnchorTransform(next.title.maxX, next.title.y, 0);
        return;
      }
      if (!snapPosition) return;
      if (springRef.current.active) {
        const spring = springRef.current;
        const targetLedgeId: LedgeId =
          spring.targetLedge === "pills" && next.pills ? "pills" : "title";
        const targetLedge = targetLedgeId === "pills" && next.pills ? next.pills : next.title;
        spring.targetLedge = targetLedgeId;
        spring.targetX = clamp(spring.targetX, targetLedge.minX, targetLedge.maxX);
        spring.targetY = targetLedge.y;
        return;
      }
      if (dragRef.current.active || ledgeJumpRef.current.active) return;

      const ledge = ledgeRef.current === "pills" && next.pills ? next.pills : next.title;
      const clampedX = clamp(posRef.current.x, ledge.minX, ledge.maxX);
      const hopOffset = hopRef.current.active ? posRef.current.y - ledge.y : 0;
      const nextY = hopRef.current.active ? ledge.y + Math.min(0, hopOffset) : ledge.y;
      posRef.current = { x: clampedX, y: nextY };
      applyAnchorTransform(clampedX, nextY, 0);
    },
    [titleRef, setLedgeSafe, setFacingSafe, setStepSafe, applyAnchorTransform],
  );

  useLayoutEffect(() => {
    const layout = measureLedges(stageRef.current, titleRef.current);
    ledgesRef.current = layout;
    const reduced = window.matchMedia(REDUCED_QUERY).matches;
    const initialX = reduced ? layout.title.maxX : layout.title.minX;
    const initialY = layout.title.y;
    posRef.current = { x: initialX, y: initialY };
    dirRef.current = reduced ? -1 : 1;
    modeRef.current = "trot";
    pendingJumpRef.current = null;
    strideRef.current = 0;
    titleRightHitsRef.current = 0;
    pillsEnteredAtRef.current = 0;
    pillsEdgeHitsRef.current = 0;
    jumpUpCountRef.current = 0;
    hopCountRef.current = 0;
    trickCountRef.current = 0;
    hopRef.current.active = false;
    ledgeJumpRef.current.active = false;
    const now = performance.now();
    nextHopAtRef.current = now + 720;
    nextTrickAtRef.current = now + 2200;
    setLedgeSafe("title");
    setFacingSafe(reduced ? "left" : "right");
    setStepSafe(0);
    applyAnchorTransform(initialX, initialY, 0);
  }, [titleRef, setLedgeSafe, setFacingSafe, setStepSafe, applyAnchorTransform]);

  useEffect(() => {
    void uiLang;
    const rafId = window.requestAnimationFrame(() => {
      syncLedges(true);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [uiLang, syncLedges]);

  useEffect(() => {
    const reducedQuery = window.matchMedia(REDUCED_QUERY);
    let rafId = 0;
    let lastTime = 0;
    let inView = true;

    const launchLedgeJump = (target: LedgeId, now: number) => {
      const layout = ledgesRef.current;
      const dest = target === "pills" ? layout.pills : layout.title;
      if (!dest) {
        pendingJumpRef.current = null;
        modeRef.current = "trot";
        return;
      }

      const pos = posRef.current;
      hopRef.current.active = false;
      pendingJumpRef.current = null;

      let endX: number;
      let arcLift: number;
      let duration: number;
      let flip = false;

      if (target === "pills") {
        const hasRoomRight = dest.maxX > pos.x + 28;
        endX = hasRoomRight
          ? clamp(pos.x + 48, dest.minX, dest.maxX)
          : clamp(pos.x - 18, dest.minX, dest.maxX);
        dirRef.current = hasRoomRight ? 1 : -1;
        arcLift = 34;
        duration = JUMP_DOWN_MS;
      } else {
        const jumpOffset = dirRef.current * 28;
        endX = clamp(pos.x + jumpOffset, dest.minX, dest.maxX);
        if (Math.abs(endX - pos.x) > 4) {
          dirRef.current = endX >= pos.x ? 1 : -1;
        }
        jumpUpCountRef.current += 1;
        flip = jumpUpCountRef.current % 2 === 1;
        arcLift = 44;
        duration = JUMP_UP_MS;
      }

      setFacingSafe(dirRef.current < 0 ? "left" : "right");
      setStepSafe(1);
      ledgeJumpRef.current = {
        active: true,
        targetLedge: target,
        start: now,
        duration,
        startX: pos.x,
        startY: pos.y,
        endX,
        endY: dest.y,
        arcLift,
        flip,
      };
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      lastTime = 0;
    };

    const tick = (now: number) => {
      rafId = 0;
      if (paused || exiting || !inView || document.hidden || reducedQuery.matches) {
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
        const dy = pos.y - spring.targetY;
        const ax = -SPRING_STIFFNESS * dx - SPRING_DAMPING * spring.vx;
        const ay = -SPRING_STIFFNESS * dy - SPRING_DAMPING * spring.vy;
        spring.vx += ax * dt;
        spring.vy += ay * dt;
        pos.x += spring.vx * dt;
        pos.y += spring.vy * dt;

        const speed = Math.hypot(spring.vx, spring.vy);
        const dist = Math.hypot(pos.x - spring.targetX, pos.y - spring.targetY);
        if (dist < 0.4 && speed < 5) {
          pos.x = spring.targetX;
          pos.y = spring.targetY;
          spring.active = false;
          spring.vx = 0;
          spring.vy = 0;
          if (btnRef.current) {
            delete btnRef.current.dataset.springing;
          }
          setLedgeSafe(spring.targetLedge);
          if (spring.targetLedge === "pills") {
            pillsEnteredAtRef.current = now;
            pillsEdgeHitsRef.current = 0;
          }
          modeRef.current = "trot";
          nextHopAtRef.current = now + 1300;
          applyAnchorTransform(pos.x, pos.y, 0);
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

      const jump = ledgeJumpRef.current;
      if (jump.active) {
        const p = clamp((now - jump.start) / jump.duration, 0, 1);
        const nextX = jump.startX + (jump.endX - jump.startX) * p;
        const nextY = jump.startY + (jump.endY - jump.startY) * p - 4 * jump.arcLift * p * (1 - p);
        let rotDeg =
          dirRef.current * (jump.targetLedge === "pills" ? 12 : -10) * Math.sin(p * Math.PI);
        if (jump.flip) {
          rotDeg = dirRef.current * 360 * easeInOutQuad(p);
        }
        pos.x = nextX;
        pos.y = nextY;

        if (p >= 1) {
          jump.active = false;
          const landedLedge = getLedgeRect(jump.targetLedge);
          pos.x = clamp(jump.endX, landedLedge.minX, landedLedge.maxX);
          pos.y = landedLedge.y;
          setLedgeSafe(jump.targetLedge);
          if (jump.targetLedge === "pills") {
            pillsEnteredAtRef.current = now;
            pillsEdgeHitsRef.current = 0;
          }
          modeRef.current = "pause";
          modeUntilRef.current = now + LAND_SETTLE_MS;
          nextHopAtRef.current = now + 950;
          setStepSafe(0);
          applyAnchorTransform(pos.x, pos.y, 0);
        } else {
          applyAnchorTransform(nextX, nextY, rotDeg);
        }
        rafId = window.requestAnimationFrame(tick);
        return;
      }

      const currentLedgeId = ledgeRef.current;
      const layout = ledgesRef.current;
      const currentLedge = getLedgeRect(currentLedgeId);
      const mode = modeRef.current;

      if (mode === "pause") {
        setStepSafe(0);
        if (now >= modeUntilRef.current) {
          const pending = pendingJumpRef.current;
          if (pending) {
            launchLedgeJump(pending, now);
            rafId = window.requestAnimationFrame(tick);
            return;
          }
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

        if (dirRef.current === 1 && nextX >= currentLedge.maxX) {
          pos.x = currentLedge.maxX;
          if (currentLedgeId === "title" && layout.pills) {
            titleRightHitsRef.current += 1;
            if (titleRightHitsRef.current % 2 === 1) {
              hopRef.current.active = false;
              modeRef.current = "pause";
              modeUntilRef.current = now + EDGE_PEEK_MS;
              pendingJumpRef.current = "pills";
              setFacingSafe("right");
              setStepSafe(0);
            } else {
              dirRef.current = -1;
              modeRef.current = "pause";
              modeUntilRef.current = now + PAUSE_DURATION_MS;
              setFacingSafe("left");
              setStepSafe(0);
            }
          } else {
            if (currentLedgeId === "pills") {
              pillsEdgeHitsRef.current += 1;
            }
            dirRef.current = -1;
            modeRef.current = "pause";
            modeUntilRef.current = now + PAUSE_DURATION_MS;
            setFacingSafe("left");
            setStepSafe(0);
          }
        } else if (dirRef.current === -1 && nextX <= currentLedge.minX) {
          pos.x = currentLedge.minX;
          if (currentLedgeId === "pills") {
            pillsEdgeHitsRef.current += 1;
            if (now - pillsEnteredAtRef.current >= MIN_PILLS_STAY_MS) {
              hopRef.current.active = false;
              dirRef.current = 1;
              modeRef.current = "pause";
              modeUntilRef.current = now + 170;
              pendingJumpRef.current = "title";
              setFacingSafe("right");
              setStepSafe(0);
            } else {
              dirRef.current = 1;
              modeRef.current = "pause";
              modeUntilRef.current = now + PAUSE_DURATION_MS;
              setFacingSafe("right");
              setStepSafe(0);
            }
          } else {
            dirRef.current = 1;
            modeRef.current = "pause";
            modeUntilRef.current = now + PAUSE_DURATION_MS;
            setFacingSafe("right");
            setStepSafe(0);
          }
        } else {
          pos.x = nextX;
          if (
            currentLedgeId === "pills" &&
            !hopRef.current.active &&
            pillsEdgeHitsRef.current >= 1 &&
            now - pillsEnteredAtRef.current >= MIN_PILLS_STAY_MS &&
            dirRef.current === -1 &&
            pos.x <= layout.title.maxX - 18 &&
            pos.x >= layout.title.minX + 18
          ) {
            modeRef.current = "pause";
            modeUntilRef.current = now + 160;
            pendingJumpRef.current = "title";
            setStepSafe(0);
          }
        }

        if (
          modeRef.current === "trot" &&
          !hopRef.current.active &&
          !pendingJumpRef.current &&
          now >= nextTrickAtRef.current
        ) {
          trickCountRef.current += 1;
          nextTrickAtRef.current = now + 2600 + ((trickCountRef.current * 421) % 1000);
          if (trickCountRef.current % 2 === 1) {
            modeRef.current = "dash";
            modeUntilRef.current = now + DASH_DURATION_MS;
          } else {
            modeRef.current = "pause";
            modeUntilRef.current = now + 420;
            setFacingSafe(dirRef.current < 0 ? "right" : "left");
            setStepSafe(0);
          }
        }
      }

      const hop = hopRef.current;
      if (
        !hop.active &&
        modeRef.current !== "pause" &&
        !pendingJumpRef.current &&
        now >= nextHopAtRef.current
      ) {
        const count = hopCountRef.current;
        hopCountRef.current += 1;
        const shouldFlip = count % 3 === 2;
        hop.active = true;
        hop.start = now;
        hop.duration = shouldFlip ? 500 : 420;
        hop.height = shouldFlip ? 20 : 15;
        hop.flip = shouldFlip;
        nextHopAtRef.current = now + 2100 + ((count * 317) % 850);
      }

      let hopOffset = 0;
      let rotDeg = modeRef.current === "dash" ? dirRef.current * 6 : 0;
      if (hop.active) {
        const p = clamp((now - hop.start) / hop.duration, 0, 1);
        hopOffset = -4 * hop.height * p * (1 - p);
        if (hop.flip) {
          rotDeg = dirRef.current * 360 * easeInOutQuad(p);
        }
        if (p >= 1) {
          hop.active = false;
          hopOffset = 0;
          rotDeg = modeRef.current === "dash" ? dirRef.current * 6 : 0;
        }
      }

      pos.y = currentLedge.y + hopOffset;
      applyAnchorTransform(pos.x, pos.y, rotDeg);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      stopLoop();
      syncLedges(true);
      if (reducedQuery.matches || paused || exiting || !inView || document.hidden) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const handleResize = () => {
      syncLedges(true);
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

    const stageEl = stageRef.current;
    const stripEl = stageEl?.closest(".container")?.querySelector(".trigger-strip") ?? null;
    const handleStripScroll = () => syncLedges(true);
    stripEl?.addEventListener("scroll", handleStripScroll, { passive: true });

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined" && (stageEl || stripEl)) {
      const targetVisibility = new Map<Element, boolean>();
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          entries.forEach((entry) => {
            targetVisibility.set(entry.target, entry.isIntersecting);
          });
          const nextInView = Array.from(targetVisibility.values()).some(Boolean);
          if (nextInView === inView) return;
          inView = nextInView;
          if (inView) {
            startLoop();
          } else {
            stopLoop();
          }
        },
        { threshold: 0 },
      );
      if (stageEl) {
        targetVisibility.set(stageEl, true);
        intersectionObserver.observe(stageEl);
      }
      if (stripEl) {
        targetVisibility.set(stripEl, true);
        intersectionObserver.observe(stripEl);
      }
    }

    let resizeObserver: ResizeObserver | null = null;
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        syncLedges(true);
      });
      if (titleRef.current) resizeObserver.observe(titleRef.current);
      if (stripEl) resizeObserver.observe(stripEl);
    }

    let fontsCancelled = false;
    void document.fonts?.ready.then(() => {
      if (!fontsCancelled) {
        syncLedges(true);
      }
    });

    return () => {
      fontsCancelled = true;
      stopLoop();
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedQuery.removeEventListener("change", startLoop);
      stripEl?.removeEventListener("scroll", handleStripScroll);
      intersectionObserver?.disconnect();
      resizeObserver?.disconnect();
    };
  }, [
    paused,
    exiting,
    titleRef,
    getLedgeRect,
    syncLedges,
    setLedgeSafe,
    setFacingSafe,
    setStepSafe,
    applyAnchorTransform,
  ]);

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (exiting) return;
    if (
      dragRef.current.pointerId !== -1 ||
      dragRef.current.active ||
      window.matchMedia(REDUCED_QUERY).matches
    ) {
      return;
    }
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const btn = btnRef.current;
    const stage = stageRef.current;
    if (!btn || !stage) return;

    springRef.current.active = false;
    delete btn.dataset.springing;
    hopRef.current.active = false;
    ledgeJumpRef.current.active = false;
    pendingJumpRef.current = null;

    const stageRect = stage.getBoundingClientRect();
    const drag = dragRef.current;
    drag.pointerId = event.pointerId;
    drag.active = false;
    drag.startClientX = event.clientX;
    drag.startClientY = event.clientY;
    drag.originX = posRef.current.x;
    drag.originY = posRef.current.y;
    drag.minX = -stageRect.left + 8;
    drag.maxX = Math.max(EDGE_PAD, window.innerWidth - stageRect.left - PET_WIDTH - 8);
    drag.minY = -stageRect.top + 8;
    drag.maxY = Math.max(0, window.innerHeight - stageRect.top - PET_HEIGHT - 8);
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

    if (!wasDragging || window.matchMedia(REDUCED_QUERY).matches) return;

    if (!cancelled) {
      suppressClickRef.current = true;
    }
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

    syncLedges(false);
    const layout = ledgesRef.current;
    const preferPills =
      layout.pills !== null &&
      Math.abs(posRef.current.y - layout.pills.y) < Math.abs(posRef.current.y - layout.title.y);
    const targetLedgeId: LedgeId = preferPills ? "pills" : "title";
    const targetLedge = preferPills && layout.pills ? layout.pills : layout.title;

    springRef.current = {
      active: true,
      targetLedge: targetLedgeId,
      targetX: clamp(posRef.current.x, targetLedge.minX, targetLedge.maxX),
      targetY: targetLedge.y,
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
    uiLang === "en" ? "Pixel pet. Click to dismiss, or drag." : "像素小宠，轻点收起或拖拽。";

  return (
    <div ref={stageRef} className="hero-pet-stage" data-exiting={exiting ? "true" : "false"}>
      <div ref={anchorRef} className="hero-pet-anchor">
        <button
          ref={btnRef}
          type="button"
          className="hero-pet-btn"
          data-ledge={activeLedge}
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
