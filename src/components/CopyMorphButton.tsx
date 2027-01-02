import { Check, Copy, Link2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface CopyMorphButtonProps {
  variant: "primary" | "secondary" | "icon";
  icon: "copy" | "link";
  idleLabel: string;
  copiedLabel: string;
  ariaLabel: string;
  onAction: () => Promise<boolean>;
  className?: string;
  disabled?: boolean;
}

export function CopyMorphButton({
  variant,
  icon,
  idleLabel,
  copiedLabel,
  ariaLabel,
  onAction,
  className,
  disabled,
}: CopyMorphButtonProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const callIdRef = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!disabled) return;
    callIdRef.current += 1;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setCopied(false);
  }, [disabled]);

  async function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    if (disabled) return;
    const callId = callIdRef.current + 1;
    callIdRef.current = callId;
    const ok = await onAction();
    if (!ok || !mountedRef.current || callId !== callIdRef.current) return;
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

  return (
    <button
      type="button"
      className={combinedClass}
      aria-label={copied ? copiedLabel : ariaLabel}
      onClick={handleClick}
      disabled={disabled}
      data-copied={copied ? "true" : "false"}
    >
      <span className="morph-icon-slot" aria-hidden="true">
        <span className="morph-icon-layer morph-icon-idle">
          {icon === "copy" ? (
            <Copy size={15} strokeWidth={1.9} />
          ) : (
            <Link2 size={15} strokeWidth={1.9} />
          )}
        </span>
        <span className="morph-icon-layer morph-icon-check">
          <Check size={15} strokeWidth={2.2} />
        </span>
      </span>
      {variant !== "icon" && (
        <span className="stacked-label">
          <span className={copied ? "stacked-label-hidden" : undefined} aria-hidden={copied}>
            {idleLabel}
          </span>
          <span className={copied ? undefined : "stacked-label-hidden"} aria-hidden={!copied}>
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
