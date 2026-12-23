import type { CurrencyCode } from "@/types/database";

export interface CurrencyPreset {
  code: CurrencyCode;
  symbol: string;
  name: string;
  decimals: number;
  /** minor units per major unit (100 for cents, 1 for yen/won) */
  scale: number;
}

export const CURRENCY_PRESETS: Record<CurrencyCode, CurrencyPreset> = {
  PHP: { code: "PHP", symbol: "₱", name: "Philippine Peso", decimals: 2, scale: 100 },
  USD: { code: "USD", symbol: "$", name: "US Dollar", decimals: 2, scale: 100 },
  EUR: { code: "EUR", symbol: "€", name: "Euro", decimals: 2, scale: 100 },
  SGD: { code: "SGD", symbol: "S$", name: "Singapore Dollar", decimals: 2, scale: 100 },
  AUD: { code: "AUD", symbol: "A$", name: "Australian Dollar", decimals: 2, scale: 100 },
  JPY: { code: "JPY", symbol: "¥", name: "Japanese Yen", decimals: 0, scale: 1 },
  KRW: { code: "KRW", symbol: "₩", name: "South Korean Won", decimals: 0, scale: 1 },
};

export const CURRENCY_CODES = Object.keys(CURRENCY_PRESETS) as CurrencyCode[];

const MAX_MINOR_UNITS: Record<CurrencyCode, number> = {
  PHP: 99_999_999_99,
  USD: 99_999_999_99,
  EUR: 99_999_999_99,
  SGD: 99_999_999_99,
  AUD: 99_999_999_99,
  JPY: 999_999_999,
  KRW: 999_999_999,
};

export function getCurrencyPreset(code: CurrencyCode | string): CurrencyPreset {
  return CURRENCY_PRESETS[code as CurrencyCode] ?? CURRENCY_PRESETS.PHP;
}

/**
 * Parse a major-unit string/number into integer minor units using pure string
 * math — never floating point multiplication. Returns null on invalid input.
 */
export function parseMajorToMinor(
  input: string | number,
  currencyCode: CurrencyCode
): number | null {
  const preset = getCurrencyPreset(currencyCode);

  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) return null;
    const minor = Math.round(input * preset.scale);
    return Number.isSafeInteger(minor) && minor <= MAX_MINOR_UNITS[preset.code] ? minor : null;
  }

  // Keep digits and separators only; reject negatives and stray characters.
  const raw = String(input).trim();
  if (raw.includes("-")) return null;
  const s = raw.replace(/[^\d.,]/g, "");
  if (s === "") return null;

  const dotCount = (s.match(/\./g) ?? []).length;
  const commaCount = (s.match(/,/g) ?? []).length;

  let intDigits: string;
  let fracDigits = "";

  if (preset.decimals === 0) {
    // Zero-decimal currencies: separators may only be thousands grouping.
    if (dotCount + commaCount === 0) {
      intDigits = s;
    } else if (dotCount + commaCount === 1) {
      const sepIdx = Math.max(s.lastIndexOf("."), s.lastIndexOf(","));
      const after = s.slice(sepIdx + 1);
      const before = s.slice(0, sepIdx);
      // Valid thousands grouping: exactly 3 digits after, digits before.
      if (!/^\d+$/.test(before) || !/^\d{3}$/.test(after)) return null;
      intDigits = before + after;
    } else {
      // Multiple separators must all be the same char in 3-digit groups.
      const sep = dotCount > 0 ? "." : ",";
      if (dotCount > 0 && commaCount > 0) return null;
      const parts = s.split(sep);
      if (!/^\d{1,3}$/.test(parts[0]) || parts.slice(1).some((p) => !/^\d{3}$/.test(p))) return null;
      intDigits = parts.join("");
    }
  } else {
    // Decide whether the last separator is a decimal point:
    // it's decimal when followed by <= decimals digits AND (it's the only
    // separator type, or it's the rightmost of the two types).
    const lastDot = s.lastIndexOf(".");
    const lastComma = s.lastIndexOf(",");
    const lastSepIdx = Math.max(lastDot, lastComma);
    const sepChar = lastSepIdx === lastDot ? "." : ",";
    const afterLast = s.slice(lastSepIdx + 1);
    const hasBoth = dotCount > 0 && commaCount > 0;

    const treatAsDecimal =
      /^\d+$/.test(afterLast) &&
      afterLast.length <= preset.decimals &&
      afterLast.length > 0 &&
      (!hasBoth || sepChar === (lastDot > lastComma ? "." : ","));

    if (lastSepIdx === -1) {
      intDigits = s;
    } else if (treatAsDecimal) {
      // Decimal separator is lastSepIdx; all earlier separators are thousands.
      const otherSep = sepChar === "." ? "," : ".";
      const before = s.slice(0, lastSepIdx).split(otherSep).join("");
      if (!/^\d*$/.test(before) || before.includes(".")) return null;
      intDigits = before;
      fracDigits = afterLast;
    } else {
      // All separators are thousands grouping — must be uniform 3-digit groups.
      const sep = dotCount > 0 && (commaCount === 0 || lastDot > lastComma) ? "." : ",";
      if (dotCount > 0 && commaCount > 0 && sepChar !== sep) {
        // mixed separators where rightmost isn't decimal → invalid
        return null;
      }
      const parts = s.split(/[.,]/);
      if (!/^\d{1,3}$/.test(parts[0]) || parts.slice(1).some((p) => !/^\d{3}$/.test(p))) return null;
      intDigits = parts.join("");
    }
  }

  if (!/^\d+$/.test(intDigits)) return null;
  intDigits = intDigits.replace(/^0+(?=\d)/, "") || "0";
  if (intDigits.length > 12) return null;

  if (preset.decimals > 0 && fracDigits.length > preset.decimals) return null;
  const frac = fracDigits.padEnd(preset.decimals, "0");

  const intVal = parseInt(intDigits, 10);
  const fracVal = frac ? parseInt(frac, 10) : 0;
  const minor = intVal * preset.scale + fracVal;

  if (!Number.isSafeInteger(minor) || minor > MAX_MINOR_UNITS[preset.code]) return null;
  return minor;
}

export interface FormatOptions {
  signed?: boolean;
  compactWhole?: boolean;
}

export function formatMinor(
  minor: number,
  currencyCode: CurrencyCode | string,
  options: FormatOptions = {}
): string {
  const preset = getCurrencyPreset(currencyCode);
  const negative = minor < 0;
  const abs = Math.abs(Math.trunc(minor));

  const compact =
    options.compactWhole && preset.decimals === 2 && abs % 100 === 0;

  let result: string;
  if (preset.decimals === 0) {
    result = `${preset.symbol}${abs.toLocaleString("en-US")}`;
  } else if (compact) {
    result = `${preset.symbol}${Math.floor(abs / 100).toLocaleString("en-US")}`;
  } else {
    const intPart = Math.floor(abs / preset.scale);
    const fracPart = abs % preset.scale;
    const fracStr = String(fracPart).padStart(preset.decimals, "0");
    result = `${preset.symbol}${intPart.toLocaleString("en-US")}.${fracStr}`;
  }

  if (negative) return `−${result}`;
  if (options.signed && minor > 0) return `+${result}`;
  return result;
}
