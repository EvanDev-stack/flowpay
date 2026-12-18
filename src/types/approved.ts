export type ApprovedPaymentMethod = "QRIS" | "BANK_TRANSFER" | "E_WALLET" | "CREDIT_CARD";

export type ApprovedPaymentRequest = {
  amount: number;
  currency: "IDR";
  payment_method: ApprovedPaymentMethod;
  customer: { id: string; email: string };
  metadata: Record<string, unknown>;
};

export type ApprovedPaymentResponse = {
  id: string;
  status: "PENDING";
  amount: number;
  provider_action: { type: "QR_CODE"; value: string };
};
