import { useEffect, useState } from "react";

export type WalkerDirection = "left" | "right";
export type WalkerStep = 0 | 1;

interface PixelWalkerSpriteProps {
  facing?: WalkerDirection;
  step?: WalkerStep;
  curious?: boolean;
  className?: string;
}

const REDUCED_QUERY = "(prefers-reduced-motion: reduce)";

export function PixelWalkerSprite({
  facing = "left",
  step = 0,
  curious = false,
  className,
}: PixelWalkerSpriteProps) {
  const [curiousDir, setCuriousDir] = useState<WalkerDirection>(facing);

  useEffect(() => {
    if (!curious) return;
    setCuriousDir(facing);
    const reducedQuery = window.matchMedia(REDUCED_QUERY);
    let intervalId: number | null = null;

    const stopInterval = () => {
      if (intervalId !== null) {
        window.clearInterval(intervalId);
        intervalId = null;
      }
    };

    const syncInterval = () => {
      if (reducedQuery.matches) {
        stopInterval();
        setCuriousDir(facing);
        return;
      }
      if (intervalId !== null) return;
      intervalId = window.setInterval(() => {
        if (document.hidden || reducedQuery.matches) return;
        setCuriousDir((prev) => (prev === "left" ? "right" : "left"));
      }, 1800);
    };

    syncInterval();
    reducedQuery.addEventListener("change", syncInterval);

    return () => {
      stopInterval();
      reducedQuery.removeEventListener("change", syncInterval);
    };
  }, [curious, facing]);

  const effectiveFacing = curious ? curiousDir : facing;
  const mergedClass = className ? `pixel-walker-svg ${className}` : "pixel-walker-svg";

  return (
    <svg
      className={mergedClass}
      viewBox="0 0 28 32"
      width="28"
      height="32"
      data-facing={effectiveFacing}
      data-step={String(step)}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g
        fill="var(--walker-fill)"
        transform={effectiveFacing === "left" ? "translate(28 0) scale(-1 1)" : undefined}
      >
        <rect x="8" y="0" width="4" height="4" />
        <rect x="20" y="0" width="4" height="4" />
        <rect x="4" y="4" width="24" height="4" />
        <rect x="4" y="8" width="8" height="4" />
        <rect x="16" y="8" width="4" height="4" />
        <rect x="24" y="8" width="4" height="4" />
        <rect x="4" y="12" width="24" height="4" />
        <rect x="8" y="16" width="16" height="4" />
        <rect x="4" y="20" width="20" height="4" />
        <rect x="8" y="24" width="16" height="4" />
        {step === 0 ? (
          <>
            <rect x="8" y="28" width="4" height="4" />
            <rect x="16" y="28" width="4" height="4" />
          </>
        ) : (
          <>
            <rect x="4" y="28" width="4" height="4" />
            <rect x="20" y="28" width="4" height="4" />
          </>
        )}
      </g>
    </svg>
  );
}
