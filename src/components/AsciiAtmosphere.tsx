import { useEffect, useRef } from "react";

interface AsciiAtmosphereProps {
  theme: "light" | "dark";
  paused?: boolean;
  overdrive?: boolean;
}

interface RainColumn {
  x: number;
  headRow: number;
  speed: number;
  tailLength: number;
  mutateAccum: number;
  accentBlue: boolean;
  rippleBoost: number;
  glyphs: string[];
}

interface LoopController {
  setPaused: (nextPaused: boolean) => void;
}

const CHARSET = "0123456789ABCDEFabcdef/+*#<>-:=.{}[]";
const COL_SPACING = 22;
const ROW_HEIGHT = 20;
const TRAIL_LUT_SIZE = 16;
const FRAME_INTERVAL_MS = 34;
const RIPPLE_RADIUS = 95;

function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function pickGlyph(seed: number): string {
  const idx = Math.floor(Math.abs(seed) * CHARSET.length) % CHARSET.length;
  return CHARSET.charAt(idx);
}

function buildTrailLut(
  theme: "light" | "dark",
  variant: "mono" | "blue" | "ripple",
  overdrive: boolean,
): string[] {
  return Array.from({ length: TRAIL_LUT_SIZE }, (_, idx) => {
    const decay = idx / (TRAIL_LUT_SIZE - 1);
    const curve = decay * decay;
    if (variant === "ripple") {
      if (theme === "dark") {
        const alpha = 0.1 + 0.34 * curve;
        const r = Math.round(96 + 48 * decay);
        const g = Math.round(165 + 48 * decay);
        const b = Math.round(250 + 3 * decay);
        return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      }
      const alpha = 0.09 + 0.28 * curve;
      const r = Math.round(59 - 22 * decay);
      const g = Math.round(130 - 31 * decay);
      const b = Math.round(246 - 11 * decay);
      return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    }
    if (variant === "blue") {
      if (overdrive) {
        if (theme === "dark") {
          const alpha = 0.09 + 0.3 * curve;
          const r = Math.round(56 + 69 * decay);
          const g = Math.round(189 + 22 * decay);
          const b = Math.round(248 + 4 * decay);
          return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
        }
        const alpha = 0.08 + 0.25 * curve;
        const r = Math.round(59 - 30 * decay);
        const g = Math.round(130 - 52 * decay);
        const b = Math.round(246 - 30 * decay);
        return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      }
      if (theme === "dark") {
        const alpha = 0.06 + 0.18 * curve;
        return `rgba(96, 165, 250, ${alpha.toFixed(3)})`;
      }
      const alpha = 0.06 + 0.155 * curve;
      const r = Math.round(96 - 37 * decay);
      const g = Math.round(165 - 35 * decay);
      const b = Math.round(250 - 4 * decay);
      return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    }
    if (overdrive) {
      if (theme === "dark") {
        const alpha = 0.05 + 0.19 * curve;
        return `rgba(96, 165, 250, ${alpha.toFixed(3)})`;
      }
      const alpha = 0.045 + 0.16 * curve;
      return `rgba(37, 99, 235, ${alpha.toFixed(3)})`;
    }
    if (theme === "dark") {
      const alpha = 0.025 + 0.115 * curve;
      return `rgba(250, 250, 250, ${alpha.toFixed(3)})`;
    }
    const alpha = 0.02 + 0.1 * curve;
    return `rgba(32, 32, 32, ${alpha.toFixed(3)})`;
  });
}

export function AsciiAtmosphere({
  theme,
  paused = false,
  overdrive = false,
}: AsciiAtmosphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pausedRef = useRef(paused);
  const controllerRef = useRef<LoopController | null>(null);

  useEffect(() => {
    pausedRef.current = paused;
    controllerRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");

    const monoHead = overdrive
      ? theme === "dark"
        ? "rgba(96, 165, 250, 0.58)"
        : "rgba(37, 99, 235, 0.48)"
      : theme === "dark"
        ? "rgba(250, 250, 250, 0.26)"
        : "rgba(32, 32, 32, 0.22)";
    const blueHead = overdrive
      ? theme === "dark"
        ? "rgba(125, 211, 252, 0.78)"
        : "rgba(29, 78, 216, 0.64)"
      : theme === "dark"
        ? "rgba(147, 197, 253, 0.50)"
        : "rgba(59, 130, 246, 0.42)";
    const rippleHead = overdrive
      ? theme === "dark"
        ? "rgba(186, 230, 253, 0.92)"
        : "rgba(2, 132, 199, 0.82)"
      : theme === "dark"
        ? "rgba(125, 211, 252, 0.78)"
        : "rgba(37, 99, 235, 0.68)";

    const monoTrailLut = buildTrailLut(theme, "mono", overdrive);
    const blueTrailLut = buildTrailLut(theme, "blue", overdrive);
    const rippleTrailLut = buildTrailLut(theme, "ripple", overdrive);

    const skipThreshold = overdrive ? 0.08 : 0.24;
    const blueThreshold = overdrive ? 0.78 : 0.4;
    const speedMultiplier = overdrive ? 1.7 : 1;

    let columns: RainColumn[] = [];
    let rowCount = 0;
    let cssWidth = 1;
    let cssHeight = 1;
    let rafId = 0;
    let lastTime = 0;
    let lastRenderTime = 0;
    let mutateCounter = 1;

    function initStreams(width: number, height: number) {
      const colCount = Math.max(1, Math.ceil(width / COL_SPACING));
      rowCount = Math.max(12, Math.ceil(height / ROW_HEIGHT) + 2);
      const nextColumns: RainColumn[] = [];

      for (let col = 0; col < colCount; col += 1) {
        if (seeded(col, 1) < skipThreshold) continue;
        const tailLength = 7 + Math.floor(seeded(col, 2) * (overdrive ? 12 : 10));
        const speed = (2.4 + seeded(col, 3) * 4.4) * speedMultiplier;
        const headRow = seeded(col, 4) * (rowCount + tailLength) - tailLength * 0.4;
        const accentBlue = seeded(col, 29) < blueThreshold;
        const glyphs = Array.from({ length: rowCount }, (_, row) =>
          pickGlyph(seeded(col * 31 + row, 5)),
        );
        nextColumns.push({
          x: col * COL_SPACING + 6,
          headRow,
          speed,
          tailLength,
          mutateAccum: seeded(col, 6),
          accentBlue,
          rippleBoost: 0,
          glyphs,
        });
      }
      columns = nextColumns;
    }

    function applySize(rawWidth: number, rawHeight: number) {
      if (!canvas || !context) return;
      const width = Math.max(1, Math.floor(rawWidth));
      const height = Math.max(1, Math.floor(rawHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(width * dpr);
      const targetH = Math.floor(height * dpr);
      cssWidth = width;
      cssHeight = height;
      if (columns.length === 0 || canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        initStreams(width, height);
      }
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function drawFrame() {
      if (!context) return;
      context.clearRect(0, 0, cssWidth, cssHeight);
      context.font = '400 12px ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace';
      context.textBaseline = "top";

      for (const stream of columns) {
        const headInt = Math.floor(stream.headRow);
        const isRippled = stream.rippleBoost > 0.12;
        const lut = isRippled ? rippleTrailLut : stream.accentBlue ? blueTrailLut : monoTrailLut;
        const headColor = isRippled ? rippleHead : stream.accentBlue ? blueHead : monoHead;
        for (let offset = 0; offset <= stream.tailLength; offset += 1) {
          const row = headInt - offset;
          if (row < 0 || row >= rowCount) continue;
          const glyph = stream.glyphs[row];
          if (!glyph) continue;
          const y = row * ROW_HEIGHT + 2;
          if (offset === 0) {
            context.fillStyle = headColor;
          } else {
            const decay = 1 - offset / (stream.tailLength + 1);
            const boostedDecay = isRippled ? Math.min(1, decay + stream.rippleBoost * 0.28) : decay;
            const lutIndex = Math.max(
              0,
              Math.min(TRAIL_LUT_SIZE - 1, Math.round(boostedDecay * (TRAIL_LUT_SIZE - 1))),
            );
            context.fillStyle = lut[lutIndex] ?? headColor;
          }
          context.fillText(glyph, stream.x, y);
        }
      }
    }

    function advance(dtSeconds: number) {
      for (const stream of columns) {
        const prevRow = Math.floor(stream.headRow);
        const rippleSpeedBoost = stream.rippleBoost > 0.05 ? 1 + stream.rippleBoost * 0.45 : 1;
        stream.headRow += stream.speed * rippleSpeedBoost * dtSeconds;
        if (stream.rippleBoost > 0) {
          stream.rippleBoost = Math.max(0, stream.rippleBoost - dtSeconds * 2.2);
        }
        const currRow = Math.floor(stream.headRow);
        if (currRow !== prevRow && currRow >= 0 && currRow < rowCount) {
          mutateCounter += 1;
          stream.glyphs[currRow] = pickGlyph(seeded(currRow + stream.x, mutateCounter));
        }
        stream.mutateAccum += dtSeconds;
        if (stream.mutateAccum > 0.35) {
          stream.mutateAccum = 0;
          const flickerRow =
            Math.floor(stream.headRow) - Math.floor(seeded(mutateCounter, 9) * stream.tailLength);
          if (flickerRow >= 0 && flickerRow < rowCount) {
            mutateCounter += 1;
            stream.glyphs[flickerRow] = pickGlyph(seeded(flickerRow, mutateCounter));
          }
        }
        if (stream.headRow - stream.tailLength > rowCount) {
          mutateCounter += 1;
          stream.headRow = -seeded(mutateCounter, 13) * 6;
          stream.speed = (2.4 + seeded(mutateCounter, 17) * 4.4) * speedMultiplier;
          stream.tailLength = 7 + Math.floor(seeded(mutateCounter, 23) * (overdrive ? 12 : 10));
          stream.accentBlue = seeded(mutateCounter, 31) < blueThreshold;
        }
      }
    }

    function stopLoop() {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    function tick(now: number) {
      if (pausedRef.current || document.hidden || reducedMotionQuery.matches) {
        rafId = 0;
        return;
      }
      if (lastRenderTime === 0 || now - lastRenderTime >= FRAME_INTERVAL_MS) {
        const dt = lastTime === 0 ? 0.034 : Math.min((now - lastTime) / 1000, 0.08);
        lastTime = now;
        lastRenderTime = now;
        advance(dt);
        drawFrame();
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function startLoop() {
      if (rafId !== 0 || pausedRef.current || document.hidden || reducedMotionQuery.matches) {
        return;
      }
      const now = performance.now();
      lastTime = now;
      lastRenderTime = now;
      rafId = window.requestAnimationFrame(tick);
    }

    function handlePointerMove(event: PointerEvent) {
      if (
        event.pointerType !== "mouse" ||
        !finePointerQuery.matches ||
        pausedRef.current ||
        reducedMotionQuery.matches ||
        document.hidden
      ) {
        return;
      }
      if (event.clientY < 0 || event.clientY > cssHeight) return;
      const pointerRow = Math.floor(event.clientY / ROW_HEIGHT);
      for (const stream of columns) {
        const dist = Math.abs(stream.x - event.clientX);
        if (dist >= RIPPLE_RADIUS) continue;
        const proximity = 1 - dist / RIPPLE_RADIUS;
        if (proximity > stream.rippleBoost) {
          stream.rippleBoost = proximity;
        }
        if (proximity > 0.35 && pointerRow >= 0 && pointerRow < rowCount) {
          mutateCounter += 1;
          stream.glyphs[pointerRow] = pickGlyph(seeded(pointerRow + stream.x, mutateCounter));
        }
      }
    }

    function clearPointerBoost() {
      for (const stream of columns) {
        stream.rippleBoost = 0;
      }
    }

    controllerRef.current = {
      setPaused(nextPaused: boolean) {
        if (nextPaused) {
          stopLoop();
        } else {
          startLoop();
        }
      },
    };

    const initialRect = canvas.getBoundingClientRect();
    applySize(initialRect.width, initialRect.height);
    drawFrame();
    startLoop();

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        applySize(width, height);
        drawFrame();
      }
    });
    resizeObserver.observe(canvas);

    function handleVisibility() {
      if (document.hidden) {
        stopLoop();
      } else {
        drawFrame();
        startLoop();
      }
    }

    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("blur", clearPointerBoost);
    document.addEventListener("mouseleave", clearPointerBoost);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      controllerRef.current = null;
      stopLoop();
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("blur", clearPointerBoost);
      document.removeEventListener("mouseleave", clearPointerBoost);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [theme, overdrive]);

  return (
    <div
      className="digital-rain-backdrop"
      data-overdrive={overdrive ? "true" : "false"}
      aria-hidden="true"
    >
      <canvas ref={canvasRef} className="digital-rain-canvas" />
    </div>
  );
}
