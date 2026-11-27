import { describe, expect, it } from 'vitest';
import {
  buildSignatureHeader,
  computeSignature,
  parseSignatureHeader,
  verifySignature,
} from '../src/gateways/pagsmile/signature';

const secret = 'segredo-do-painel';
const body = '{"out_trade_no":"AUR1","trade_status":"SUCCESS","amount":"99.00"}';

describe('assinatura do webhook Pagsmile', () => {
  it('lê o header no formato t=...,v2=...', () => {
    expect(parseSignatureHeader('t=1577808000,v2=ABCDEF')).toEqual({ timestamp: 1577808000, signature: 'abcdef' });
    expect(parseSignatureHeader('v2=abc')).toBeNull();
    expect(parseSignatureHeader(undefined)).toBeNull();
  });

  it('gera HMAC-SHA256 em hexadecimal minúsculo', () => {
    expect(computeSignature(body, secret)).toMatch(/^[0-9a-f]{64}$/);
  });

  it('aceita assinatura correta dentro da tolerância', () => {
    const now = 1_700_000_000;
    const header = buildSignatureHeader(body, secret, now);
    expect(verifySignature(body, header, secret, { now: now + 60 })).toBe(true);
  });

  it('rejeita corpo alterado, segredo errado e timestamp antigo', () => {
    const now = 1_700_000_000;
    const header = buildSignatureHeader(body, secret, now);
    expect(verifySignature(body.replace('99.00', '1.00'), header, secret, { now })).toBe(false);
    expect(verifySignature(body, header, 'outro-segredo', { now })).toBe(false);
    expect(verifySignature(body, header, secret, { now: now + 3600 })).toBe(false);
    expect(verifySignature(body, 't=1,v2=zz', secret, { now })).toBe(false);
  });
});
