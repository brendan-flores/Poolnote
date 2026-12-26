"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";
import {
  computeDropdownPosition,
  type DropdownPositionOptions,
} from "@/lib/dropdown-position";
import { cn } from "@/lib/utils";

type Align = "start" | "end";

interface AnchoredPosition {
  top?: number;
  bottom?: number;
  left: number;
  width: number;
  maxHeight: number;
}

function viewportMetrics() {
  if (typeof window === "undefined") return { width: 0, height: 0 };
  return {
    width: window.innerWidth,
    height: Math.min(window.innerHeight, window.visualViewport?.height ?? window.innerHeight),
  };
}

export function useAnchoredPosition({
  open,
  anchorRef,
  panelRef,
  onAutoClose,
  align = "start",
  sideOffset = 6,
  viewportPadding = 8,
  maxHeight = 280,
  matchAnchorWidth = false,
  minWidth = 0,
  preferredSide = "bottom",
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  panelRef: React.RefObject<HTMLElement | null>;
  onAutoClose?: () => void;
} & DropdownPositionOptions) {
  const [pos, setPos] = React.useState<AnchoredPosition | null>(null);
  const onAutoCloseRef = React.useRef(onAutoClose);
  React.useEffect(() => {
    onAutoCloseRef.current = onAutoClose;
  }, [onAutoClose]);

  const update = React.useCallback(() => {
    const anchor = anchorRef.current;
    const panel = panelRef.current;
    if (!anchor || !panel) return;
    const result = computeDropdownPosition(
      anchor.getBoundingClientRect(),
      viewportMetrics(),
      { width: panel.offsetWidth, height: panel.scrollHeight },
      { align, sideOffset, viewportPadding, maxHeight, matchAnchorWidth, minWidth, preferredSide }
    );
    if (result.isAnchorOutOfView) {
      onAutoCloseRef.current?.();
      return;
    }
    setPos({
      top: result.top,
      bottom: result.bottom,
      left: result.left,
      width: result.width,
      maxHeight: result.maxHeight,
    });
  }, [align, sideOffset, viewportPadding, maxHeight, matchAnchorWidth, minWidth, preferredSide, anchorRef, panelRef]);

  React.useLayoutEffect(() => {
    if (!open) return;
    update();
    const raf = requestAnimationFrame(update);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    const observer = new ResizeObserver(update);
    if (anchorRef.current) observer.observe(anchorRef.current);
    if (panelRef.current) observer.observe(panelRef.current);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
      observer.disconnect();
    };
  }, [open, update, anchorRef, panelRef]);

  return pos;
}

export function useDismiss({
  open,
  anchorRef,
  panelRef,
  onClose,
}: {
  open: boolean;
  anchorRef: React.RefObject<HTMLElement | null>;
  panelRef: React.RefObject<HTMLElement | null>;
  onClose: () => void;
}) {
  const onCloseRef = React.useRef(onClose);
  React.useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  React.useEffect(() => {
    if (!open || typeof document === "undefined") return;
    function onPointerDown(event: PointerEvent) {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || anchorRef.current?.contains(target)) return;
      onCloseRef.current();
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") return;
      event.preventDefault();
      event.stopPropagation();
      onCloseRef.current();
    }
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  }, [open, anchorRef, panelRef]);
}

const PANEL_SURFACE =
  "fixed z-[60] pointer-events-auto bg-surface border border-outline rounded-lg shadow-lg py-1 overflow-y-auto overscroll-contain animate-in fade-in-0 zoom-in-95 duration-100";

function scrollOptionIntoView(id: string) {
  document.getElementById(id)?.scrollIntoView({ block: "nearest" });
}

export interface DropdownSelectOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
}

export function DropdownSelect<T extends string>({
  value,
  onChange,
  options,
  id,
  ariaLabel,
  ariaLabelledBy,
  placeholder,
  disabled = false,
  size = "md",
  align = "start",
  minMenuWidth = 0,
  matchTriggerWidth = true,
  className,
  menuClassName,
}: {
  value: T;
  onChange: (value: T) => void;
  options: ReadonlyArray<DropdownSelectOption<T>>;
  id?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  placeholder?: string;
  disabled?: boolean;
  size?: "sm" | "md";
  align?: Align;
  minMenuWidth?: number;
  matchTriggerWidth?: boolean;
  className?: string;
  menuClassName?: string;
}) {
  const [open, setOpen] = React.useState(false);
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);
  const listboxId = React.useId();

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : undefined;

  const close = React.useCallback(() => setOpen(false), []);
  const pos = useAnchoredPosition({
    open,
    anchorRef: triggerRef,
    panelRef,
    onAutoClose: close,
    align,
    matchAnchorWidth: matchTriggerWidth,
    minWidth: minMenuWidth,
  });
  useDismiss({ open, anchorRef: triggerRef, panelRef, onClose: close });

  const enabledIndexes = React.useCallback(
    () => options.map((o, i) => (o.disabled ? -1 : i)).filter((i) => i >= 0),
    [options]
  );

  function openMenu(direction: "down" | "up" = "down") {
    const enabled = enabledIndexes();
    if (enabled.length === 0) return;
    const sel = options.findIndex((o) => o.value === value && !o.disabled);
    let start = sel >= 0 ? sel : enabled[0];
    if (direction === "up") {
      const prev = [...enabled].reverse().find((i) => i < start) ?? enabled[enabled.length - 1];
      start = prev;
    }
    setActiveIndex(start);
    setOpen(true);
  }

  function moveActive(delta: number) {
    const enabled = enabledIndexes();
    if (enabled.length === 0) return;
    const posInEnabled = enabled.indexOf(activeIndex);
    const next = enabled[(posInEnabled + delta + enabled.length) % enabled.length];
    setActiveIndex(next);
    scrollOptionIntoView(`${listboxId}-opt-${next}`);
  }

  function jumpActive(edge: "first" | "last") {
    const enabled = enabledIndexes();
    if (enabled.length === 0) return;
    const next = edge === "first" ? enabled[0] : enabled[enabled.length - 1];
    setActiveIndex(next);
    scrollOptionIntoView(`${listboxId}-opt-${next}`);
  }

  function typeAhead(char: string) {
    const lower = char.toLowerCase();
    const count = options.length;
    for (let step = 1; step <= count; step++) {
      const i = (activeIndex + step + count) % count;
      if (options[i].disabled) continue;
      if (options[i].label.toLowerCase().startsWith(lower)) {
        setActiveIndex(i);
        scrollOptionIntoView(`${listboxId}-opt-${i}`);
        return;
      }
    }
  }

  function activate(index: number) {
    const option = options[index];
    if (!option || option.disabled) return;
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  React.useEffect(() => {
    if (open && activeIndex >= 0) {
      scrollOptionIntoView(`${listboxId}-opt-${activeIndex}`);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function onTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    if (!open) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        openMenu("down");
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        openMenu("up");
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openMenu("down");
      }
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive(-1);
        break;
      case "Home":
        event.preventDefault();
        jumpActive("first");
        break;
      case "End":
        event.preventDefault();
        jumpActive("last");
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (activeIndex >= 0) activate(activeIndex);
        break;
      case "Tab":
        setOpen(false);
        break;
      case "Escape":
        // handled by useDismiss on window capture
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          typeAhead(event.key);
        }
    }
  }

  const panel = open
    ? createPortal(
        <div
          ref={panelRef}
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          aria-labelledby={ariaLabelledBy}
          data-dropdown-portal="true"
          data-dropdown-open="true"
          className={cn(PANEL_SURFACE, menuClassName)}
          style={
            pos
              ? {
                  top: pos.top,
                  bottom: pos.bottom,
                  left: pos.left,
                  width: pos.width,
                  maxHeight: pos.maxHeight,
                }
              : { top: 0, left: 0, visibility: "hidden" }
          }
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => {
            const isSelected = option.value === value;
            const isActive = index === activeIndex;
            return (
              <div
                key={option.value}
                id={`${listboxId}-opt-${index}`}
                role="option"
                aria-selected={isSelected}
                aria-disabled={option.disabled || undefined}
                data-active={isActive || undefined}
                onMouseEnter={() => {
                  if (!option.disabled) setActiveIndex(index);
                }}
                onClick={() => activate(index)}
                className={cn(
                  "flex items-center gap-sm px-md py-sm cursor-pointer select-none break-words",
                  option.disabled && "opacity-50 cursor-not-allowed",
                  isActive && !option.disabled && "bg-primary-container/70 text-primary",
                  !isActive && !option.disabled && "text-on-surface hover:bg-surface-subtle/70"
                )}
              >
                <span className="flex-1 min-w-0 font-body text-body-sm whitespace-normal break-words [overflow-wrap:anywhere]">{option.label}</span>
                {isSelected && <Check className="w-4 h-4 shrink-0 text-accent" aria-hidden="true" />}
              </div>
            );
          })}
        </div>,
        document.body
      )
    : null;

  return (
    <>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-activedescendant={open && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu("down"))}
        onKeyDown={onTriggerKeyDown}
        className={cn(
          "w-full flex items-center justify-between gap-sm bg-surface border border-input-border rounded-md pl-md pr-xl font-body text-on-surface text-left focus-visible:border-accent focus-visible:ring-1 focus-visible:ring-accent focus-visible:outline-none disabled:opacity-50 disabled:cursor-not-allowed",
          size === "sm" ? "h-10 text-body-sm" : "h-11 text-body-md",
          className
        )}
      >
        <span className={cn("flex-1 min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]", !selectedOption && "text-placeholder")}>
          {selectedOption ? selectedOption.label : placeholder ?? ""}
        </span>
        <ChevronDown
          className={cn(
            "w-4 h-4 shrink-0 text-on-surface-muted pointer-events-none transition-transform duration-150",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>
      {panel}
    </>
  );
}

export function DropdownMenuItem({
  icon: Icon,
  label,
  onSelect,
  variant = "default",
  disabled = false,
  className,
}: {
  icon?: React.ComponentType<{ className?: string }>;
  label: React.ReactNode;
  onSelect?: () => void;
  variant?: "default" | "destructive";
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      data-dropdown-item="true"
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        if (disabled) return;
        onSelect?.();
      }}
      className={cn(
        "w-full text-left px-md py-sm font-body text-body-sm transition-colors flex items-center gap-sm focus-visible:outline-none focus-visible:bg-surface-subtle",
        variant === "destructive" ? "text-destructive" : "text-on-surface",
        disabled ? "opacity-50 cursor-not-allowed" : "hover:bg-surface-subtle cursor-pointer",
        className
      )}
    >
      {Icon && <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />}
      <span className="min-w-0 whitespace-normal break-words [overflow-wrap:anywhere]">{label}</span>
    </button>
  );
}

export function DropdownMenuSeparator({ className }: { className?: string }) {
  return (
    <div role="separator" className={cn("my-xs border-t border-dashed border-divider", className)} />
  );
}

export function DropdownMenu({
  trigger,
  children,
  items,
  header,
  align = "end",
  minWidth = 192,
  maxWidth = 260,
  menuLabel,
  open: controlledOpen,
  onOpenChange,
  className,
  menuClassName,
}: {
  trigger: React.ReactNode | ((state: { open: boolean }) => React.ReactNode);
  children?: React.ReactNode;
  items?: ReadonlyArray<{
    key: string;
    icon?: React.ComponentType<{ className?: string }>;
    label: React.ReactNode;
    onSelect?: () => void;
    variant?: "default" | "destructive";
    disabled?: boolean;
    separatorBefore?: boolean;
  }>;
  header?: React.ReactNode;
  align?: Align;
  minWidth?: number;
  maxWidth?: number;
  menuLabel?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
  menuClassName?: string;
}) {
  const isControlled = controlledOpen !== undefined;
  const [internalOpen, setInternalOpen] = React.useState(false);
  const open = isControlled ? controlledOpen : internalOpen;

  const setOpen = React.useCallback(
    (next: boolean) => {
      if (!isControlled) setInternalOpen(next);
      onOpenChange?.(next);
    },
    [isControlled, onOpenChange]
  );

  const anchorRef = React.useRef<HTMLSpanElement>(null);
  const panelRef = React.useRef<HTMLDivElement>(null);

  const pos = useAnchoredPosition({
    open,
    anchorRef,
    panelRef,
    onAutoClose: () => setOpen(false),
    align,
    matchAnchorWidth: false,
    minWidth,
  });
  const close = React.useCallback(() => setOpen(false), [setOpen]);
  useDismiss({ open, anchorRef, panelRef, onClose: close });

  function setActiveEl(el: HTMLElement | null) {
    panelRef.current
      ?.querySelectorAll('[data-active="true"]')
      .forEach((node) => delete (node as HTMLElement).dataset.active);
    if (el) el.dataset.active = "true";
  }

  function enabledItemElements(): HTMLElement[] {
    if (!panelRef.current) return [];
    return Array.from(
      panelRef.current.querySelectorAll<HTMLElement>('[role="menuitem"]:not([disabled])')
    );
  }

  function moveActive(delta: number) {
    const items = enabledItemElements();
    if (items.length === 0) return;
    const current = items.findIndex((el) => el.dataset.active === "true");
    const base = current >= 0 ? current : delta > 0 ? -1 : 0;
    const next = items[(base + delta + items.length) % items.length];
    setActiveEl(next);
    next.scrollIntoView({ block: "nearest" });
  }

  function jumpActive(edge: "first" | "last") {
    const items = enabledItemElements();
    if (items.length === 0) return;
    const next = edge === "first" ? items[0] : items[items.length - 1];
    setActiveEl(next);
    next.scrollIntoView({ block: "nearest" });
  }

  function activateActive() {
    const active =
      panelRef.current?.querySelector<HTMLElement>('[role="menuitem"][data-active="true"]:not([disabled])') ??
      enabledItemElements()[0];
    active?.click();
  }

  React.useEffect(() => {
    if (open) return;
    panelRef.current
      ?.querySelectorAll('[data-active="true"]')
      .forEach((el) => delete (el as HTMLElement).dataset.active);
  }, [open]);

  function onWrapperKeyDown(event: React.KeyboardEvent<HTMLSpanElement>) {
    if (!open) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setOpen(true);
      }
      return;
    }
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        moveActive(1);
        break;
      case "ArrowUp":
        event.preventDefault();
        moveActive(-1);
        break;
      case "Home":
        event.preventDefault();
        jumpActive("first");
        break;
      case "End":
        event.preventDefault();
        jumpActive("last");
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        activateActive();
        break;
      case "Tab":
        setOpen(false);
        break;
      default:
        break;
    }
  }

  const triggerNode = typeof trigger === "function" ? trigger({ open }) : trigger;

  const panel = open
    ? createPortal(
        <div
          ref={panelRef}
          role="menu"
          aria-label={menuLabel}
          data-dropdown-portal="true"
          data-dropdown-open="true"
          className={cn(PANEL_SURFACE, "py-xs", menuClassName)}
          style={
            pos
              ? {
                  top: pos.top,
                  bottom: pos.bottom,
                  left: pos.left,
                  width: pos.width,
                  maxHeight: pos.maxHeight,
                  maxWidth,
                }
              : { top: 0, left: 0, visibility: "hidden", width: minWidth, maxWidth }
          }
          onMouseDown={(event) => event.preventDefault()}
          onClick={(event) => {
            if (
              (event.target as Element | null)?.closest?.('[role="menuitem"]:not([disabled])')
            ) {
              setOpen(false);
            }
          }}
        >
          {header}
          {items
            ? items.map((item) => (
                <React.Fragment key={item.key}>
                  {item.separatorBefore && <DropdownMenuSeparator />}
                  <DropdownMenuItem
                    icon={item.icon}
                    label={item.label}
                    variant={item.variant}
                    disabled={item.disabled}
                    onSelect={item.onSelect}
                  />
                </React.Fragment>
              ))
            : children}
        </div>,
        document.body
      )
    : null;

  return (
    <>
      <span
        ref={anchorRef}
        className={cn("inline-flex", className)}
        onClick={() => setOpen(!open)}
        onKeyDown={onWrapperKeyDown}
      >
        {triggerNode}
      </span>
      {panel}
    </>
  );
}
