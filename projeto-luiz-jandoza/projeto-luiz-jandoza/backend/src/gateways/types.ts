export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'CANCELED' | 'REFUNDED';

export interface CreatePixChargeInput {
  outTradeNo: string;
  amountCents: number;
  subject: string;
  description?: string;
  buyerId: string;
  notifyUrl: string;
  customer: {
    name: string;
    email: string;
    cpf: string;
  };
}

export interface PixCharge {
  tradeNo: string;
  gatewayStatus: string;
  status: PaymentStatus;
  pixCode: string | null;
  qrCodeImage: string | null;
  payUrl: string | null;
  raw: unknown;
}

export interface ChargeStatusResult {
  tradeNo: string | null;
  gatewayStatus: string;
  status: PaymentStatus;
  amountCents: number | null;
  failureReason?: string | null;
  raw: unknown;
}

export interface WebhookNotification {
  outTradeNo: string;
  tradeNo: string;
  gatewayStatus: string;
  status: PaymentStatus;
  amountCents: number;
  raw: unknown;
}

export interface PaymentGateway {
  readonly name: string;
  createPixCharge(input: CreatePixChargeInput): Promise<PixCharge>;
  getChargeStatus(ref: { outTradeNo: string; tradeNo?: string | null }): Promise<ChargeStatusResult>;

  parseWebhook(rawBody: string, headers: Record<string, string | string[] | undefined>): WebhookNotification;
}
