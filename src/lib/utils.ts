import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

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
      "font-size": [{ text: CUSTOM_FONT_SIZES }],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
