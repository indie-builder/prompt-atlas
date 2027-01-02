import { Check, Lock, Volume2, VolumeX, X } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { dataset, orderedAuthors, orderedTriggers } from "../lib/dataset";
import { SECRETS_CATALOG, type SecretEggId } from "../lib/easterEggs";
import { formatTriggerLabel, type UiLang } from "../lib/labels";

const COLOPHON_EXIT_MS = 150;
const COLOPHON_EXIT_REDUCED_MS = 120;
const REDUCED_MOTION_MEDIA = "(prefers-reduced-motion: reduce)";

interface ColophonDialogProps {
  open: boolean;
  uiLang: UiLang;
  discoveredEggs: ReadonlySet<SecretEggId>;
  soundEnabled: boolean;
  onToggleSound: (next: boolean) => void;
  onSelectTrigger: (trigger: string) => void;
  onClose: () => void;
  onExitComplete?: () => void;
}

export function ColophonDialog({
  open,
  uiLang,
  discoveredEggs,
  soundEnabled,
  onToggleSound,
  onSelectTrigger,
  onClose,
  onExitComplete,
}: ColophonDialogProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const layerRef = useRef<HTMLDivElement | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const onExitCompleteRef = useRef(onExitComplete);
  const [visible, setVisible] = useState(open);

  if (open && !visible) {
    setVisible(true);
  }

  const isClosing = !open && visible;

  useLayoutEffect(() => {
    onExitCompleteRef.current = onExitComplete;
    if (layerRef.current) {
      layerRef.current.inert = isClosing;
    }
  }, [onExitComplete, isClosing, visible]);

  useEffect(() => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
    if (open) {
      return;
    }
    if (!visible) {
      onExitCompleteRef.current?.();
      return;
    }
    const exitMs = window.matchMedia(REDUCED_MOTION_MEDIA).matches
      ? COLOPHON_EXIT_REDUCED_MS
      : COLOPHON_EXIT_MS;
    exitTimerRef.current = window.setTimeout(() => {
      setVisible(false);
      exitTimerRef.current = null;
    }, exitMs);
    return () => {
      if (exitTimerRef.current !== null) {
        window.clearTimeout(exitTimerRef.current);
        exitTimerRef.current = null;
      }
    };
  }, [open, visible]);

  useEffect(() => {
    if (!open) return;
    const frameId = window.requestAnimationFrame(() => {
      closeRef.current?.focus();
    });
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.cancelAnimationFrame(frameId);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  const momentStats = useMemo(() => {
    const counts = new Map<string, number>();
    orderedTriggers.forEach((trigger) => {
      counts.set(trigger, 0);
    });
    dataset.items.forEach((item) => {
      item.triggers.forEach((trigger) => {
        counts.set(trigger, (counts.get(trigger) ?? 0) + 1);
      });
    });
    const list = orderedTriggers
      .map((trigger) => ({
        trigger,
        count: counts.get(trigger) ?? 0,
      }))
      .sort((a, b) => b.count - a.count);
    const maxCount = list.reduce((best, entry) => Math.max(best, entry.count), 1);
    return { list, maxCount };
  }, []);

  if (!visible) return null;

  const dialogState = isClosing ? "closing" : "open";

  return (
    <div ref={layerRef} className="colophon-layer">
      <button
        type="button"
        tabIndex={-1}
        className="shortcut-backdrop"
        data-state={dialogState}
        aria-label={uiLang === "en" ? "Close about" : "关闭关于"}
        onClick={onClose}
      />
      <div className="colophon-positioner">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="colophon-dialog-title"
          data-state={dialogState}
          className="colophon-surface"
        >
          <div className="shortcut-header">
            <h2 id="colophon-dialog-title" className="shortcut-title">
              {uiLang === "en" ? "About" : "关于"}
            </h2>
            <button
              ref={closeRef}
              type="button"
              className="icon-button"
              aria-label={uiLang === "en" ? "Close" : "关闭"}
              onClick={onClose}
            >
              <X size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </div>

          <div
            className="colophon-body"
            onWheel={(event) => {
              event.nativeEvent.stopPropagation();
            }}
            onTouchMove={(event) => {
              event.nativeEvent.stopPropagation();
            }}
          >
            <section className="colophon-section">
              <p className="colophon-note">
                {uiLang === "en"
                  ? `${dataset.counts.total} bilingual engineering prompts and guides from ${orderedAuthors.length} creators, collected from X with inline variables and one-click copy.`
                  : `收录来自 ${orderedAuthors.length} 位创作者的 ${dataset.counts.total} 条软件开发提示词与指南，整理自 X 真实书签，支持双语对照、变量填参与一键复制。`}
              </p>
            </section>

            <section className="colophon-section">
              <div className="colophon-section-head">
                <h3 className="colophon-section-title">
                  {uiLang === "en" ? "By engineering moment" : "研发场景分布"}
                </h3>
              </div>

              <div className="colophon-bars">
                {momentStats.list.map(({ trigger, count }) => {
                  const pct = Math.max(4, Math.round((count / momentStats.maxCount) * 100));
                  return (
                    <button
                      key={trigger}
                      type="button"
                      className="colophon-bar-row"
                      onClick={() => onSelectTrigger(trigger)}
                    >
                      <span className="colophon-bar-label">
                        {formatTriggerLabel(trigger, uiLang)}
                      </span>
                      <span className="colophon-bar-track" aria-hidden="true">
                        <span className="colophon-bar-fill" style={{ width: `${pct}%` }} />
                      </span>
                      <span className="colophon-bar-count tabular-nums">{count}</span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="colophon-section">
              <div className="colophon-section-head">
                <h3 className="colophon-section-title tabular-nums">
                  {uiLang === "en"
                    ? `Extras · ${discoveredEggs.size} / ${SECRETS_CATALOG.length}`
                    : `彩蛋 · ${discoveredEggs.size} / ${SECRETS_CATALOG.length}`}
                </h3>
              </div>

              <div className="colophon-secrets-grid">
                {SECRETS_CATALOG.map((secret) => {
                  const unlocked = discoveredEggs.has(secret.id);
                  return (
                    <div
                      key={secret.id}
                      className="colophon-secret-tile"
                      data-unlocked={unlocked ? "true" : "false"}
                    >
                      <span className="colophon-secret-icon" aria-hidden="true">
                        {unlocked ? (
                          <Check size={13} strokeWidth={2.4} />
                        ) : (
                          <Lock size={12} strokeWidth={2} />
                        )}
                      </span>
                      <div className="colophon-secret-copy">
                        <span className="colophon-secret-title">
                          {unlocked
                            ? uiLang === "en"
                              ? secret.titleEn
                              : secret.titleZh
                            : uiLang === "en"
                              ? "Locked"
                              : "未解锁"}
                        </span>
                        <span className="colophon-secret-hint">
                          {uiLang === "en" ? secret.hintEn : secret.hintZh}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          <div className="shortcut-footer">
            <div className="shortcut-toggle-copy">
              <span className="shortcut-toggle-title colophon-sound-heading">
                {soundEnabled ? (
                  <Volume2 size={14} strokeWidth={1.9} aria-hidden="true" />
                ) : (
                  <VolumeX size={14} strokeWidth={1.9} aria-hidden="true" />
                )}
                <span id="colophon-sound-title">
                  {uiLang === "en" ? "Sound effects" : "点击音效"}
                </span>
              </span>
              <span className="shortcut-toggle-desc">
                {uiLang === "en" ? "Subtle click feedback on actions" : "操作时播放轻微点击反馈"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={soundEnabled}
              aria-labelledby="colophon-sound-title"
              className="shortcut-switch"
              data-checked={soundEnabled ? "true" : "false"}
              onClick={() => onToggleSound(!soundEnabled)}
            >
              <span className="shortcut-switch-thumb" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
