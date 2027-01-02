import { useEffect, useRef } from "react";

interface AsciiAtmosphereProps {
  theme: "light" | "dark";
  paused?: boolean;
  overdrive?: boolean;
}

interface RainColumn {
  col: number;
  x: number;
  headRow: number;
  baseSpeed: number;
  tailLength: number;
  mutateAccum: number;
  accentBlue: boolean;
  rippleBoost: number;
  glyphs: string[];
}

interface Shockwave {
  x: number;
  y: number;
  bornAt: number;
  duration: number;
  maxRadius: number;
}

interface TrailPoint {
  x: number;
  y: number;
  bornAt: number;
}

interface LoopController {
  setPaused: (nextPaused: boolean) => void;
  setAppearance: (nextTheme: "light" | "dark", nextOverdrive: boolean) => void;
}

const CHARSET = "0123456789ABCDEFabcdef/+*#<>-:=.{}[]";
const SPARK_CHARSET = "*+#/>01";
const INTERACTIVE_BLOCK_SELECTOR =
  'a, button, input, textarea, select, [role="button"], [role="dialog"], [role="listbox"], .editorial-title, .prompt-card, .prompt-compact-row, .filter-bar, .floating-dock, .author-directory, .author-spotlight';
const COL_SPACING = 22;
const ROW_HEIGHT = 20;
const TRAIL_LUT_SIZE = 16;
const FRAME_INTERVAL_MS = 34;
const OVERDRIVE_EXIT_MS = 260;
const RIPPLE_RADIUS = 95;
const SHOCKWAVE_DURATION_MS = 880;
const SHOCKWAVE_MAX_RADIUS = 240;
const SHOCKWAVE_RING_HALF = 34;
const MAX_SHOCKWAVES = 4;
const TRAIL_DURATION_MS = 540;
const TRAIL_RADIUS = 56;
const MAX_TRAIL_POINTS = 28;

function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function pickGlyph(seed: number): string {
  const idx = Math.floor(Math.abs(seed) * CHARSET.length) % CHARSET.length;
  return CHARSET.charAt(idx);
}

function pickSparkGlyph(seed: number): string {
  const idx = Math.floor(Math.abs(seed) * SPARK_CHARSET.length) % SPARK_CHARSET.length;
  return SPARK_CHARSET.charAt(idx);
}

function isBlankCanvasTarget(target: EventTarget | null): boolean {
  if (target instanceof Element && target.closest(INTERACTIVE_BLOCK_SELECTOR)) {
    return false;
  }
  return true;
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
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const ambientProbeRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const themeRef = useRef(theme);
  const overdriveRef = useRef(overdrive);
  const pausedRef = useRef(paused);
  const controllerRef = useRef<LoopController | null>(null);

  useEffect(() => {
    const backdrop = backdropRef.current;
    const ambientProbe = ambientProbeRef.current;
    const canvas = canvasRef.current;
    if (!backdrop || !canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const finePointerQuery = window.matchMedia("(hover: hover) and (pointer: fine)");

    let activeTheme = themeRef.current;
    let activeOverdrive = overdriveRef.current;
    let activePaused = pausedRef.current;
    let monoHead = "";
    let blueHead = "";
    let rippleHead = "";
    let monoTrailLut: string[] = [];
    let blueTrailLut: string[] = [];
    let rippleTrailLut: string[] = [];
    let skipThreshold = 0.24;
    let blueThreshold = 0.4;
    let speedMultiplier = 1;

    function syncPalette() {
      monoHead = activeOverdrive
        ? activeTheme === "dark"
          ? "rgba(96, 165, 250, 0.58)"
          : "rgba(37, 99, 235, 0.48)"
        : activeTheme === "dark"
          ? "rgba(250, 250, 250, 0.26)"
          : "rgba(32, 32, 32, 0.22)";
      blueHead = activeOverdrive
        ? activeTheme === "dark"
          ? "rgba(125, 211, 252, 0.78)"
          : "rgba(29, 78, 216, 0.64)"
        : activeTheme === "dark"
          ? "rgba(147, 197, 253, 0.50)"
          : "rgba(59, 130, 246, 0.42)";
      rippleHead = activeOverdrive
        ? activeTheme === "dark"
          ? "rgba(186, 230, 253, 0.92)"
          : "rgba(2, 132, 199, 0.82)"
        : activeTheme === "dark"
          ? "rgba(125, 211, 252, 0.78)"
          : "rgba(37, 99, 235, 0.68)";
      monoTrailLut = buildTrailLut(activeTheme, "mono", activeOverdrive);
      blueTrailLut = buildTrailLut(activeTheme, "blue", activeOverdrive);
      rippleTrailLut = buildTrailLut(activeTheme, "ripple", activeOverdrive);
      skipThreshold = activeOverdrive ? 0.08 : 0.24;
      blueThreshold = activeOverdrive ? 0.78 : 0.4;
      speedMultiplier = activeOverdrive ? 1.7 : 1;
    }

    syncPalette();

    let columns: RainColumn[] = [];
    let colCount = 0;
    let rowCount = 0;
    let cssWidth = 1;
    let cssHeight = 1;
    let ambientHeight = 1;
    let transformReady = false;
    let cachedCanvasRect: DOMRect | null = null;
    let closingActive = false;
    let closingTimer = 0;
    let rafId = 0;
    let lastTime = 0;
    let lastRenderTime = 0;
    let mutateCounter = 1;
    let shockwaves: Shockwave[] = [];
    let trailPoints: TrailPoint[] = [];
    let draggingCanvas = false;
    let activePointerId: number | null = null;
    let lastTrailAt = 0;

    function cancelClosingTimer() {
      if (closingTimer !== 0) {
        window.clearTimeout(closingTimer);
        closingTimer = 0;
      }
      closingActive = false;
      backdrop?.removeAttribute("data-closing");
    }

    function readAmbientHeight(fallbackHeight: number): number {
      const measured = ambientProbe ? ambientProbe.getBoundingClientRect().height : 0;
      return measured > 0 ? measured : fallbackHeight;
    }

    function syncStreams(width: number, height: number) {
      const nextColCount = Math.max(1, Math.ceil(width / COL_SPACING));
      const nextRowCount = Math.max(12, Math.ceil(height / ROW_HEIGHT) + 2);
      const activeCols = new Set<number>();

      columns = columns.filter((stream) => {
        if (stream.col >= nextColCount || seeded(stream.col, 1) < skipThreshold) {
          return false;
        }
        activeCols.add(stream.col);
        return true;
      });

      if (nextRowCount > rowCount) {
        for (const stream of columns) {
          for (let row = stream.glyphs.length; row < nextRowCount; row += 1) {
            stream.glyphs.push(pickGlyph(seeded(stream.col * 31 + row, 5)));
          }
        }
      }

      for (let col = 0; col < nextColCount; col += 1) {
        if (activeCols.has(col) || seeded(col, 1) < skipThreshold) continue;
        const tailLength = 7 + Math.floor(seeded(col, 2) * (activeOverdrive ? 12 : 10));
        const baseSpeed = 2.4 + seeded(col, 3) * 4.4;
        const headRow = seeded(col, 4) * (nextRowCount + tailLength) - tailLength * 0.4;
        const accentBlue = seeded(col, 29) < blueThreshold;
        const glyphs = Array.from({ length: nextRowCount }, (_, row) =>
          pickGlyph(seeded(col * 31 + row, 5)),
        );
        columns.push({
          col,
          x: col * COL_SPACING + 6,
          headRow,
          baseSpeed,
          tailLength,
          mutateAccum: seeded(col, 6),
          accentBlue,
          rippleBoost: 0,
          glyphs,
        });
      }

      colCount = nextColCount;
      rowCount = nextRowCount;
    }

    function applySize(rawWidth: number, rawHeight: number) {
      if (!canvas || !context) return;
      const width = Math.max(1, Math.floor(rawWidth));
      const height = Math.max(1, Math.floor(rawHeight));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(width * dpr);
      const targetH = Math.floor(height * dpr);
      const sizeChanged = targetW !== canvas.width || targetH !== canvas.height;
      cssWidth = width;
      cssHeight = height;
      cachedCanvasRect = null;
      ambientHeight = readAmbientHeight(height);
      if (sizeChanged) {
        canvas.width = targetW;
        canvas.height = targetH;
      }
      if (sizeChanged || !transformReady) {
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
        transformReady = true;
      }
      syncStreams(width, height);
    }

    function clearInteractions() {
      shockwaves = [];
      trailPoints = [];
      draggingCanvas = false;
      activePointerId = null;
      cachedCanvasRect = null;
      for (const stream of columns) {
        stream.rippleBoost = 0;
      }
    }

    function drawFrame(now: number) {
      if (!context) return;
      context.clearRect(0, 0, cssWidth, cssHeight);
      context.font = '400 12px ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace';
      context.textBaseline = "top";

      const visibleHeight =
        activeOverdrive || closingActive ? cssHeight : Math.min(cssHeight, ambientHeight);
      const visibleRowLimit = Math.max(
        0,
        Math.min(rowCount, Math.ceil((visibleHeight - 2) / ROW_HEIGHT)),
      );

      if (shockwaves.length > 0) {
        shockwaves = shockwaves.filter((wave) => now - wave.bornAt < wave.duration);
      }
      if (trailPoints.length > 0) {
        trailPoints = trailPoints.filter((point) => now - point.bornAt < TRAIL_DURATION_MS);
      }

      const activeWaves = shockwaves.map((wave) => {
        const progress = Math.min(1, Math.max(0, (now - wave.bornAt) / wave.duration));
        const eased = 1 - (1 - progress) * (1 - progress);
        return {
          x: wave.x,
          y: wave.y,
          radius: eased * wave.maxRadius,
          strength: 1 - progress,
        };
      });

      const activeTrails = trailPoints.map((point) => {
        const progress = Math.min(1, Math.max(0, (now - point.bornAt) / TRAIL_DURATION_MS));
        return {
          x: point.x,
          y: point.y,
          strength: 1 - progress,
        };
      });

      for (const stream of columns) {
        const headInt = Math.floor(stream.headRow);
        if (headInt - stream.tailLength >= visibleRowLimit) continue;
        const isRippled = stream.rippleBoost > 0.12;
        const lut = isRippled ? rippleTrailLut : stream.accentBlue ? blueTrailLut : monoTrailLut;
        const headColor = isRippled ? rippleHead : stream.accentBlue ? blueHead : monoHead;
        for (let offset = 0; offset <= stream.tailLength; offset += 1) {
          const row = headInt - offset;
          if (row < 0 || row >= visibleRowLimit) continue;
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

      if (
        visibleRowLimit > 0 &&
        (activeWaves.length > 0 || activeTrails.length > 0) &&
        !reducedMotionQuery.matches
      ) {
        const maxVisibleRow = visibleRowLimit - 1;
        let minCol = colCount;
        let maxCol = -1;
        let minRow = visibleRowLimit;
        let maxRow = -1;

        for (const wave of activeWaves) {
          const reach = wave.radius + SHOCKWAVE_RING_HALF;
          minCol = Math.min(minCol, Math.max(0, Math.floor((wave.x - reach) / COL_SPACING)));
          maxCol = Math.max(
            maxCol,
            Math.min(colCount - 1, Math.ceil((wave.x + reach) / COL_SPACING)),
          );
          minRow = Math.min(minRow, Math.max(0, Math.floor((wave.y - reach) / ROW_HEIGHT)));
          maxRow = Math.max(
            maxRow,
            Math.min(maxVisibleRow, Math.ceil((wave.y + reach) / ROW_HEIGHT)),
          );
        }

        for (const pt of activeTrails) {
          minCol = Math.min(minCol, Math.max(0, Math.floor((pt.x - TRAIL_RADIUS) / COL_SPACING)));
          maxCol = Math.max(
            maxCol,
            Math.min(colCount - 1, Math.ceil((pt.x + TRAIL_RADIUS) / COL_SPACING)),
          );
          minRow = Math.min(minRow, Math.max(0, Math.floor((pt.y - TRAIL_RADIUS) / ROW_HEIGHT)));
          maxRow = Math.max(
            maxRow,
            Math.min(maxVisibleRow, Math.ceil((pt.y + TRAIL_RADIUS) / ROW_HEIGHT)),
          );
        }

        const timeStep = Math.floor(now / 55);
        for (let col = minCol; col <= maxCol; col += 1) {
          const x = col * COL_SPACING + 6;
          for (let row = minRow; row <= maxRow; row += 1) {
            const y = row * ROW_HEIGHT + 2;
            const cx = x + 3;
            const cy = y + 6;
            let intensity = 0;

            for (const wave of activeWaves) {
              const dist = Math.hypot(cx - wave.x, cy - wave.y);
              const band = Math.abs(dist - wave.radius);
              if (band < SHOCKWAVE_RING_HALF) {
                const candidate = (1 - band / SHOCKWAVE_RING_HALF) * wave.strength;
                if (candidate > intensity) intensity = candidate;
              }
            }

            for (const pt of activeTrails) {
              const dist = Math.hypot(cx - pt.x, cy - pt.y);
              if (dist < TRAIL_RADIUS) {
                const candidate = (1 - dist / TRAIL_RADIUS) * pt.strength * 0.92;
                if (candidate > intensity) intensity = candidate;
              }
            }

            if (intensity <= 0.08) continue;
            const alpha = Math.min(0.95, 0.16 + intensity * (activeTheme === "dark" ? 0.78 : 0.66));
            context.fillStyle =
              activeTheme === "dark"
                ? intensity > 0.45
                  ? `rgba(56, 189, 248, ${alpha.toFixed(3)})`
                  : `rgba(96, 165, 250, ${alpha.toFixed(3)})`
                : intensity > 0.45
                  ? `rgba(14, 165, 233, ${alpha.toFixed(3)})`
                  : `rgba(37, 99, 235, ${alpha.toFixed(3)})`;
            const spark = pickSparkGlyph(seeded(col * 17 + row * 31, timeStep));
            context.fillText(spark, x, y);
          }
        }
      }
    }

    function advance(dtSeconds: number) {
      for (const stream of columns) {
        const prevRow = Math.floor(stream.headRow);
        const rippleSpeedBoost = stream.rippleBoost > 0.05 ? 1 + stream.rippleBoost * 0.45 : 1;
        stream.headRow += stream.baseSpeed * speedMultiplier * rippleSpeedBoost * dtSeconds;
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
          stream.baseSpeed = 2.4 + seeded(mutateCounter, 17) * 4.4;
          stream.tailLength =
            7 + Math.floor(seeded(mutateCounter, 23) * (activeOverdrive ? 12 : 10));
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
        drawFrame(now);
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

    function handlePointerDown(event: PointerEvent) {
      if (
        (event.pointerType === "mouse" && event.button !== 0) ||
        pausedRef.current ||
        reducedMotionQuery.matches ||
        document.hidden ||
        !canvas
      ) {
        return;
      }
      if (!isBlankCanvasTarget(event.target)) return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const visibleHeight = activeOverdrive ? cssHeight : Math.min(cssHeight, ambientHeight);
      if (x < 0 || y < 0 || x > rect.width || y > Math.min(rect.height, visibleHeight)) return;

      cachedCanvasRect = rect;
      const now = performance.now();
      if (shockwaves.length >= MAX_SHOCKWAVES) {
        shockwaves.shift();
      }
      shockwaves.push({
        x,
        y,
        bornAt: now,
        duration: SHOCKWAVE_DURATION_MS,
        maxRadius: SHOCKWAVE_MAX_RADIUS,
      });

      draggingCanvas = true;
      activePointerId = event.pointerId;
      lastTrailAt = now;
      if (trailPoints.length >= MAX_TRAIL_POINTS) {
        trailPoints.shift();
      }
      trailPoints.push({ x, y, bornAt: now });
      drawFrame(now);
      startLoop();
    }

    function handlePointerMove(event: PointerEvent) {
      if (pausedRef.current || reducedMotionQuery.matches || document.hidden || !canvas) {
        return;
      }
      if (!isBlankCanvasTarget(event.target)) return;

      const visibleHeight = activeOverdrive ? cssHeight : Math.min(cssHeight, ambientHeight);

      if (draggingCanvas && event.pointerId === activePointerId) {
        const rect = cachedCanvasRect ?? canvas.getBoundingClientRect();
        cachedCanvasRect = rect;
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        const now = performance.now();
        if (
          x >= 0 &&
          y >= 0 &&
          x <= rect.width &&
          y <= Math.min(rect.height, visibleHeight) &&
          now - lastTrailAt >= 18
        ) {
          lastTrailAt = now;
          if (trailPoints.length >= MAX_TRAIL_POINTS) {
            trailPoints.shift();
          }
          trailPoints.push({ x, y, bornAt: now });
        }
      }

      if (event.pointerType !== "mouse" || !finePointerQuery.matches) {
        return;
      }
      if (event.clientY < 0 || event.clientY > visibleHeight) return;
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

    function handlePointerUp(event: PointerEvent) {
      if (draggingCanvas && event.pointerId === activePointerId) {
        draggingCanvas = false;
        activePointerId = null;
        cachedCanvasRect = null;
      }
    }

    function handleSelectStart(event: Event) {
      if (draggingCanvas) {
        event.preventDefault();
      }
    }

    function handleReducedChange() {
      if (reducedMotionQuery.matches) {
        cancelClosingTimer();
        clearInteractions();
        stopLoop();
        drawFrame(performance.now());
      } else {
        startLoop();
      }
    }

    controllerRef.current = {
      setPaused(nextPaused: boolean) {
        if (nextPaused === activePaused) return;
        activePaused = nextPaused;
        if (nextPaused) {
          clearInteractions();
          stopLoop();
        } else if (!document.hidden) {
          drawFrame(performance.now());
          startLoop();
        }
      },
      setAppearance(nextTheme: "light" | "dark", nextOverdrive: boolean) {
        if (nextTheme === activeTheme && nextOverdrive === activeOverdrive) return;
        const wasOverdrive = activeOverdrive;
        activeTheme = nextTheme;
        activeOverdrive = nextOverdrive;
        syncPalette();
        if (nextOverdrive !== wasOverdrive) {
          syncStreams(cssWidth, cssHeight);
        }

        if (nextOverdrive) {
          cancelClosingTimer();
        } else if (wasOverdrive) {
          cancelClosingTimer();
          if (!reducedMotionQuery.matches) {
            closingActive = true;
            backdrop.setAttribute("data-closing", "true");
            closingTimer = window.setTimeout(() => {
              closingTimer = 0;
              closingActive = false;
              backdrop.removeAttribute("data-closing");
              if (!pausedRef.current && !document.hidden) {
                drawFrame(performance.now());
              }
            }, OVERDRIVE_EXIT_MS);
          }
        }

        if (!pausedRef.current && !document.hidden) {
          drawFrame(performance.now());
        }
      },
    };

    const initialRect = canvas.getBoundingClientRect();
    applySize(initialRect.width, initialRect.height);
    drawFrame(performance.now());
    startLoop();

    const resizeObserver = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const { width, height } = entry.contentRect;
      if (width > 0 && height > 0) {
        applySize(width, height);
        drawFrame(performance.now());
      }
    });
    resizeObserver.observe(canvas);

    function handleVisibility() {
      if (document.hidden) {
        clearInteractions();
        stopLoop();
      } else {
        drawFrame(performance.now());
        startLoop();
      }
    }

    window.addEventListener("pointerdown", handlePointerDown, { passive: true });
    window.addEventListener("pointermove", handlePointerMove, { passive: true });
    window.addEventListener("pointerup", handlePointerUp, { passive: true });
    window.addEventListener("pointercancel", handlePointerUp, { passive: true });
    window.addEventListener("blur", clearInteractions);
    document.addEventListener("selectstart", handleSelectStart);
    document.addEventListener("mouseleave", clearInteractions);
    document.addEventListener("visibilitychange", handleVisibility);
    reducedMotionQuery.addEventListener("change", handleReducedChange);

    return () => {
      controllerRef.current = null;
      cancelClosingTimer();
      clearInteractions();
      stopLoop();
      resizeObserver.disconnect();
      window.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
      window.removeEventListener("blur", clearInteractions);
      document.removeEventListener("selectstart", handleSelectStart);
      document.removeEventListener("mouseleave", clearInteractions);
      document.removeEventListener("visibilitychange", handleVisibility);
      reducedMotionQuery.removeEventListener("change", handleReducedChange);
    };
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
    controllerRef.current?.setPaused(paused);
  }, [paused]);

  useEffect(() => {
    themeRef.current = theme;
    overdriveRef.current = overdrive;
    controllerRef.current?.setAppearance(theme, overdrive);
  }, [theme, overdrive]);

  return (
    <div
      ref={backdropRef}
      className="digital-rain-backdrop"
      data-overdrive={overdrive ? "true" : "false"}
      aria-hidden="true"
    >
      <div
        ref={ambientProbeRef}
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: 0,
          height: "var(--rain-ambient-height)",
          visibility: "hidden",
          pointerEvents: "none",
        }}
      />
      <canvas ref={canvasRef} className="digital-rain-canvas" />
    </div>
  );
}
