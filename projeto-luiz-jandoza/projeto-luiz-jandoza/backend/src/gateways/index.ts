import type { Env } from '../config/env';
import { MockGateway } from './mock/mock.gateway';
import { PagsmileGateway } from './pagsmile/pagsmile.gateway';
import type { PaymentGateway } from './types';

export function createGateway(env: Env): PaymentGateway {
  if (env.PAYMENT_GATEWAY === 'pagsmile') {
    return new PagsmileGateway({
      baseUrl: env.PAGSMILE_BASE_URL,
      appId: env.PAGSMILE_APP_ID!,
      securityKey: env.PAGSMILE_SECURITY_KEY!,

      webhookSecret: env.PAGSMILE_WEBHOOK_SECRET || env.PAGSMILE_SECURITY_KEY!,
      timeoutMs: env.PAGSMILE_TIMEOUT_MS,
    });
  }
  return new MockGateway();
}

export type { PaymentGateway } from './types';
