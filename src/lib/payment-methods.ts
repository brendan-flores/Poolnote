export function paymentMethodLabel(method: string): string {
  const trimmed = method.trim();
  return trimmed === "Bank Transfer" ? "Bank" : trimmed;
}
