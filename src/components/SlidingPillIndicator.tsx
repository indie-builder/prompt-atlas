import { useLayoutEffect, useRef, useState } from "react";

interface SlidingPillIndicatorProps {
  activeKey: string;
  measureKey?: string;
  className: string;
}

interface PillMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
  visible: boolean;
  animated: boolean;
}

export function SlidingPillIndicator({
  activeKey,
  measureKey = "",
  className,
}: SlidingPillIndicatorProps) {
  const indicatorRef = useRef<HTMLSpanElement | null>(null);
  const [metrics, setMetrics] = useState<PillMetrics>({
    left: 0,
    top: 0,
    width: 0,
    height: 0,
    visible: false,
    animated: false,
  });
  const lastActiveKeyRef = useRef<string | null>(null);

  useLayoutEffect(() => {
    const container = indicatorRef.current?.parentElement ?? null;
    if (!container) return;
    let cancelled = false;

    function measure(nextAnimated: boolean) {
      if (cancelled) return;
      const root = indicatorRef.current?.parentElement ?? null;
      if (!root) return;
      const activeButton = root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
      if (!activeButton) {
        setMetrics((prev) => (prev.visible ? { ...prev, visible: false } : prev));
        return;
      }
      const nextLeft = activeButton.offsetLeft;
      const nextTop = activeButton.offsetTop;
      const nextWidth = activeButton.offsetWidth;
      const nextHeight = activeButton.offsetHeight;
      setMetrics((prev) => {
        if (
          prev.visible &&
          prev.left === nextLeft &&
          prev.top === nextTop &&
          prev.width === nextWidth &&
          prev.height === nextHeight
        ) {
          return prev;
        }
        return {
          left: nextLeft,
          top: nextTop,
          width: nextWidth,
          height: nextHeight,
          visible: true,
          animated: nextAnimated,
        };
      });
    }

    const activeButton = container.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    const isKeyboardSelect = activeButton !== null && activeButton.matches(":focus-visible");
    const keyChanged = lastActiveKeyRef.current !== null && lastActiveKeyRef.current !== activeKey;
    lastActiveKeyRef.current = activeKey;
    measure(keyChanged && !isKeyboardSelect);

    const observer = new ResizeObserver(() => {
      measure(false);
    });
    observer.observe(container);
    if (activeButton) {
      observer.observe(activeButton);
    }

    if (typeof document !== "undefined" && document.fonts) {
      void document.fonts.ready.then(() => {
        measure(false);
      });
    }

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [activeKey, measureKey]);

  return (
    <span
      ref={indicatorRef}
      className={className}
      aria-hidden="true"
      data-visible={metrics.visible ? "true" : "false"}
      data-animated={metrics.animated ? "true" : "false"}
      style={{
        width: `${metrics.width}px`,
        height: `${metrics.height}px`,
        transform: `translate3d(${metrics.left}px, ${metrics.top}px, 0)`,
      }}
    />
  );
}
