import type { PaymentMethod } from "@/types/database";

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  GCash: "GCash",
  Maya: "Maya",
  Cash: "Cash",
  "Bank Transfer": "Bank",
  Other: "Other",
};

export function paymentMethodLabel(method: PaymentMethod): string {
  return PAYMENT_METHOD_LABELS[method];
}
