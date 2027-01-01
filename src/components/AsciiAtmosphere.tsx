import { useEffect, useRef } from "react";

interface AsciiAtmosphereProps {
  theme: "light" | "dark";
}

interface RainColumn {
  x: number;
  headRow: number;
  speed: number;
  tailLength: number;
  mutateAccum: number;
  accentBlue: boolean;
  glyphs: string[];
}

const CHARSET = "0123456789ABCDEFabcdef/+*#<>-:=.{}[]";
const COL_SPACING = 22;
const ROW_HEIGHT = 20;

function seeded(index: number, salt: number): number {
  const value = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return value - Math.floor(value);
}

function pickGlyph(seed: number): string {
  const idx = Math.floor(Math.abs(seed) * CHARSET.length) % CHARSET.length;
  return CHARSET.charAt(idx);
}

export function AsciiAtmosphere({ theme }: AsciiAtmosphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let columns: RainColumn[] = [];
    let rowCount = 0;
    let rafId = 0;
    let lastTime = 0;
    let mutateCounter = 1;

    function headFill(accentBlue: boolean): string {
      if (accentBlue) {
        return theme === "dark"
          ? "rgba(147, 197, 253, 0.44)"
          : "rgba(59, 130, 246, 0.36)";
      }
      return theme === "dark"
        ? "rgba(250, 250, 250, 0.26)"
        : "rgba(32, 32, 32, 0.22)";
    }

    function trailFill(accentBlue: boolean, decay: number): string {
      const curve = decay * decay;
      if (accentBlue) {
        if (theme === "dark") {
          const alpha = 0.05 + 0.15 * curve;
          return `rgba(96, 165, 250, ${alpha.toFixed(3)})`;
        }
        const alpha = 0.05 + 0.13 * curve;
        const r = Math.round(96 - 37 * decay);
        const g = Math.round(165 - 35 * decay);
        const b = Math.round(250 - 4 * decay);
        return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
      }
      if (theme === "dark") {
        const alpha = 0.025 + 0.115 * curve;
        return `rgba(250, 250, 250, ${alpha.toFixed(3)})`;
      }
      const alpha = 0.02 + 0.10 * curve;
      return `rgba(32, 32, 32, ${alpha.toFixed(3)})`;
    }

    function initStreams(width: number, height: number) {
      const colCount = Math.max(1, Math.ceil(width / COL_SPACING));
      rowCount = Math.max(12, Math.ceil(height / ROW_HEIGHT) + 2);
      const nextColumns: RainColumn[] = [];

      for (let col = 0; col < colCount; col += 1) {
        if (seeded(col, 1) < 0.24) continue;
        const tailLength = 7 + Math.floor(seeded(col, 2) * 10);
        const speed = 2.4 + seeded(col, 3) * 4.4;
        const headRow = seeded(col, 4) * (rowCount + tailLength) - tailLength * 0.4;
        const accentBlue = seeded(col, 29) < 0.4;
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
          glyphs,
        });
      }
      columns = nextColumns;
    }

    function ensureSize(): { width: number; height: number } {
      if (!canvas) return { width: 1, height: 1 };
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.floor(width * dpr);
      const targetH = Math.floor(height * dpr);
      if (columns.length === 0 || canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        initStreams(width, height);
      }
      if (context) {
        context.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return { width, height };
    }

    function drawFrame() {
      if (!context) return;
      const { width, height } = ensureSize();
      context.clearRect(0, 0, width, height);
      context.font = '400 12px ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace';
      context.textBaseline = "top";

      const monoHead = headFill(false);
      const blueHead = headFill(true);

      for (const stream of columns) {
        const headInt = Math.floor(stream.headRow);
        for (let offset = 0; offset <= stream.tailLength; offset += 1) {
          const row = headInt - offset;
          if (row < 0 || row >= rowCount) continue;
          const glyph = stream.glyphs[row];
          if (!glyph) continue;
          const y = row * ROW_HEIGHT + 2;
          if (offset === 0) {
            context.fillStyle = stream.accentBlue ? blueHead : monoHead;
          } else {
            const decay = 1 - offset / (stream.tailLength + 1);
            context.fillStyle = trailFill(stream.accentBlue, decay);
          }
          context.fillText(glyph, stream.x, y);
        }
      }
    }

    function advance(dtSeconds: number) {
      for (const stream of columns) {
        const prevRow = Math.floor(stream.headRow);
        stream.headRow += stream.speed * dtSeconds;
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
          stream.speed = 2.4 + seeded(mutateCounter, 17) * 4.4;
          stream.tailLength = 7 + Math.floor(seeded(mutateCounter, 23) * 10);
          stream.accentBlue = seeded(mutateCounter, 31) < 0.4;
        }
      }
    }

    function tick(now: number) {
      if (!document.hidden) {
        const dt = lastTime === 0 ? 0.016 : Math.min((now - lastTime) / 1000, 0.06);
        lastTime = now;
        advance(dt);
        drawFrame();
      } else {
        lastTime = now;
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function handleResize() {
      drawFrame();
    }

    function handleVisibility() {
      if (!document.hidden) {
        lastTime = performance.now();
        drawFrame();
      }
    }

    drawFrame();

    if (!reducedMotionQuery.matches) {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener("resize", handleResize, { passive: true });
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", handleResize);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [theme]);

  return (
    <div className="digital-rain-backdrop" aria-hidden="true">
      <canvas ref={canvasRef} className="digital-rain-canvas" />
    </div>
  );
}
