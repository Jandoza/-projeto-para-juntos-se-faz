import type { DB } from '../../db/database';

export interface EventRow {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: string;
  venue: string;
  city: string;
  starts_at: string;
  price_cents: number;
  capacity: number;
  sold: number;
  accent: string;
  reserved: number;
}

export interface EventDTO {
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

const SELECT_WITH_AVAILABILITY = `
  SELECT e.*,
    COALESCE((
      SELECT SUM(o.quantity) FROM orders o
      WHERE o.event_id = e.id AND o.status = 'PENDING' AND o.expires_at > ?
    ), 0) AS reserved
  FROM events e
`;

export const toEventDTO = (e: EventRow): EventDTO => ({
  id: e.id,
  slug: e.slug,
  title: e.title,
  description: e.description,
  category: e.category,
  venue: e.venue,
  city: e.city,
  startsAt: e.starts_at,
  priceCents: e.price_cents,
  available: Math.max(0, e.capacity - e.sold - e.reserved),
  accent: e.accent,
});

export class EventsRepository {
  constructor(private readonly db: DB) {}

  list(): EventRow[] {
    return this.db
      .prepare(`${SELECT_WITH_AVAILABILITY} ORDER BY e.starts_at ASC`)
      .all(new Date().toISOString()) as EventRow[];
  }

  findByIdOrSlug(idOrSlug: string): EventRow | undefined {
    return this.db
      .prepare(`${SELECT_WITH_AVAILABILITY} WHERE e.id = ? OR e.slug = ?`)
      .get(new Date().toISOString(), idOrSlug, idOrSlug) as EventRow | undefined;
  }

  incrementSold(eventId: string, quantity: number) {
    this.db.prepare('UPDATE events SET sold = sold + ? WHERE id = ?').run(quantity, eventId);
  }

  decrementSold(eventId: string, quantity: number) {
    this.db.prepare('UPDATE events SET sold = MAX(0, sold - ?) WHERE id = ?').run(quantity, eventId);
  }
}
