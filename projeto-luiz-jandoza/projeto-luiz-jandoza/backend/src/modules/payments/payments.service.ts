import crypto from 'node:crypto';
import type { Logger } from 'pino';
import { MockGateway } from '../../gateways/mock/mock.gateway';
import type { PaymentGateway, PaymentStatus } from '../../gateways/types';
import { AppError, badRequest, conflict, GatewayError, notFound } from '../../utils/errors';
import type { EventsRepository } from '../events/events.repository';
import type { OrderWithEvent, PaymentsRepository } from './payments.repository';
import type { CreatePaymentInput, ListPaymentsQuery } from './payments.schemas';

const PIX_EXPIRATION_MINUTES = 30;

const ALLOWED_TRANSITIONS: Record<PaymentStatus, PaymentStatus[]> = {
  PENDING: ['PAID', 'FAILED', 'EXPIRED', 'CANCELED'],
  FAILED: ['PAID'],
  EXPIRED: ['PAID'],
  CANCELED: ['PAID'],
  PAID: ['REFUNDED'],
  REFUNDED: [],
};

type StatusSource = 'create' | 'query' | 'webhook' | 'expiration';

export function maskCpf(cpf: string): string {
  return `***.${cpf.slice(3, 6)}.${cpf.slice(6, 9)}-**`;
}

function generateOutTradeNo(): string {
  return `PLJ${Date.now()}${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
}

export function toPaymentDTO(o: OrderWithEvent) {
  const pending = o.status === 'PENDING';
  return {
    id: o.id,
    outTradeNo: o.out_trade_no,
    status: o.status,
    gateway: o.gateway,
    gatewayStatus: o.gateway_status,
    method: o.method,
    quantity: o.quantity,
    unitPriceCents: o.unit_price_cents,
    amountCents: o.amount_cents,
    currency: o.currency,
    event: {
      id: o.event_id,
      title: o.event_title,
      startsAt: o.event_starts_at,
      venue: o.event_venue,
      city: o.event_city,
      accent: o.event_accent,
    },
    customer: { name: o.customer_name, email: o.customer_email, document: o.customer_document },
    pix: pending ? { code: o.pix_code, qrCodeImage: o.pix_qr_image, payUrl: o.pay_url, expiresAt: o.expires_at } : null,
    failureReason: o.failure_reason,
    paidAt: o.paid_at,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
  };
}

export type PaymentDTO = ReturnType<typeof toPaymentDTO>;

export class PaymentsService {
  constructor(
    private readonly payments: PaymentsRepository,
    private readonly events: EventsRepository,
    private readonly gateway: PaymentGateway,
    private readonly notifyUrl: string,
    private readonly logger: Logger,
  ) {}

  get isSimulated() {
    return this.gateway instanceof MockGateway;
  }

  async create(userId: string, input: CreatePaymentInput): Promise<PaymentDTO> {
    const now = new Date();
    const orderId = crypto.randomUUID();
    const outTradeNo = generateOutTradeNo();

    const event = this.payments.transaction(() => {
      const found = this.events.findByIdOrSlug(input.eventId);
      if (!found) throw notFound('Evento não encontrado');
      if (new Date(found.starts_at) < now) throw conflict('As vendas para este evento já foram encerradas');

      const available = found.capacity - found.sold - found.reserved;
      if (available < input.quantity) {
        throw conflict(
          available > 0 ? `Restam apenas ${available} ingresso(s) para este evento` : 'Ingressos esgotados',
        );
      }

      this.payments.insert({
        id: orderId,
        out_trade_no: outTradeNo,
        user_id: userId,
        event_id: found.id,
        quantity: input.quantity,
        unit_price_cents: found.price_cents,
        amount_cents: found.price_cents * input.quantity,
        currency: 'BRL',
        method: 'PIX',
        status: 'PENDING',
        gateway: this.gateway.name,
        gateway_trade_no: null,
        gateway_status: null,
        customer_name: input.customer.name,
        customer_email: input.customer.email,
        customer_document: maskCpf(input.customer.cpf),
        pix_code: null,
        pix_qr_image: null,
        pay_url: null,
        failure_reason: null,
        expires_at: new Date(now.getTime() + PIX_EXPIRATION_MINUTES * 60_000).toISOString(),
        paid_at: null,
      });
      return found;
    });

    try {
      const charge = await this.gateway.createPixCharge({
        outTradeNo,
        amountCents: event.price_cents * input.quantity,
        subject: `${input.quantity}x ${event.title}`,
        description: `Ingresso(s) para ${event.title} - ${event.venue}`,
        buyerId: userId,
        notifyUrl: this.notifyUrl,
        customer: input.customer,
      });

      this.payments.transaction(() => {
        this.payments.update(orderId, {
          gateway_trade_no: charge.tradeNo,
          gateway_status: charge.gatewayStatus,
          pix_code: charge.pixCode,
          pix_qr_image: charge.qrCodeImage,
          pay_url: charge.payUrl,
        });
        this.payments.logEvent(orderId, 'create', charge.gatewayStatus, charge.raw);
      });
    } catch (err) {
      const reason = err instanceof AppError ? err.message : 'Falha inesperada ao criar cobrança';
      this.payments.update(orderId, { status: 'FAILED', failure_reason: reason });
      this.payments.logEvent(orderId, 'create', 'ERROR', { message: reason });
      this.logger.warn({ orderId, err }, 'Falha ao criar cobrança no gateway');
      if (err instanceof AppError) throw err;
      throw new GatewayError(reason);
    }

    return toPaymentDTO(this.payments.findById(orderId)!);
  }

  async get(userId: string, id: string, opts: { sync?: boolean } = {}) {
    let order = this.findOwned(userId, id);

    if (order.status === 'PENDING' && opts.sync) {
      order = await this.syncWithGateway(order);
    }
    if (order.status === 'PENDING' && new Date(order.expires_at) < new Date()) {
      this.applyStatus(order, 'EXPIRED', order.gateway_status ?? 'EXPIRED', 'expiration', null);
      order = this.payments.findById(id)!;
    }

    return { payment: toPaymentDTO(order), timeline: this.payments.listEvents(id) };
  }

  list(userId: string, query: ListPaymentsQuery) {
    const { items, total } = this.payments.listByUser(userId, {
      status: query.status,
      limit: query.pageSize,
      offset: (query.page - 1) * query.pageSize,
    });
    return {
      items: items.map(toPaymentDTO),
      page: query.page,
      pageSize: query.pageSize,
      total,
      totalPages: Math.max(1, Math.ceil(total / query.pageSize)),
      summary: this.payments.summaryByUser(userId),
    };
  }

  handleWebhook(rawBody: string, headers: Record<string, string | string[] | undefined>) {
    const notification = this.gateway.parseWebhook(rawBody, headers);
    const order = this.payments.findByOutTradeNo(notification.outTradeNo);

    if (!order) {
      this.logger.warn({ outTradeNo: notification.outTradeNo }, 'Webhook para pedido inexistente');
      return { processed: false };
    }

    if (notification.status === 'PAID' && notification.amountCents !== order.amount_cents) {
      this.payments.logEvent(order.id, 'webhook', 'AMOUNT_MISMATCH', notification.raw);
      this.logger.error(
        { orderId: order.id, expected: order.amount_cents, received: notification.amountCents },
        'Valor do webhook diverge do pedido',
      );
      return { processed: false };
    }

    const changed = this.applyStatus(
      order,
      notification.status,
      notification.gatewayStatus,
      'webhook',
      notification.raw,
      notification.tradeNo,
    );
    return { processed: changed };
  }

  async simulate(userId: string, id: string, outcome: 'PAID' | 'FAILED' | 'EXPIRED') {
    if (!(this.gateway instanceof MockGateway)) {
      throw badRequest('Simulação disponível apenas com PAYMENT_GATEWAY=mock');
    }
    const order = this.findOwned(userId, id);
    if (order.status !== 'PENDING') throw conflict('Este pagamento não está mais pendente');

    const statusByOutcome = { PAID: 'SUCCESS', FAILED: 'REFUSED', EXPIRED: 'EXPIRED' } as const;
    const { rawBody, headers } = this.gateway.simulate(order.out_trade_no, statusByOutcome[outcome]);
    this.handleWebhook(rawBody, headers);
    return this.get(userId, id);
  }

  private findOwned(userId: string, id: string): OrderWithEvent {
    const order = this.payments.findById(id);
    if (!order || order.user_id !== userId) throw notFound('Pagamento não encontrado');
    return order;
  }

  private async syncWithGateway(order: OrderWithEvent): Promise<OrderWithEvent> {
    try {
      const result = await this.gateway.getChargeStatus({
        outTradeNo: order.out_trade_no,
        tradeNo: order.gateway_trade_no,
      });
      if (result.status === 'PAID' && result.amountCents !== null && result.amountCents !== order.amount_cents) {
        this.payments.logEvent(order.id, 'query', 'AMOUNT_MISMATCH', result.raw);
        return order;
      }
      this.applyStatus(
        order,
        result.status,
        result.gatewayStatus,
        'query',
        result.raw,
        result.tradeNo,
        result.failureReason,
      );
    } catch (err) {
      this.logger.warn({ orderId: order.id, err }, 'Não foi possível consultar o gateway');
    }
    return this.payments.findById(order.id)!;
  }

  private applyStatus(
    order: OrderWithEvent,
    next: PaymentStatus,
    gatewayStatus: string,
    source: StatusSource,
    raw: unknown,
    tradeNo?: string | null,
    failureReason?: string | null,
  ): boolean {
    return this.payments.transaction(() => {
      const current = this.payments.findById(order.id)!;

      if (current.status === next) {
        if (current.gateway_status !== gatewayStatus) {
          this.payments.update(current.id, { gateway_status: gatewayStatus });
          this.payments.logEvent(current.id, source, gatewayStatus, raw);
        }
        return false;
      }

      if (!ALLOWED_TRANSITIONS[current.status].includes(next)) {
        this.payments.logEvent(current.id, source, `IGNORED_${gatewayStatus}`, raw);
        return false;
      }

      this.payments.update(current.id, {
        status: next,
        gateway_status: gatewayStatus,
        gateway_trade_no: tradeNo || current.gateway_trade_no,
        paid_at: next === 'PAID' ? new Date().toISOString() : current.paid_at,
        failure_reason:
          next === 'FAILED' ? (failureReason ?? 'Pagamento recusado pelo gateway') : current.failure_reason,
      });
      this.payments.logEvent(current.id, source, gatewayStatus, raw);

      if (next === 'PAID') this.events.incrementSold(current.event_id, current.quantity);
      if (current.status === 'PAID' && next === 'REFUNDED') {
        this.events.decrementSold(current.event_id, current.quantity);
      }
      return true;
    });
  }
}
