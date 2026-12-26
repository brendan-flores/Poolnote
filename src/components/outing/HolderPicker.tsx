"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown, Search, User, UserX } from "lucide-react";
import { isRegisteredMember } from "@/lib/validation";
import type { OutingMember } from "@/types/database";
import { MemberAvatar } from "./MemberAvatar";
import { useAnchoredPosition, useDismiss } from "@/components/ui/Dropdown";
import { cn } from "@/lib/utils";

export interface HolderValue {
  holder_member_id: string | null;
  holder_name: string | null;
}

export const EMPTY_HOLDER: HolderValue = { holder_member_id: null, holder_name: null };

function memberMatches(member: OutingMember, q: string): boolean {
  if (!q) return true;
  return (
    member.name.toLowerCase().includes(q) ||
    (member.username ?? "").toLowerCase().includes(q)
  );
}

/**
 * Money-holder picker: choose an outing member (avatar + @username / "G"
 * badge for guests) or type a free-text holder name. "Unspecified" clears
 * the selection. Used by ContributionModal and FundLocationsCard.
 */
export function HolderPicker({
  id,
  members,
  value,
  onChange,
  disabled = false,
  ariaLabel,
  ariaLabelledBy,
  placeholder = "Select holder (optional)",
}: {
  id?: string;
  members: OutingMember[];
  value: HolderValue;
  onChange: (value: HolderValue) => void;
  disabled?: boolean;
  ariaLabel?: string;
  ariaLabelledBy?: string;
  placeholder?: string;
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
    maxHeight: 320,
  });
  useDismiss({ open, anchorRef: triggerRef, panelRef, onClose: closeMenu });

  const selectedMember = value.holder_member_id
    ? members.find((m) => m.id === value.holder_member_id) ?? null
    : null;
  const customName = value.holder_member_id ? null : value.holder_name?.trim() || null;

  const q = query.trim().toLowerCase();
  const filteredMembers = React.useMemo(
    () => members.filter((m) => memberMatches(m, q)),
    [members, q]
  );
  const trimmedQuery = query.trim();
  const exactMemberMatch = filteredMembers.some(
    (m) => m.name.toLowerCase() === trimmedQuery.toLowerCase()
  );
  const showCustom = trimmedQuery.length > 0 && !exactMemberMatch;

  // Flat option list for keyboard navigation: [unspecified, ...members, custom?]
  const options = React.useMemo(() => {
    const list: (
      | { kind: "unspecified" }
      | { kind: "member"; member: OutingMember }
      | { kind: "custom"; name: string }
    )[] = [{ kind: "unspecified" }, ...filteredMembers.map((member) => ({ kind: "member" as const, member }))];
    if (showCustom) list.push({ kind: "custom", name: trimmedQuery });
    return list;
  }, [filteredMembers, showCustom, trimmedQuery]);

  React.useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open]);

  const isSelected = React.useCallback(
    (opt: (typeof options)[number]) => {
      if (opt.kind === "unspecified") {
        return !value.holder_member_id && !customName;
      }
      if (opt.kind === "member") return value.holder_member_id === opt.member.id;
      return !value.holder_member_id && customName === opt.name;
    },
    [value.holder_member_id, customName]
  );

  const selectOption = React.useCallback(
    (opt: (typeof options)[number]) => {
      if (opt.kind === "unspecified") onChange(EMPTY_HOLDER);
      else if (opt.kind === "member") {
        onChange({ holder_member_id: opt.member.id, holder_name: null });
      } else {
        onChange({ holder_member_id: null, holder_name: opt.name });
      }
      closeMenu();
    },
    [closeMenu, onChange]
  );

  const safeActiveIndex =
    activeIndex >= 0 && activeIndex < options.length ? activeIndex : options.length > 0 ? 0 : -1;

  const openMenu = React.useCallback(() => {
    if (disabled) return;
    setOpen(true);
    setQuery("");
    setActiveIndex(options.findIndex(isSelected));
  }, [disabled, isSelected, options]);

  const handleKeyDown = React.useCallback(
    (event: React.KeyboardEvent<HTMLElement>) => {
      if (disabled) return;
      if (!open) {
        if (["ArrowDown", "ArrowUp", "Enter", " "].includes(event.key)) {
          event.preventDefault();
          openMenu();
        }
        return;
      }
      if (event.key === "ArrowDown") {
        event.preventDefault();
        setActiveIndex((c) => (c < 0 ? 0 : (c + 1) % options.length));
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        setActiveIndex((c) => (c < 0 ? options.length - 1 : (c - 1 + options.length) % options.length));
      } else if (event.key === "Enter") {
        event.preventDefault();
        const opt = options[safeActiveIndex];
        if (opt) selectOption(opt);
      } else if (event.key === "Tab") {
        closeMenu();
      }
    },
    [closeMenu, disabled, open, openMenu, options, safeActiveIndex, selectOption]
  );

  const memberIndex = React.useCallback(
    (member: OutingMember) => members.findIndex((m) => m.id === member.id),
    [members]
  );

  const renderOption = (opt: (typeof options)[number], index: number) => {
    const active = index === safeActiveIndex;
    const selected = isSelected(opt);
    const base = cn(
      "flex w-full items-center gap-sm border-b border-table-divider/60 px-3 py-2 text-left font-body text-body-sm",
      active ? "bg-primary-container/70 text-primary" : "text-on-surface hover:bg-surface-subtle/70"
    );
    const optId = `${listboxId}-opt-${index}`;

    if (opt.kind === "unspecified") {
      return (
        <button
          key="__unspecified__"
          id={optId}
          type="button"
          role="option"
          aria-selected={selected}
          data-active={active || undefined}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => selectOption(opt)}
          className={base}
        >
          <UserX className="h-4 w-4 shrink-0 text-on-surface-muted" aria-hidden="true" />
          <span className="min-w-0 flex-1 whitespace-normal break-words">Unspecified</span>
          {selected ? <Check className="h-4 w-4 shrink-0 text-accent" /> : null}
        </button>
      );
    }

    if (opt.kind === "custom") {
      return (
        <button
          key="__custom__"
          id={optId}
          type="button"
          role="option"
          aria-selected={selected}
          data-active={active || undefined}
          onMouseEnter={() => setActiveIndex(index)}
          onClick={() => selectOption(opt)}
          className={base}
        >
          <User className="h-4 w-4 shrink-0 text-on-surface-muted" aria-hidden="true" />
          <span className="min-w-0 flex-1 whitespace-normal break-words">
            Use <span className="font-semibold">&ldquo;{opt.name}&rdquo;</span> as holder name
          </span>
          {selected ? <Check className="h-4 w-4 shrink-0 text-accent" /> : null}
        </button>
      );
    }

    const member = opt.member;
    const registered = isRegisteredMember(member);
    return (
      <button
        key={member.id}
        id={optId}
        type="button"
        role="option"
        aria-selected={selected}
        data-active={active || undefined}
        onMouseEnter={() => setActiveIndex(index)}
        onClick={() => selectOption(opt)}
        className={base}
      >
        <MemberAvatar name={member.name} index={memberIndex(member)} />
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-xs whitespace-normal break-words">
            <span className="font-medium text-on-surface">{member.name}</span>
            {!registered && (
              <span className="px-1 py-0.5 rounded bg-surface-subtle font-label text-[10px] leading-none text-on-surface-muted shrink-0">
                G
              </span>
            )}
          </span>
          {member.username && (
            <span className="block font-mono text-mono-sm text-accent break-all">
              @{member.username}
            </span>
          )}
        </span>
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
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={handleKeyDown}
                placeholder="Search members or type a custom name…"
                aria-label="Search money holders"
                className="h-9 w-full rounded-md border border-input-border bg-surface pl-8 pr-3 font-body text-body-sm text-on-surface placeholder:text-placeholder focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/20"
              />
            </div>
          </div>
          <div id={listboxId} role="listbox" aria-label="Money holder options" className="max-h-60 overflow-y-auto">
            {options.map((opt, i) => renderOption(opt, i))}
            {filteredMembers.length === 0 && !showCustom ? (
              <div className="px-3 py-4 text-center font-body text-body-sm text-on-surface-muted">
                {members.length === 0
                  ? "No members yet — type a custom holder name above."
                  : "No matching members — type a custom holder name above."}
              </div>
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
        {selectedMember ? (
          <>
            <MemberAvatar name={selectedMember.name} index={memberIndex(selectedMember)} />
            <span className="min-w-0 flex-1 flex items-center gap-xs whitespace-normal break-words">
              <span className="font-medium">{selectedMember.name}</span>
              {selectedMember.username && (
                <span className="font-mono text-mono-sm text-accent break-all">
                  @{selectedMember.username}
                </span>
              )}
            </span>
          </>
        ) : customName ? (
          <>
            <User className="h-4 w-4 shrink-0 text-on-surface-muted" aria-hidden="true" />
            <span className="min-w-0 flex-1 whitespace-normal break-words">{customName}</span>
          </>
        ) : (
          <span className="min-w-0 flex-1 whitespace-normal break-words text-placeholder">
            {placeholder}
          </span>
        )}
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-on-surface-muted transition-transform", open && "rotate-180")} />
      </button>
      {panel}
    </>
  );
}
