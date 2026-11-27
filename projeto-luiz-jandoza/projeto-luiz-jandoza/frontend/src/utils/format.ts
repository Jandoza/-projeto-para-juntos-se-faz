import type { PaymentStatus } from '../api/types';

const currency = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const formatMoney = (cents: number) => currency.format(cents / 100);

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo',
  }).format(new Date(iso));

export function formatEventDate(iso: string) {
  const date = new Date(iso);
  const opts = { timeZone: 'America/Sao_Paulo' } as const;
  return {
    day: new Intl.DateTimeFormat('pt-BR', { ...opts, day: '2-digit' }).format(date),
    month: new Intl.DateTimeFormat('pt-BR', { ...opts, month: 'short' }).format(date).replace('.', ''),
    weekday: new Intl.DateTimeFormat('pt-BR', { ...opts, weekday: 'short' }).format(date).replace('.', ''),
    time: new Intl.DateTimeFormat('pt-BR', { ...opts, hour: '2-digit', minute: '2-digit' }).format(date),
    full: new Intl.DateTimeFormat('pt-BR', { ...opts, dateStyle: 'full', timeStyle: 'short' }).format(date),
  };
}

export const STATUS_LABEL: Record<PaymentStatus, string> = {
  PENDING: 'Aguardando pagamento',
  PAID: 'Pago',
  FAILED: 'Recusado',
  EXPIRED: 'Expirado',
  CANCELED: 'Cancelado',
  REFUNDED: 'Reembolsado',
};
