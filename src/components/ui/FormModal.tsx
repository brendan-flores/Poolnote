"use client";

import * as React from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * Responsive modal: bottom Sheet drawer on mobile (<md), centered Dialog on
 * desktop (>=md, max-w-[520px]). Content hugs its height with internal scroll.
 */
export function FormModal({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
}) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-primary/40 backdrop-blur-[2px] data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <DialogPrimitive.Content
          onPointerDownOutside={(event) => {
            if (
              (event.target as Element | null)?.closest?.(
                '[data-dropdown-portal="true"], [data-sonner-toast], [data-sonner-toaster]'
              )
            ) {
              event.preventDefault();
            }
          }}
          onInteractOutside={(event) => {
            if (
              (event.target as Element | null)?.closest?.(
                '[data-dropdown-portal="true"], [data-sonner-toast], [data-sonner-toaster]'
              )
            ) {
              event.preventDefault();
            }
          }}
          onFocusOutside={(event) => {
            if (
              (event.target as Element | null)?.closest?.(
                '[data-dropdown-portal="true"], [data-sonner-toast], [data-sonner-toaster]'
              )
            ) {
              event.preventDefault();
            }
          }}
          onEscapeKeyDown={(event) => {
            if (document.querySelector('[data-dropdown-portal="true"]')) {
              event.preventDefault();
            }
          }}
          className={cn(
            "fixed z-50 bg-surface border-outline flex flex-col",
            // mobile: bottom sheet hugging content
            "inset-x-0 bottom-0 max-h-[90dvh] rounded-t-2xl border-t border-x",
            "data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom",
            // desktop: centered dialog
            "md:inset-auto md:left-1/2 md:top-1/2 md:w-full md:max-w-[520px] md:-translate-x-1/2 md:-translate-y-1/2 md:rounded-xl md:border",
            "md:data-[state=open]:animate-in md:data-[state=open]:fade-in-0 md:data-[state=open]:zoom-in-95 md:data-[state=closed]:animate-out md:data-[state=closed]:fade-out-0 md:data-[state=closed]:zoom-out-95"
          )}
        >
          {/* drag handle (mobile) */}
          <div className="md:hidden flex justify-center pt-sm pb-xs shrink-0" aria-hidden="true">
            <div className="w-10 h-1 rounded-full bg-divider" />
          </div>

          <div className="flex items-start justify-between gap-md px-lg pt-xs md:pt-lg pb-sm shrink-0">
            <div className="min-w-0">
              <DialogPrimitive.Title className="font-title text-title-md text-on-surface">
                {title}
              </DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="font-label text-label-sm text-on-surface-muted mt-xs">
                  {description}
                </DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Close"
              className="inline-flex items-center justify-center w-9 h-9 -mr-xs -mt-xs rounded-full text-on-surface-muted hover:bg-surface-subtle hover:text-on-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent shrink-0"
            >
              <X className="w-5 h-5" />
            </DialogPrimitive.Close>
          </div>

          <div className="flex-1 overflow-y-auto px-lg pb-lg">{children}</div>

          {footer ? (
            <div className="shrink-0 border-t border-table-divider px-lg py-md bg-surface rounded-b-2xl md:rounded-b-xl">
              {footer}
            </div>
          ) : null}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** Simple centered confirm dialog for destructive actions. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  confirmLabel = "Delete",
  onConfirm,
  pending,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: React.ReactNode;
  confirmLabel?: string;
  onConfirm: () => void;
  pending?: boolean;
}) {
  return (
    <FormModal
      open={open}
      onOpenChange={onOpenChange}
      title={title}
      footer={
        <div className="flex gap-sm">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 h-11 rounded-md border border-outline bg-surface font-body text-body-sm font-semibold text-on-surface hover:bg-surface-subtle transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={onConfirm}
            className="flex-1 h-11 rounded-md bg-destructive text-on-destructive font-body text-body-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60"
          >
            {pending ? "Working…" : confirmLabel}
          </button>
        </div>
      }
    >
      <div className="font-body text-body-md text-on-surface-muted">{body}</div>
    </FormModal>
  );
}
