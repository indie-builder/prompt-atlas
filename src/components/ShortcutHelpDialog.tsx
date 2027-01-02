import { X } from "lucide-react";
import { useEffect, useRef } from "react";
import type { UiLang } from "../lib/labels";

interface ShortcutHelpDialogProps {
  open: boolean;
  uiLang: UiLang;
  singleKeyEnabled: boolean;
  onToggleSingleKey: (next: boolean) => void;
  onClose: () => void;
}

interface ShortcutRow {
  keys: string[];
  labelZh: string;
  labelEn: string;
  singleKey: boolean;
}

const SHORTCUT_ROWS: readonly ShortcutRow[] = [
  {
    keys: ["⌘K", "/"],
    labelZh: "打开搜索与指令",
    labelEn: "Open search & slash commands",
    singleKey: false,
  },
  {
    keys: ["J", "K"],
    labelZh: "切换下一张 / 上一张卡片",
    labelEn: "Focus next / previous card",
    singleKey: true,
  },
  {
    keys: ["Enter"],
    labelZh: "打开当前聚焦的提示词",
    labelEn: "Open focused prompt",
    singleKey: false,
  },
  {
    keys: ["C"],
    labelZh: "复制当前聚焦卡片的提示词",
    labelEn: "Copy focused card prompt",
    singleKey: true,
  },
  {
    keys: ["←", "→"],
    labelZh: "在详情弹窗中切换上一条 / 下一条",
    labelEn: "Previous / next prompt in reader",
    singleKey: false,
  },
  {
    keys: ["Esc"],
    labelZh: "关闭弹窗",
    labelEn: "Close overlay",
    singleKey: false,
  },
  {
    keys: ["?"],
    labelZh: "快捷键说明",
    labelEn: "Toggle shortcuts",
    singleKey: true,
  },
];

export function ShortcutHelpDialog({
  open,
  uiLang,
  singleKeyEnabled,
  onToggleSingleKey,
  onClose,
}: ShortcutHelpDialogProps) {
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    window.requestAnimationFrame(() => {
      closeRef.current?.focus();
    });
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape" || (event.key === "?" && !event.repeat)) {
        event.preventDefault();
        onClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="shortcut-layer">
      <button
        type="button"
        tabIndex={-1}
        className="shortcut-backdrop"
        aria-label={uiLang === "en" ? "Close keyboard shortcuts" : "关闭快捷键说明"}
        onClick={onClose}
      />
      <div className="shortcut-positioner">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="shortcut-help-title"
          className="shortcut-surface"
        >
          <div className="shortcut-header">
            <h2 id="shortcut-help-title" className="shortcut-title">
              {uiLang === "en" ? "Keyboard shortcuts" : "键盘快捷键"}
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
            className="shortcut-list"
            onWheel={(event) => {
              event.nativeEvent.stopPropagation();
            }}
            onTouchMove={(event) => {
              event.nativeEvent.stopPropagation();
            }}
          >
            {SHORTCUT_ROWS.map((row) => {
              const dimmed = row.singleKey && !singleKeyEnabled;
              return (
                <div
                  key={row.keys.join("-")}
                  className={dimmed ? "shortcut-row shortcut-row-dimmed" : "shortcut-row"}
                >
                  <span className="shortcut-label">
                    {uiLang === "en" ? row.labelEn : row.labelZh}
                  </span>
                  <span className="shortcut-keys">
                    {row.keys.map((keyLabel) => (
                      <kbd key={keyLabel} className="shortcut-kbd">
                        {keyLabel}
                      </kbd>
                    ))}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="shortcut-footer">
            <div className="shortcut-toggle-copy">
              <span id="shortcut-single-key-title" className="shortcut-toggle-title">
                {uiLang === "en" ? "Single-key shortcuts" : "启用单键快捷键"}
              </span>
              <span className="shortcut-toggle-desc">
                {uiLang === "en"
                  ? "Use /, J, K, C, and ? without modifiers"
                  : "直接按 /、J、K、C、? 触发操作"}
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={singleKeyEnabled}
              aria-labelledby="shortcut-single-key-title"
              className="shortcut-switch"
              data-checked={singleKeyEnabled ? "true" : "false"}
              onClick={() => onToggleSingleKey(!singleKeyEnabled)}
            >
              <span className="shortcut-switch-thumb" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
