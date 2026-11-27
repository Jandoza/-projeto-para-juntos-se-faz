export type PaymentStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'CANCELED' | 'REFUNDED';

export interface User {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface EventItem {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  venue: string;
  city: string;
  startsAt: string;
  priceCents: number;
  available: number;
  accent: string;
}

export interface Payment {
  id: string;
  outTradeNo: string;
  status: PaymentStatus;
  gateway: string;
  gatewayStatus: string | null;
  method: string;
  quantity: number;
  unitPriceCents: number;
  amountCents: number;
  currency: string;
  event: {
    id: string;
    title: string;
    startsAt: string;
    venue: string;
    city: string;
    accent: string;
  };
  customer: { name: string; email: string; document: string };
  pix: { code: string | null; qrCodeImage: string | null; payUrl: string | null; expiresAt: string } | null;
  failureReason: string | null;
  paidAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TimelineEntry {
  source: string;
  status: string;
  createdAt: string;
}

export interface PaymentDetail {
  payment: Payment;
  timeline: TimelineEntry[];
}

export interface PaymentList {
  items: Payment[];
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  summary: { status: PaymentStatus; count: number; amount: number }[];
}

export interface CreatePaymentBody {
  eventId: string;
  quantity: number;
  customer: { name: string; email: string; cpf: string };
}

export interface Health {
  status: string;
  gateway: string;
  simulated: boolean;
}
