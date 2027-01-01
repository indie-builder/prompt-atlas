import { Check, Copy, Link2 } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState } from "react";

interface CopyMorphButtonProps {
  variant: "primary" | "secondary" | "icon";
  icon: "copy" | "link";
  idleLabel: string;
  copiedLabel: string;
  ariaLabel: string;
  onAction: () => Promise<boolean>;
  className?: string;
}

const MORPH_EASE: [number, number, number, number] = [0.23, 1, 0.32, 1];

export function CopyMorphButton({
  variant,
  icon,
  idleLabel,
  copiedLabel,
  ariaLabel,
  onAction,
  className,
}: CopyMorphButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const prefersReducedMotion = useReducedMotion();

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  async function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    const ok = await onAction();
    if (!ok) return;
    setCopied(true);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, 1800);
  }

  const baseClass =
    variant === "primary"
      ? "btn-primary"
      : variant === "secondary"
        ? "btn-secondary"
        : "card-quick-copy";

  const combinedClass = className ? `${baseClass} ${className}` : baseClass;

  const iconInitial = prefersReducedMotion
    ? { opacity: 0 }
    : { opacity: 0, scale: 0.65, filter: "blur(2px)" };
  const iconAnimate = prefersReducedMotion
    ? { opacity: 1 }
    : { opacity: 1, scale: 1, filter: "blur(0px)" };
  const iconExit = prefersReducedMotion
    ? { opacity: 0 }
    : { opacity: 0, scale: 0.65, filter: "blur(2px)" };

  return (
    <button
      type="button"
      className={combinedClass}
      aria-label={copied ? copiedLabel : ariaLabel}
      onClick={handleClick}
      data-copied={copied ? "true" : "false"}
    >
      <span className="morph-icon-slot" aria-hidden="true">
        <AnimatePresence mode="popLayout" initial={false}>
          {copied ? (
            <motion.span
              key="check"
              className="morph-icon-slot morph-icon-check"
              initial={iconInitial}
              animate={iconAnimate}
              exit={iconExit}
              transition={{ duration: 0.16, ease: MORPH_EASE }}
            >
              <Check size={15} strokeWidth={2.2} />
            </motion.span>
          ) : (
            <motion.span
              key="idle"
              className="morph-icon-slot"
              initial={iconInitial}
              animate={iconAnimate}
              exit={iconExit}
              transition={{ duration: 0.16, ease: MORPH_EASE }}
            >
              {icon === "copy" ? (
                <Copy size={15} strokeWidth={1.9} />
              ) : (
                <Link2 size={15} strokeWidth={1.9} />
              )}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
      {variant !== "icon" && (
        <span className="stacked-label">
          <span
            className={copied ? "stacked-label-hidden" : undefined}
            aria-hidden={copied}
          >
            {idleLabel}
          </span>
          <span
            className={copied ? undefined : "stacked-label-hidden"}
            aria-hidden={!copied}
          >
            {copiedLabel}
          </span>
        </span>
      )}
      <span className="sr-only" aria-live="polite">
        {copied ? copiedLabel : ""}
      </span>
    </button>
  );
}
