import type { DB } from '../../db/database';
import type { PaymentStatus } from '../../gateways/types';

export interface OrderRow {
  id: string;
  out_trade_no: string;
  user_id: string;
  event_id: string;
  quantity: number;
  unit_price_cents: number;
  amount_cents: number;
  currency: string;
  method: string;
  status: PaymentStatus;
  gateway: string;
  gateway_trade_no: string | null;
  gateway_status: string | null;
  customer_name: string;
  customer_email: string;
  customer_document: string;
  pix_code: string | null;
  pix_qr_image: string | null;
  pay_url: string | null;
  failure_reason: string | null;
  expires_at: string;
  paid_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderWithEvent extends OrderRow {
  event_title: string;
  event_starts_at: string;
  event_venue: string;
  event_city: string;
  event_accent: string;
}

const SELECT_JOINED = `
  SELECT o.*, e.title AS event_title, e.starts_at AS event_starts_at,
         e.venue AS event_venue, e.city AS event_city, e.accent AS event_accent
  FROM orders o JOIN events e ON e.id = o.event_id
`;

export class PaymentsRepository {
  constructor(private readonly db: DB) {}

  insert(order: Omit<OrderRow, 'created_at' | 'updated_at'>) {
    this.db
      .prepare(
        `INSERT INTO orders (
          id, out_trade_no, user_id, event_id, quantity, unit_price_cents, amount_cents, currency, method,
          status, gateway, gateway_trade_no, gateway_status, customer_name, customer_email, customer_document,
          pix_code, pix_qr_image, pay_url, failure_reason, expires_at, paid_at, created_at, updated_at
        ) VALUES (
          @id, @out_trade_no, @user_id, @event_id, @quantity, @unit_price_cents, @amount_cents, @currency, @method,
          @status, @gateway, @gateway_trade_no, @gateway_status, @customer_name, @customer_email, @customer_document,
          @pix_code, @pix_qr_image, @pay_url, @failure_reason, @expires_at, @paid_at, @now, @now
        )`,
      )
      .run({ ...order, now: new Date().toISOString() });
  }

  update(id: string, fields: Partial<Omit<OrderRow, 'id' | 'created_at'>>) {
    const entries = Object.entries(fields).filter(([, v]) => v !== undefined);
    if (entries.length === 0) return;

    const sets = entries.map(([k]) => `${k} = @${k}`).join(', ');
    this.db
      .prepare(`UPDATE orders SET ${sets}, updated_at = @__now WHERE id = @__id`)
      .run({ ...Object.fromEntries(entries), __now: new Date().toISOString(), __id: id });
  }

  findById(id: string): OrderWithEvent | undefined {
    return this.db.prepare(`${SELECT_JOINED} WHERE o.id = ?`).get(id) as OrderWithEvent | undefined;
  }

  findByOutTradeNo(outTradeNo: string): OrderWithEvent | undefined {
    return this.db.prepare(`${SELECT_JOINED} WHERE o.out_trade_no = ?`).get(outTradeNo) as OrderWithEvent | undefined;
  }

  listByUser(userId: string, opts: { status?: PaymentStatus; limit: number; offset: number }) {
    const where = opts.status ? 'WHERE o.user_id = @userId AND o.status = @status' : 'WHERE o.user_id = @userId';
    const params = { userId, status: opts.status, limit: opts.limit, offset: opts.offset };
    const items = this.db
      .prepare(`${SELECT_JOINED} ${where} ORDER BY o.created_at DESC LIMIT @limit OFFSET @offset`)
      .all(params) as OrderWithEvent[];
    const { total } = this.db.prepare(`SELECT COUNT(*) AS total FROM orders o ${where}`).get(params) as {
      total: number;
    };
    return { items, total };
  }

  summaryByUser(userId: string) {
    return this.db
      .prepare(
        `SELECT status, COUNT(*) AS count, SUM(amount_cents) AS amount
         FROM orders WHERE user_id = ? GROUP BY status`,
      )
      .all(userId) as { status: PaymentStatus; count: number; amount: number }[];
  }

  logEvent(orderId: string, source: string, status: string, raw: unknown) {
    this.db
      .prepare('INSERT INTO payment_events (order_id, source, status, raw, created_at) VALUES (?, ?, ?, ?, ?)')
      .run(orderId, source, status, raw == null ? null : JSON.stringify(raw), new Date().toISOString());
  }

  listEvents(orderId: string) {
    return this.db
      .prepare('SELECT source, status, created_at AS createdAt FROM payment_events WHERE order_id = ? ORDER BY id ASC')
      .all(orderId) as { source: string; status: string; createdAt: string }[];
  }

  transaction<T>(fn: () => T): T {
    return this.db.transaction(fn)();
  }
}
