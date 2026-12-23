import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// Custom font-size tokens defined in tailwind.config.ts theme.extend.fontSize.
// Without these, tailwind-merge misclassifies e.g. `text-label-md` as a text
// color and drops it when merged with `text-positive`/`text-on-surface` etc.
const CUSTOM_FONT_SIZES = [
  "display-lg",
  "headline-lg",
  "headline-md",
  "title-md",
  "title-sm",
  "body-md",
  "body-sm",
  "label-md",
  "label-sm",
  "mono-sm",
] as const;

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [{ text: [...CUSTOM_FONT_SIZES] }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
