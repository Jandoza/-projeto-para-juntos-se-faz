import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import type Database from 'better-sqlite3';

export const DEMO_USER = {
  name: 'Conta Demonstração',
  email: 'demo@projetoluizjandoza.com',
  password: 'demo1234',
};

export function seedDemoUser(db: Database.Database) {
  const exists = db.prepare('SELECT 1 FROM users WHERE email = ?').get(DEMO_USER.email);
  if (exists) return;
  db.prepare('INSERT INTO users (id, name, email, password_hash, created_at) VALUES (?, ?, ?, ?, ?)').run(
    crypto.randomUUID(),
    DEMO_USER.name,
    DEMO_USER.email,
    bcrypt.hashSync(DEMO_USER.password, 10),
    new Date().toISOString(),
  );
}
