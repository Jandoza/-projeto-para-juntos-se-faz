import request from 'supertest';
import { createApp } from '../src/app';
import { env } from '../src/config/env';
import { createDatabase } from '../src/db/database';
import type { PaymentGateway } from '../src/gateways/types';

export function buildApp(gateway?: PaymentGateway) {
  const db = createDatabase(':memory:');
  const { app } = createApp({ env, db, gateway });
  return { app, db };
}

let counter = 0;

export async function registerUser(app: Parameters<typeof request>[0]) {
  counter += 1;
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Maria Teste', email: `maria${counter}@teste.com`, password: 'senha1234' });
  return { token: res.body.token as string, user: res.body.user };
}

export const validCustomer = { name: 'Test User Name', email: 'test@pagsmile.com', cpf: '110.323.418-82' };
