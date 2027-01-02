import { Check, ChevronDown, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatDomainLabel, type UiLang } from "../lib/labels";

interface DomainPopoverProps {
  domains: readonly string[];
  activeDomain: string;
  counts: ReadonlyMap<string, number>;
  totalCount: number;
  uiLang: UiLang;
  onSelectDomain: (domain: string) => void;
}

function focusDomainOption(popover: HTMLDivElement | null) {
  if (!popover) return;
  const target =
    popover.querySelector<HTMLButtonElement>(
      '.domain-option[data-selected="true"]:not(:disabled)',
    ) ?? popover.querySelector<HTMLButtonElement>(".domain-option:not(:disabled)");
  target?.focus();
}

export function DomainPopover({
  domains,
  activeDomain,
  counts,
  totalCount,
  uiLang,
  onSelectDomain,
}: DomainPopoverProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const focusOptionOnOpenRef = useRef(false);

  useEffect(() => {
    const popover = popoverRef.current;
    if (popover) {
      popover.inert = !open;
    }
    if (!open) {
      focusOptionOnOpenRef.current = false;
      return;
    }
    if (!focusOptionOnOpenRef.current) return;
    focusOptionOnOpenRef.current = false;
    const frame = window.requestAnimationFrame(() => focusDomainOption(popover));
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      const target = event.target;
      if (target instanceof Node && containerRef.current?.contains(target)) return;
      setOpen(false);
    }

    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        setOpen(false);
        return;
      }
      if (event.key === "Escape") {
        if (
          document.querySelector(
            ".palette-layer, .shortcut-layer, .colophon-layer, .dialog-layer, [data-vaul-drawer][data-state='open']",
          ) !== null
        ) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [open]);

  function handlePick(domain: string) {
    onSelectDomain(domain);
    setOpen(false);
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus();
    });
  }

  const activeLabel =
    activeDomain === "all"
      ? uiLang === "en"
        ? "All domains"
        : "全部领域"
      : formatDomainLabel(activeDomain, uiLang);

  return (
    <div
      ref={containerRef}
      className="domain-popover-wrap"
      onBlur={(event) => {
        if (
          open &&
          event.relatedTarget instanceof Node &&
          !containerRef.current?.contains(event.relatedTarget)
        ) {
          setOpen(false);
        }
      }}
    >
      <div className="filter-pill-group" data-has-clear={activeDomain !== "all" ? "true" : "false"}>
        <button
          ref={triggerRef}
          id="domain-filter"
          type="button"
          className="domain-trigger-btn"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls="domain-popover-listbox"
          data-active={activeDomain !== "all" || open ? "true" : "false"}
          onClick={(event) => {
            const nextOpen = !open;
            if (nextOpen && event.detail === 0) {
              focusOptionOnOpenRef.current = true;
            }
            setOpen(nextOpen);
          }}
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown") return;
            event.preventDefault();
            if (open) {
              focusDomainOption(popoverRef.current);
            } else {
              focusOptionOnOpenRef.current = true;
              setOpen(true);
            }
          }}
        >
          <span className="domain-trigger-label">{activeLabel}</span>
          {activeDomain === "all" && (
            <ChevronDown
              size={14}
              strokeWidth={1.8}
              className="domain-trigger-chevron"
              data-open={open ? "true" : "false"}
              aria-hidden="true"
            />
          )}
        </button>
        {activeDomain !== "all" && (
          <button
            type="button"
            className="filter-pill-clear"
            aria-label={uiLang === "en" ? "Clear domain filter" : "清除领域筛选"}
            onClick={() => handlePick("all")}
          >
            <X size={12} strokeWidth={2.2} aria-hidden="true" />
          </button>
        )}
      </div>

      <div
        ref={popoverRef}
        id="domain-popover-listbox"
        role="listbox"
        aria-label={uiLang === "en" ? "Filter by domain" : "按领域筛选"}
        aria-hidden={!open}
        data-open={open ? "true" : "false"}
        className="domain-popover"
        onKeyDown={(event) => {
          if (
            event.key !== "ArrowDown" &&
            event.key !== "ArrowUp" &&
            event.key !== "Home" &&
            event.key !== "End"
          ) {
            return;
          }
          const options = Array.from(
            event.currentTarget.querySelectorAll<HTMLButtonElement>(
              ".domain-option:not(:disabled)",
            ),
          );
          if (options.length === 0) return;
          event.preventDefault();
          const currentIndex =
            document.activeElement instanceof HTMLButtonElement
              ? options.indexOf(document.activeElement)
              : -1;
          const nextIndex =
            event.key === "Home"
              ? 0
              : event.key === "End"
                ? options.length - 1
                : event.key === "ArrowDown"
                  ? currentIndex < 0
                    ? 0
                    : (currentIndex + 1) % options.length
                  : currentIndex < 0
                    ? options.length - 1
                    : (currentIndex - 1 + options.length) % options.length;
          options[nextIndex]?.focus();
        }}
      >
        <button
          type="button"
          role="option"
          tabIndex={-1}
          aria-selected={activeDomain === "all"}
          className="domain-option"
          data-selected={activeDomain === "all" ? "true" : "false"}
          onClick={() => handlePick("all")}
        >
          <span className="domain-option-left">
            <span className="domain-option-check" aria-hidden="true">
              {activeDomain === "all" && <Check size={13} strokeWidth={2.2} />}
            </span>
            <span className="domain-option-label">
              {uiLang === "en" ? "All domains" : "全部领域"}
            </span>
          </span>
          <span className="domain-option-count tabular-nums">{totalCount}</span>
        </button>

        {domains.map((domain) => {
          const count = counts.get(domain) ?? 0;
          const selected = activeDomain === domain;
          const empty = count === 0 && !selected;
          return (
            <button
              key={domain}
              type="button"
              role="option"
              tabIndex={-1}
              aria-selected={selected}
              disabled={empty}
              className="domain-option"
              data-selected={selected ? "true" : "false"}
              data-empty={empty ? "true" : "false"}
              onClick={() => handlePick(domain)}
            >
              <span className="domain-option-left">
                <span className="domain-option-check" aria-hidden="true">
                  {selected && <Check size={13} strokeWidth={2.2} />}
                </span>
                <span className="domain-option-label">{formatDomainLabel(domain, uiLang)}</span>
              </span>
              <span className="domain-option-count tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
