import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { MockGateway } from '../src/gateways/mock/mock.gateway';
import { buildSignatureHeader } from '../src/gateways/pagsmile/signature';
import type { PaymentGateway } from '../src/gateways/types';
import { GatewayError } from '../src/utils/errors';
import { buildApp, registerUser, validCustomer } from './helpers';

async function createPayment(app: Parameters<typeof request>[0], token: string, body: object = {}) {
  return request(app)
    .post('/api/payments')
    .set('Authorization', `Bearer ${token}`)
    .send({ eventId: 'evt_cinema_gramado', quantity: 2, customer: validCustomer, ...body });
}

describe('pagamentos', () => {
  it('exige autenticação', async () => {
    const { app } = buildApp();
    const res = await request(app).post('/api/payments').send({});
    expect(res.status).toBe(401);
  });

  it('responde 401 quando o usuário do token não existe mais', async () => {
    const { app, db } = buildApp();
    const { token, user } = await registerUser(app);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id);

    const res = await createPayment(app, token);

    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Sua sessão expirou. Entre novamente.');
  });

  it('cria cobrança PIX com valor calculado no servidor', async () => {
    const { app } = buildApp();
    const { token } = await registerUser(app);

    const res = await createPayment(app, token, { amountCents: 1 });

    expect(res.status).toBe(201);
    expect(res.headers.location).toBe(`/api/payments/${res.body.payment.id}`);
    expect(res.body.payment).toMatchObject({
      status: 'PENDING',
      quantity: 2,
      unitPriceCents: 9900,
      amountCents: 19800,
      method: 'PIX',
      customer: { document: '***.323.418-**' },
    });
    expect(res.body.payment.pix.code).toContain('br.gov.bcb.pix');
    expect(res.body.payment.pix.qrCodeImage).toMatch(/^data:image\/png;base64,/);
  });

  it('valida os dados do formulário', async () => {
    const { app } = buildApp();
    const { token } = await registerUser(app);

    const res = await createPayment(app, token, {
      quantity: 0,
      customer: { name: 'A', email: 'x', cpf: '123.456.789-00' },
    });

    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['quantity', 'customer.name', 'customer.email', 'customer.cpf']));
  });

  it('retorna 404 para evento inexistente e 409 quando não há ingressos', async () => {
    const { app, db } = buildApp();
    const { token } = await registerUser(app);

    expect((await createPayment(app, token, { eventId: 'evt_nao_existe' })).status).toBe(404);

    db.prepare('UPDATE events SET sold = capacity - 1 WHERE id = ?').run('evt_cinema_gramado');
    const res = await createPayment(app, token, { quantity: 2 });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/Restam apenas 1/);
  });

  it('reserva ingressos de pedidos pendentes', async () => {
    const { app, db } = buildApp();
    const { token } = await registerUser(app);
    db.prepare('UPDATE events SET sold = capacity - 2 WHERE id = ?').run('evt_cinema_gramado');

    expect((await createPayment(app, token, { quantity: 2 })).status).toBe(201);
    expect((await createPayment(app, token, { quantity: 1 })).status).toBe(409);
  });

  it('confirma pagamento via webhook simulado e atualiza estoque', async () => {
    const { app, db } = buildApp();
    const { token } = await registerUser(app);
    const created = await createPayment(app, token);
    const id = created.body.payment.id;

    const res = await request(app)
      .post(`/api/payments/${id}/simulate`)
      .set('Authorization', `Bearer ${token}`)
      .send({ outcome: 'PAID' });

    expect(res.status).toBe(200);
    expect(res.body.payment.status).toBe('PAID');
    expect(res.body.payment.paidAt).toBeTruthy();
    expect(res.body.payment.pix).toBeNull();
    expect(res.body.timeline.map((t: { source: string }) => t.source)).toEqual(['create', 'webhook']);

    const { sold } = db.prepare('SELECT sold FROM events WHERE id = ?').get('evt_cinema_gramado') as { sold: number };
    expect(sold).toBe(2);
  });

  it('marca pagamento recusado como FAILED', async () => {
    const { app } = buildApp();
    const { token } = await registerUser(app);
    const created = await createPayment(app, token);

    const res = await request(app)
      .post(`/api/payments/${created.body.payment.id}/simulate`)
      .set('Authorization', `Bearer ${token}`)
      .send({ outcome: 'FAILED' });

    expect(res.body.payment.status).toBe('FAILED');
    expect(res.body.payment.failureReason).toBeTruthy();
  });

  it('webhook com assinatura inválida é rejeitado', async () => {
    const { app } = buildApp();
    const raw = JSON.stringify({ out_trade_no: 'X', trade_status: 'SUCCESS', amount: '1.00' });

    const res = await request(app)
      .post('/api/webhooks/pagsmile')
      .set('Content-Type', 'application/json')
      .set('Pagsmile-Signature', buildSignatureHeader(raw, 'segredo-errado'))
      .send(raw);

    expect(res.status).toBe(401);
  });

  it('webhook ignora valor divergente e é idempotente', async () => {
    const { app } = buildApp();
    const { token } = await registerUser(app);
    const created = await createPayment(app, token);
    const { id, outTradeNo } = created.body.payment;

    const send = (amount: string) => {
      const raw = JSON.stringify({ out_trade_no: outTradeNo, trade_no: 'T', trade_status: 'SUCCESS', amount });
      return request(app)
        .post('/api/webhooks/pagsmile')
        .set('Content-Type', 'application/json')
        .set('Pagsmile-Signature', buildSignatureHeader(raw, 'mock-webhook-secret'))
        .send(raw);
    };

    const tampered = await send('1.00');
    expect(tampered.status).toBe(200);
    expect(tampered.text).toBe('success');

    let check = await request(app).get(`/api/payments/${id}?sync=false`).set('Authorization', `Bearer ${token}`);
    expect(check.body.payment.status).toBe('PENDING');

    await send('198.00');
    await send('198.00');
    check = await request(app).get(`/api/payments/${id}?sync=false`).set('Authorization', `Bearer ${token}`);
    expect(check.body.payment.status).toBe('PAID');
  });

  it('não regride status pago com webhook atrasado', async () => {
    const { app } = buildApp();
    const { token } = await registerUser(app);
    const created = await createPayment(app, token);
    const { id, outTradeNo } = created.body.payment;

    await request(app)
      .post(`/api/payments/${id}/simulate`)
      .set('Authorization', `Bearer ${token}`)
      .send({ outcome: 'PAID' });

    const raw = JSON.stringify({ out_trade_no: outTradeNo, trade_no: 'T', trade_status: 'EXPIRED', amount: '198.00' });
    await request(app)
      .post('/api/webhooks/pagsmile')
      .set('Content-Type', 'application/json')
      .set('Pagsmile-Signature', buildSignatureHeader(raw, 'mock-webhook-secret'))
      .send(raw);

    const check = await request(app).get(`/api/payments/${id}`).set('Authorization', `Bearer ${token}`);
    expect(check.body.payment.status).toBe('PAID');
  });

  it('um usuário não acessa pagamento de outro', async () => {
    const { app } = buildApp();
    const owner = await registerUser(app);
    const other = await registerUser(app);
    const created = await createPayment(app, owner.token);

    const res = await request(app)
      .get(`/api/payments/${created.body.payment.id}`)
      .set('Authorization', `Bearer ${other.token}`);
    expect(res.status).toBe(404);
  });

  it('lista histórico paginado com filtro e resumo', async () => {
    const { app } = buildApp();
    const { token } = await registerUser(app);
    const first = await createPayment(app, token, { quantity: 1 });
    await createPayment(app, token, { quantity: 1 });
    await request(app)
      .post(`/api/payments/${first.body.payment.id}/simulate`)
      .set('Authorization', `Bearer ${token}`)
      .send({ outcome: 'PAID' });

    const all = await request(app).get('/api/payments?pageSize=1').set('Authorization', `Bearer ${token}`);
    expect(all.body).toMatchObject({ total: 2, totalPages: 2, pageSize: 1 });
    expect(all.body.items).toHaveLength(1);

    const paid = await request(app).get('/api/payments?status=PAID').set('Authorization', `Bearer ${token}`);
    expect(paid.body.total).toBe(1);
    expect(paid.body.items[0].id).toBe(first.body.payment.id);
  });

  it('marca pedido como FAILED e responde 502 quando o gateway falha', async () => {
    const failing: PaymentGateway = {
      name: 'pagsmile',
      createPixCharge: async () => {
        throw new GatewayError('out_trade_no is duplicate');
      },
      getChargeStatus: async () => {
        throw new Error('não usado');
      },
      parseWebhook: () => {
        throw new Error('não usado');
      },
    };
    const { app, db } = buildApp(failing);
    const { token } = await registerUser(app);

    const res = await createPayment(app, token);
    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe('GATEWAY_ERROR');

    const row = db.prepare('SELECT status, failure_reason FROM orders').get() as {
      status: string;
      failure_reason: string;
    };
    expect(row).toEqual({ status: 'FAILED', failure_reason: 'out_trade_no is duplicate' });
  });

  it('sincroniza status consultando o gateway', async () => {
    const gateway = new MockGateway();
    const { app } = buildApp(gateway);
    const { token } = await registerUser(app);
    const created = await createPayment(app, token);

    gateway.simulate(created.body.payment.outTradeNo, 'SUCCESS');

    const res = await request(app)
      .get(`/api/payments/${created.body.payment.id}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res.body.payment.status).toBe('PAID');
    expect(res.body.timeline.at(-1).source).toBe('query');
  });
});
