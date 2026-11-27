import type { PaymentStatus } from '../types';

const MAP: Record<string, PaymentStatus> = {
  INITIAL: 'PENDING',
  PROCESSING: 'PENDING',
  AUTHORIZED: 'PENDING',
  RISK_CONTROLLING: 'PENDING',
  SUCCESS: 'PAID',

  REFUND_VERIFYING: 'PAID',
  REFUND_PROCESSING: 'PAID',
  REFUND_REVOKE: 'PAID',
  REFUND_REFUSED: 'PAID',
  REFUNDED: 'REFUNDED',
  CHARGEBACK: 'REFUNDED',
  DISPUTE: 'PAID',
  CHARGEBACK_REVERSED: 'PAID',
  EXPIRED: 'EXPIRED',
  CANCEL: 'CANCELED',
  REFUSED: 'FAILED',
  REFUSE_FAILED: 'FAILED',
};

export function mapPagsmileStatus(status: string | undefined | null): PaymentStatus {
  if (!status) return 'PENDING';
  return MAP[status.toUpperCase()] ?? 'PENDING';
}
