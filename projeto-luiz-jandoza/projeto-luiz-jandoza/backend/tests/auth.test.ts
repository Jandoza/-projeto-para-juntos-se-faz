import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { buildApp } from './helpers';

describe('auth', () => {
  const { app } = buildApp();

  it('cadastra, faz login e retorna o usuário autenticado', async () => {
    const register = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Ana Souza', email: 'ANA@teste.com', password: 'senha1234' });
    expect(register.status).toBe(201);
    expect(register.body.user).toMatchObject({ name: 'Ana Souza', email: 'ana@teste.com' });
    expect(register.body.user.password_hash).toBeUndefined();

    const login = await request(app).post('/api/auth/login').send({ email: 'ana@teste.com', password: 'senha1234' });
    expect(login.status).toBe(200);

    const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`);
    expect(me.body.user.email).toBe('ana@teste.com');
  });

  it('impede e-mail duplicado', async () => {
    const payload = { name: 'Bruno Lima', email: 'bruno@teste.com', password: 'senha1234' };
    await request(app).post('/api/auth/register').send(payload);
    const res = await request(app).post('/api/auth/register').send(payload);
    expect(res.status).toBe(409);
  });

  it('valida senha fraca e e-mail inválido', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Carlos', email: 'nao-e-email', password: '123' });
    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d: { field: string }) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['email', 'password']));
  });

  it('não revela se o e-mail existe no login', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'ninguem@teste.com', password: 'qualquer1' });
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('E-mail ou senha incorretos');
  });

  it('rejeita token inválido', async () => {
    const res = await request(app).get('/api/auth/me').set('Authorization', 'Bearer abc.def.ghi');
    expect(res.status).toBe(401);
  });

  it('cria a conta de demonstração ao iniciar', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'demo@projetoluizjandoza.com', password: 'demo1234' });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Conta Demonstração');
  });

  it('responde 400 para JSON malformado', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_JSON');
  });
});
