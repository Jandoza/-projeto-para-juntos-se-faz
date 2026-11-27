import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { seedEvents } from './seed-data';

export type DB = Database.Database;

const migrations: { version: number; name: string; sql: string }[] = [
  {
    version: 1,
    name: 'initial_schema',
    sql: `
      CREATE TABLE users (
        id            TEXT PRIMARY KEY,
        name          TEXT NOT NULL,
        email         TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at    TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE events (
        id          TEXT PRIMARY KEY,
        slug        TEXT NOT NULL UNIQUE,
        title       TEXT NOT NULL,
        description TEXT NOT NULL,
        category    TEXT NOT NULL,
        venue       TEXT NOT NULL,
        city        TEXT NOT NULL,
        starts_at   TEXT NOT NULL,
        price_cents INTEGER NOT NULL CHECK (price_cents > 0),
        capacity    INTEGER NOT NULL CHECK (capacity > 0),
        sold        INTEGER NOT NULL DEFAULT 0 CHECK (sold >= 0),
        accent      TEXT NOT NULL DEFAULT '#7c3aed'
      );

      CREATE TABLE orders (
        id                TEXT PRIMARY KEY,
        out_trade_no      TEXT NOT NULL UNIQUE,
        user_id           TEXT NOT NULL REFERENCES users(id),
        event_id          TEXT NOT NULL REFERENCES events(id),
        quantity          INTEGER NOT NULL CHECK (quantity > 0),
        unit_price_cents  INTEGER NOT NULL,
        amount_cents      INTEGER NOT NULL,
        currency          TEXT NOT NULL DEFAULT 'BRL',
        method            TEXT NOT NULL DEFAULT 'PIX',
        status            TEXT NOT NULL,
        gateway           TEXT NOT NULL,
        gateway_trade_no  TEXT,
        gateway_status    TEXT,
        customer_name     TEXT NOT NULL,
        customer_email    TEXT NOT NULL,
        customer_document TEXT NOT NULL,
        pix_code          TEXT,
        pix_qr_image      TEXT,
        pay_url           TEXT,
        failure_reason    TEXT,
        expires_at        TEXT NOT NULL,
        paid_at           TEXT,
        created_at        TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at        TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_orders_user ON orders(user_id, created_at DESC);
      CREATE INDEX idx_orders_trade_no ON orders(gateway_trade_no);

      CREATE TABLE payment_events (
        id         INTEGER PRIMARY KEY AUTOINCREMENT,
        order_id   TEXT NOT NULL REFERENCES orders(id),
        source     TEXT NOT NULL,
        status     TEXT NOT NULL,
        raw        TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE INDEX idx_payment_events_order ON payment_events(order_id);
    `,
  },
];

function migrate(db: DB) {
  db.exec(`CREATE TABLE IF NOT EXISTS schema_migrations (
    version INTEGER PRIMARY KEY,
    name TEXT NOT NULL,
    applied_at TEXT NOT NULL DEFAULT (datetime('now'))
  )`);

  const applied = new Set(
    db
      .prepare('SELECT version FROM schema_migrations')
      .all()
      .map((r) => (r as { version: number }).version),
  );

  for (const m of migrations) {
    if (applied.has(m.version)) continue;
    db.transaction(() => {
      db.exec(m.sql);
      db.prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)').run(m.version, m.name);
    })();
  }
}

export function createDatabase(filePath: string): DB {
  if (filePath !== ':memory:') {
    fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
  }
  const db = new Database(filePath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  migrate(db);
  seedEvents(db);
  return db;
}
