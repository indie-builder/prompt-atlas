import { useCallback, useEffect, useRef, useState } from "react";
import { WALKER_QUIPS } from "../lib/easterEggs";
import type { UiLang } from "../lib/labels";
import { playBoop } from "../lib/sound";
import { PixelWalkerSprite, type WalkerDirection, type WalkerStep } from "./PixelWalkerSprite";

interface HeroPixelPetProps {
  uiLang: UiLang;
  paused: boolean;
  onWalkerBoop: () => void;
  onLuckyDraw: () => void;
}

type PetMotionKind = "idle" | "jump" | "flip";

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

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";
const FINE_POINTER_QUERY = "(hover: hover) and (pointer: fine)";
const GLANCE_RADIUS_PX = 340;
const DRAG_THRESHOLD_PX = 6;
const TRIPLE_CLICK_WINDOW_MS = 1200;
const BUBBLE_DURATION_MS = 2600;
const SPRING_STIFFNESS = 210;
const SPRING_DAMPING = 16;
const MAX_RELEASE_VELOCITY = 1400;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function HeroPixelPet({ uiLang, paused, onWalkerBoop, onLuckyDraw }: HeroPixelPetProps) {
  const [facing, setFacing] = useState<WalkerDirection>("left");
  const [step, setStep] = useState<WalkerStep>(0);
  const [motionKind, setMotionKind] = useState<PetMotionKind>("idle");
  const [speechText, setSpeechText] = useState<string | null>(null);

  const btnRef = useRef<HTMLButtonElement | null>(null);
  const facingRef = useRef<WalkerDirection>("left");
  const stepRef = useRef<WalkerStep>(0);
  const posRef = useRef({ x: 0, y: 0 });
  const velRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef<DragState>({
    pointerId: -1,
    active: false,
    startClientX: 0,
    startClientY: 0,
    originX: 0,
    originY: 0,
    minX: -240,
    maxX: 120,
    minY: -120,
    maxY: 260,
    wiggleDist: 0,
    lastClientX: 0,
    samples: [],
  });
  const springRafRef = useRef<number>(0);
  const suppressClickRef = useRef<boolean>(false);
  const quipIndexRef = useRef<number>(0);
  const clickStampsRef = useRef<number[]>([]);
  const speechTimerRef = useRef<number | null>(null);
  const motionTimerRef = useRef<number | null>(null);
  const luckyTimerRef = useRef<number | null>(null);

  const setFacingSafe = useCallback((next: WalkerDirection) => {
    if (facingRef.current !== next) {
      facingRef.current = next;
      setFacing(next);
    }
  }, []);

  function setStepSafe(next: WalkerStep) {
    if (stepRef.current !== next) {
      stepRef.current = next;
      setStep(next);
    }
  }

  function stopSpring() {
    if (springRafRef.current !== 0) {
      window.cancelAnimationFrame(springRafRef.current);
      springRafRef.current = 0;
    }
    if (btnRef.current) {
      delete btnRef.current.dataset.springing;
    }
  }

  function applyTransform(x: number, y: number, tiltDeg: number) {
    const el = btnRef.current;
    if (!el) return;
    el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) rotate(${tiltDeg.toFixed(1)}deg)`;
  }

  useEffect(() => {
    const fineQuery = window.matchMedia(FINE_POINTER_QUERY);
    const reducedQuery = window.matchMedia(REDUCED_QUERY);

    function handlePointerMove(event: PointerEvent) {
      if (
        event.pointerType !== "mouse" ||
        !fineQuery.matches ||
        reducedQuery.matches ||
        paused ||
        document.hidden ||
        dragRef.current.active ||
        springRafRef.current !== 0
      ) {
        return;
      }
      const el = btnRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      if (Math.hypot(event.clientX - cx, event.clientY - cy) <= GLANCE_RADIUS_PX) {
        setFacingSafe(event.clientX < cx ? "left" : "right");
      }
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
    };
  }, [paused, setFacingSafe]);

  useEffect(() => {
    return () => {
      if (springRafRef.current !== 0) window.cancelAnimationFrame(springRafRef.current);
      if (speechTimerRef.current !== null) window.clearTimeout(speechTimerRef.current);
      if (motionTimerRef.current !== null) window.clearTimeout(motionTimerRef.current);
      if (luckyTimerRef.current !== null) window.clearTimeout(luckyTimerRef.current);
    };
  }, []);

  function runReturnSpring(initialVx: number, initialVy: number) {
    stopSpring();
    if (btnRef.current) {
      btnRef.current.dataset.springing = "true";
    }
    velRef.current = {
      x: clamp(initialVx, -MAX_RELEASE_VELOCITY, MAX_RELEASE_VELOCITY),
      y: clamp(initialVy, -MAX_RELEASE_VELOCITY, MAX_RELEASE_VELOCITY),
    };
    let lastTime = performance.now();
    let strideAccum = 0;

    const frame = (now: number) => {
      springRafRef.current = 0;
      const dt = Math.min(0.032, Math.max(0.004, (now - lastTime) / 1000));
      lastTime = now;

      const pos = posRef.current;
      const vel = velRef.current;
      const ax = -SPRING_STIFFNESS * pos.x - SPRING_DAMPING * vel.x;
      const ay = -SPRING_STIFFNESS * pos.y - SPRING_DAMPING * vel.y;

      vel.x += ax * dt;
      vel.y += ay * dt;
      pos.x += vel.x * dt;
      pos.y += vel.y * dt;

      const speed = Math.hypot(vel.x, vel.y);
      const dist = Math.hypot(pos.x, pos.y);
      if (dist < 0.35 && speed < 4) {
        pos.x = 0;
        pos.y = 0;
        vel.x = 0;
        vel.y = 0;
        if (btnRef.current) {
          btnRef.current.style.transform = "";
          delete btnRef.current.dataset.springing;
        }
        setStepSafe(0);
        return;
      }

      const tilt = clamp(vel.x * 0.015, -24, 24);
      applyTransform(pos.x, pos.y, tilt);
      if (Math.abs(vel.x) > 40) {
        setFacingSafe(vel.x < 0 ? "left" : "right");
      }
      if (speed > 95) {
        strideAccum += speed * dt;
        setStepSafe(Math.floor(strideAccum / 22) % 2 === 0 ? 0 : 1);
      } else {
        setStepSafe(0);
      }
      springRafRef.current = window.requestAnimationFrame(frame);
    };

    springRafRef.current = window.requestAnimationFrame(frame);
  }

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const el = btnRef.current;
    if (!el) return;
    stopSpring();
    const rect = el.getBoundingClientRect();
    const restLeft = rect.left - posRef.current.x;
    const restTop = rect.top - posRef.current.y;
    const restRight = restLeft + rect.width;
    const restBottom = restTop + rect.height;

    const drag = dragRef.current;
    drag.pointerId = event.pointerId;
    drag.active = false;
    drag.startClientX = event.clientX;
    drag.startClientY = event.clientY;
    drag.originX = posRef.current.x;
    drag.originY = posRef.current.y;
    drag.minX = -restLeft + 8;
    drag.maxX = Math.max(0, window.innerWidth - restRight - 8);
    drag.minY = -restTop + 8;
    drag.maxY = Math.max(0, window.innerHeight - restBottom - 8);
    drag.wiggleDist = 0;
    drag.lastClientX = event.clientX;
    drag.samples = [{ x: posRef.current.x, y: posRef.current.y, t: performance.now() }];
    el.setPointerCapture(event.pointerId);
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) return;
    if (window.matchMedia(REDUCED_QUERY).matches) return;

    const rawDx = event.clientX - drag.startClientX;
    const rawDy = event.clientY - drag.startClientY;

    if (!drag.active) {
      if (Math.hypot(rawDx, rawDy) < DRAG_THRESHOLD_PX) return;
      drag.active = true;
      if (btnRef.current) {
        btnRef.current.dataset.dragging = "true";
      }
      setMotionKind("idle");
      setSpeechText(null);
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
    applyTransform(nextX, nextY, tilt);

    if (Math.abs(deltaX) > 1.5) {
      setFacingSafe(deltaX < 0 ? "left" : "right");
    }
    drag.wiggleDist += moveStep;
    setStepSafe(Math.floor(drag.wiggleDist / 16) % 2 === 0 ? 0 : 1);
  }

  function finishDrag(event: React.PointerEvent<HTMLButtonElement>, cancelled: boolean) {
    const drag = dragRef.current;
    if (drag.pointerId !== event.pointerId) return;
    const el = btnRef.current;
    if (el?.hasPointerCapture(event.pointerId)) {
      el.releasePointerCapture(event.pointerId);
    }
    const wasDragging = drag.active;
    drag.pointerId = -1;
    drag.active = false;
    if (el) {
      delete el.dataset.dragging;
    }

    if (!wasDragging) {
      if (Math.hypot(posRef.current.x, posRef.current.y) > 0.5) {
        runReturnSpring(0, 0);
      }
      return;
    }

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
    runReturnSpring(vx, vy);
  }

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

  function handleClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    onWalkerBoop();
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

  const label =
    uiLang === "en"
      ? "Pixel mascot — click to chat, triple-click for lucky draw, or drag and toss"
      : "方块像素小人——轻点对话、三连击抽签，或拖拽抛掷";

  return (
    <div className="hero-pet-slot">
      <button
        ref={btnRef}
        type="button"
        className="hero-pet-btn"
        data-motion={motionKind}
        aria-label={label}
        title={label}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={(event) => finishDrag(event, false)}
        onPointerCancel={(event) => finishDrag(event, true)}
        onClick={handleClick}
      >
        <PixelWalkerSprite facing={facing} step={step} className="hero-pet-art" />
        {speechText && (
          <span className="hero-pet-bubble" role="status" aria-live="polite">
            {speechText}
          </span>
        )}
      </button>
    </div>
  );
}
