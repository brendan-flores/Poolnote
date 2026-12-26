"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Plus, Search, type LucideIcon } from "lucide-react";
import {
  filterAccountGroups,
  hasExactAccountMatch,
  type AccountCatalogEntry,
} from "@/lib/account-catalog";
import { cn } from "@/lib/utils";
import { useAnchoredPosition, useDismiss } from "@/components/ui/Dropdown";

interface AccountOption {
  key: string;
  label: string;
  value: string;
  item?: AccountCatalogEntry;
  custom?: boolean;
  /** Set when the option maps to a saved outing_fund_accounts row. */
  accountId?: string;
}

/** A saved per-outing bank/e-wallet account shown above the catalog. */
export interface SavedAccountOption {
  accountId: string;
  /** Display label, e.g. "BPI · Gab". */
  label: string;
  /** Value written to the destination field, e.g. "BPI". */
  value: string;
}

export function AccountCombobox({
  id,
  value,
  onChange,
  icon: Icon,
  placeholder = "Select account…",
  ariaLabel,
  ariaLabelledBy,
  disabled = false,
  savedAccounts,
  selectedAccountId,
  onAccountSelect,
}: {
  id?: string;
  value: string;
  onChange: (value: string) => void;
  icon?: LucideIcon;
  placeholder?: string;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  disabled?: boolean;
  /** Per-outing saved accounts pinned above the static catalog. */
  savedAccounts?: SavedAccountOption[];
  /** Currently selected saved account id (for checkmark state). */
  selectedAccountId?: string | null;
  /** Called with the account id (or null for catalog/custom picks). */
  onAccountSelect?: (accountId: string | null) => void;
}) {
  const [open, setOpen] = React.useState(false);
  const [query, setQuery] = React.useState("");
  const [activeIndex, setActiveIndex] = React.useState(-1);
  const triggerRef = React.useRef<HTMLButtonElement | null>(null);
  const panelRef = React.useRef<HTMLDivElement | null>(null);
  const searchRef = React.useRef<HTMLInputElement | null>(null);
  const listboxId = React.useId();

  const closeMenu = React.useCallback(() => {
    setOpen(false);
    setQuery("");
    setActiveIndex(-1);
  }, []);

  const pos = useAnchoredPosition({
    open,
    anchorRef: triggerRef,
    panelRef,
    onAutoClose: closeMenu,
    matchAnchorWidth: true,
    maxHeight: 360,
  });
  useDismiss({ open, anchorRef: triggerRef, panelRef, onClose: closeMenu });

  const groups = React.useMemo(() => {
    const catalogGroups = filterAccountGroups(query).map((group) => ({
      category: group.category,
      options: group.items.map((item): AccountOption => ({
        key: `${group.category}:${item.name}`,
        label: item.name,
        value: item.display,
        item,
      })),
    }));
    const saved = (savedAccounts ?? []).map((account): AccountOption => ({
      key: `saved:${account.accountId}`,
      label: account.label,
      value: account.value,
      accountId: account.accountId,
    }));
    return saved.length > 0
      ? [{ category: "THIS OUTING", options: saved }, ...catalogGroups]
      : catalogGroups;
  }, [query, savedAccounts]);

  const trimmedQuery = query.trim();
  const showCustom = trimmedQuery.length > 0 && !hasExactAccountMatch(trimmedQuery);
  const customOption = React.useMemo<AccountOption | null>(
    () => (showCustom ? { key: "__custom__", label: `Use "${trimmedQuery}"`, value: trimmedQuery, custom: true } : null),
    [showCustom, trimmedQuery]
  );

  const allOptions = React.useMemo(
    () => [...groups.flatMap((group) => group.options), ...(customOption ? [customOption] : [])],
    [groups, customOption]
  );

  const isOptionSelected = React.useCallback(
    (option: AccountOption) => {
      if (option.accountId && selectedAccountId !== undefined) {
        return option.accountId === selectedAccountId;
      }
      return (
        !option.accountId &&
        (selectedAccountId === undefined || selectedAccountId === null) &&
        (option.value === value.trim() || option.item?.name === value.trim())
      );
    },
    [value, selectedAccountId]
  );

  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const safeActiveIndex =
    activeIndex >= 0 && activeIndex < allOptions.length
      ? activeIndex
      : allOptions.length > 0
        ? 0
        : -1;

  React.useEffect(() => {
    if (!open || safeActiveIndex < 0) return;
    document.getElementById(`${listboxId}-opt-${safeActiveIndex}`)?.scrollIntoView({ block: "nearest" });
  }, [open, safeActiveIndex, listboxId]);

  const openMenu = React.useCallback(() => {
    if (disabled) return;
    const index = allOptions.findIndex(isOptionSelected);
    setOpen(true);
    setQuery("");
    setActiveIndex(index >= 0 ? index : allOptions.length > 0 ? 0 : -1);
  }, [allOptions, disabled, isOptionSelected]);

  const selectOption = React.useCallback(
    (option: AccountOption) => {
      onChange(option.value);
      onAccountSelect?.(option.accountId ?? null);
      closeMenu();
    },
    [closeMenu, onChange, onAccountSelect]
  );

  const moveActive = React.useCallback(
    (delta: number) => {
      if (allOptions.length === 0) return;
      setActiveIndex((current) => {
        const base = current < 0 ? (delta > 0 ? -1 : allOptions.length) : current;
        return (base + delta + allOptions.length) % allOptions.length;
      });
    },
    [allOptions.length]
  );

  const selectActive = React.useCallback(() => {
    if (safeActiveIndex < 0) return;
    const option = allOptions[safeActiveIndex];
    if (option) selectOption(option);
  }, [allOptions, safeActiveIndex, selectOption]);

  const handleQueryChange = React.useCallback((next: string) => {
    setQuery(next);
    setActiveIndex(0);
  }, []);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (disabled) return;
      if (!open) {
        if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          openMenu();
        }
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        moveActive(1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        moveActive(-1);
      } else if (event.key === "Home") {
        event.preventDefault();
        setActiveIndex(0);
      } else if (event.key === "End") {
        event.preventDefault();
        setActiveIndex(allOptions.length - 1);
      } else if (event.key === "Enter") {
        event.preventDefault();
        selectActive();
      } else if (event.key === "Tab") {
        closeMenu();
      }
    },
    [allOptions.length, closeMenu, disabled, moveActive, open, openMenu, selectActive]
  );

  const renderOption = (option: AccountOption) => {
    const index = allOptions.indexOf(option);
    if (index < 0) return null;
    const selected = isOptionSelected(option);
    const active = index === safeActiveIndex;
    return (
      <button
        key={option.key}
        id={`${listboxId}-opt-${index}`}
        type="button"
        role="option"
        aria-selected={selected}
        data-active={active || undefined}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => selectOption(option)}
        className={cn(
          "flex w-full items-center justify-between gap-2 border-b border-table-divider/60 px-3 py-2 text-left font-body text-body-sm",
          active ? "bg-primary-container/70 text-primary" : "text-on-surface hover:bg-surface-subtle/70"
        )}
      >
        {option.custom ? (
          <span className="flex min-w-0 flex-1 items-center gap-1.5">
            <Plus className="h-4 w-4 shrink-0 text-on-surface-muted" />
            <span className="whitespace-normal break-words">{option.label}</span>
          </span>
        ) : (
          <span className="min-w-0 flex-1 whitespace-normal break-words">{option.label}</span>
        )}
        {selected ? <Check className="h-4 w-4 shrink-0 text-accent" /> : null}
      </button>
    );
  };

  const panel = open
    ? createPortal(
        <div
          ref={panelRef}
          data-dropdown-portal
          data-dropdown-open
          className="fixed z-[60] pointer-events-auto overflow-hidden rounded-xl border border-outline bg-surface shadow-lg animate-in fade-in-0 zoom-in-95 duration-100"
          style={
            pos
              ? { top: pos.top, bottom: pos.bottom, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }
              : { top: 0, left: 0, visibility: "hidden" }
          }
        >
          <div className="border-b border-table-divider p-sm">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-muted" />
              <input
                ref={searchRef}
                type="text"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Search bank, e-wallet, or type custom…"
                aria-label="Search accounts"
                className="h-9 w-full rounded-md border border-input-border bg-surface pl-8 pr-3 font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>
          </div>
          <div id={listboxId} role="listbox" aria-label="Account suggestions" className="max-h-60 overflow-y-auto">
            {groups.map((group) => (
              <div key={group.category}>
                <div className="sticky top-0 z-10 border-b border-table-divider bg-table-header px-3 py-1.5 font-label text-[10px] font-semibold uppercase tracking-wider text-on-surface-muted">
                  {group.category}
                </div>
                {group.options.map((option) => renderOption(option))}
              </div>
            ))}
            {customOption ? renderOption(customOption) : null}
            {groups.length === 0 && !customOption ? (
              <div className="px-3 py-4 text-center font-body text-body-sm text-on-surface-muted">No matches</div>
            ) : null}
          </div>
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
        aria-controls={listboxId}
        aria-activedescendant={open && safeActiveIndex >= 0 ? `${listboxId}-opt-${safeActiveIndex}` : undefined}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        disabled={disabled}
        onClick={() => (open ? closeMenu() : openMenu())}
        onKeyDown={handleKeyDown}
        className={cn(
          "flex h-11 w-full items-center gap-sm rounded-md border border-input-border bg-surface px-md text-left font-body text-body-md text-on-surface transition-colors",
          "hover:border-outline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/30 focus-visible:ring-offset-1",
          "disabled:cursor-not-allowed disabled:opacity-50"
        )}
      >
        {Icon ? <Icon className="h-4 w-4 shrink-0 text-on-surface-muted" /> : null}
        <span className={cn("min-w-0 flex-1 whitespace-normal break-words [overflow-wrap:anywhere]", !value.trim() && "text-placeholder")}>
          {value.trim() || placeholder}
        </span>
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-on-surface-muted transition-transform", open && "rotate-180")} />
      </button>
      {panel}
    </>
  );
}
