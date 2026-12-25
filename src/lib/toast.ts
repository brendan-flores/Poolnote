"use client";

import { toast as sonnerToast, type ExternalToast } from "sonner";

const DEFAULT_DURATIONS = {
  success: 3500,
  error: 5000,
  warning: 4500,
  info: 3500,
} as const;

function resolveOptions(
  kind: keyof typeof DEFAULT_DURATIONS,
  options?: ExternalToast
): ExternalToast {
  if (!options) return { duration: DEFAULT_DURATIONS[kind] };
  const { duration, ...rest } = options;
  const fallback =
    kind === "success" && rest.action ? 5000 : DEFAULT_DURATIONS[kind];
  return { ...rest, duration: duration ?? fallback };
}

export const toast = {
  success: (message: Parameters<typeof sonnerToast.success>[0], options?: ExternalToast) =>
    sonnerToast.success(message, resolveOptions("success", options)),
  error: (message: Parameters<typeof sonnerToast.error>[0], options?: ExternalToast) =>
    sonnerToast.error(message, resolveOptions("error", options)),
  warning: (message: Parameters<typeof sonnerToast.warning>[0], options?: ExternalToast) =>
    sonnerToast.warning(message, resolveOptions("warning", options)),
  info: (message: Parameters<typeof sonnerToast.info>[0], options?: ExternalToast) =>
    sonnerToast.info(message, resolveOptions("info", options)),
  dismiss: (id?: string | number) => sonnerToast.dismiss(id),
};
