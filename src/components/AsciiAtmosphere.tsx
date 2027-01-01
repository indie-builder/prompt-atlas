import { useEffect, useRef } from "react";

interface AsciiAtmosphereProps {
  theme: "light" | "dark";
}

const CHARSET = "01/+*#<>-:=.{}[]";
const CELL_W = 20;
const CELL_H = 22;
const FRAME_INTERVAL_MS = 100;

function seededNoise(col: number, row: number, seed: number): number {
  const value = Math.sin(col * 12.9898 + row * 78.233 + seed * 37.719) * 43758.5453;
  return value - Math.floor(value);
}

export function AsciiAtmosphere({ theme }: AsciiAtmosphereProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const context = canvas.getContext("2d");
    if (!context) return;

    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    let cols = 0;
    let rows = 0;
    let gridChars: string[] = [];
    let gridWeights: number[] = [];
    let rafId = 0;
    let lastDrawTime = 0;
    let stepCount = 0;

    function resolveColors(): { soft: string; strong: string } {
      const styles = window.getComputedStyle(document.documentElement);
      const soft = styles.getPropertyValue("--text-secondary").trim() || "#5C5C5C";
      const strong = styles.getPropertyValue("--text-strong").trim() || "#202020";
      return { soft, strong };
    }

    function initGrid(width: number, height: number) {
      cols = Math.ceil(width / CELL_W) + 1;
      rows = Math.ceil(height / CELL_H) + 1;
      const total = cols * rows;
      gridChars = new Array<string>(total);
      gridWeights = new Array<number>(total);

      for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
          const idx = row * cols + col;
          const wave =
            (Math.sin(col * 0.22 + row * 0.14) + Math.cos(col * 0.11 - row * 0.26)) * 0.25 + 0.5;
          const rand = seededNoise(col, row, 1);
          const keep = rand < 0.34 + wave * 0.24;
          if (!keep) {
            gridChars[idx] = "";
            gridWeights[idx] = 0;
          } else {
            const charIdx = Math.floor(seededNoise(col, row, 3) * CHARSET.length);
            gridChars[idx] = CHARSET.charAt(charIdx);
            gridWeights[idx] = seededNoise(col, row, 7) > 0.78 ? 1 : 0.6 + wave * 0.3;
          }
        }
      }
    }

    function drawFrame() {
      if (!canvas || !context) return;
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      if (
        gridChars.length === 0 ||
        canvas.width !== Math.floor(width * dpr) ||
        canvas.height !== Math.floor(height * dpr)
      ) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
        initGrid(width, height);
      }

      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.clearRect(0, 0, width, height);
      context.font = '400 12px ui-monospace, "SF Mono", SFMono-Regular, Menlo, monospace';
      context.textBaseline = "top";

      const { soft, strong } = resolveColors();

      for (let row = 0; row < rows; row += 1) {
        const y = row * CELL_H + 4;
        for (let col = 0; col < cols; col += 1) {
          const idx = row * cols + col;
          const ch = gridChars[idx];
          if (!ch) continue;
          const weight = gridWeights[idx] ?? 0.5;
          context.fillStyle = weight > 0.85 ? strong : soft;
          context.globalAlpha = weight;
          context.fillText(ch, col * CELL_W + 4, y);
        }
      }
      context.globalAlpha = 1;
    }

    function mutateSubset() {
      const total = cols * rows;
      if (total <= 0) return;
      stepCount += 1;
      const mutations = Math.max(6, Math.floor(total * 0.018));
      for (let i = 0; i < mutations; i += 1) {
        const idx = Math.floor(seededNoise(i, stepCount, 11) * total);
        const existing = gridChars[idx];
        if (!existing) continue;
        const nextCharIdx = Math.floor(seededNoise(idx, stepCount, 19) * CHARSET.length);
        gridChars[idx] = CHARSET.charAt(nextCharIdx);
      }
    }

    function tick(now: number) {
      if (!document.hidden && now - lastDrawTime >= FRAME_INTERVAL_MS) {
        lastDrawTime = now;
        mutateSubset();
        drawFrame();
      }
      rafId = window.requestAnimationFrame(tick);
    }

    function handleResize() {
      drawFrame();
    }

    function handleVisibility() {
      if (!document.hidden) {
        lastDrawTime = performance.now();
        drawFrame();
      }
    }

    drawFrame();

    if (!reducedMotionQuery.matches) {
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
    <div className="ascii-atmosphere" aria-hidden="true">
      <canvas ref={canvasRef} className="ascii-atmosphere-canvas" />
    </div>
  );
}
