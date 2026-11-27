import crypto from 'node:crypto';
import QRCode from 'qrcode';
import { notFound, unauthorized, badRequest } from '../../utils/errors';
import { centsToDecimalString, decimalStringToCents } from '../../utils/money';
import { buildSignatureHeader, verifySignature } from '../pagsmile/signature';
import { mapPagsmileStatus } from '../pagsmile/status-map';
import type {
  ChargeStatusResult,
  CreatePixChargeInput,
  PaymentGateway,
  PixCharge,
  WebhookNotification,
} from '../types';

interface MockCharge {
  tradeNo: string;
  outTradeNo: string;
  amountCents: number;
  status: string;
}

const MOCK_SECRET = 'mock-webhook-secret';

export class MockGateway implements PaymentGateway {
  readonly name = 'mock';
  private readonly charges = new Map<string, MockCharge>();

  async createPixCharge(input: CreatePixChargeInput): Promise<PixCharge> {
    const tradeNo = `MOCK${Date.now()}${crypto.randomInt(1000, 9999)}`;
    this.charges.set(input.outTradeNo, {
      tradeNo,
      outTradeNo: input.outTradeNo,
      amountCents: input.amountCents,
      status: 'PROCESSING',
    });

    const pixCode =
      `00020126580014br.gov.bcb.pix0136${crypto.randomUUID()}` +
      `5204000053039865406${centsToDecimalString(input.amountCents).padStart(6, '0')}` +
      `5802BR5912LUIZ JANDOZA6009SAO PAULO62070503***6304ABCD`;

    return {
      tradeNo,
      gatewayStatus: 'PROCESSING',
      status: 'PENDING',
      pixCode,
      qrCodeImage: await QRCode.toDataURL(pixCode, { margin: 1, width: 280 }),
      payUrl: null,
      raw: { simulated: true, trade_no: tradeNo },
    };
  }

  async getChargeStatus(ref: { outTradeNo: string }): Promise<ChargeStatusResult> {
    const charge = this.charges.get(ref.outTradeNo);
    if (!charge) {
      return { tradeNo: null, gatewayStatus: 'PROCESSING', status: 'PENDING', amountCents: null, raw: null };
    }
    return {
      tradeNo: charge.tradeNo,
      gatewayStatus: charge.status,
      status: mapPagsmileStatus(charge.status),
      amountCents: charge.amountCents,
      raw: { ...charge, simulated: true },
    };
  }

  parseWebhook(rawBody: string, headers: Record<string, string | string[] | undefined>): WebhookNotification {
    const header = headers['pagsmile-signature'];
    if (!verifySignature(rawBody, Array.isArray(header) ? header[0] : header, MOCK_SECRET)) {
      throw unauthorized('Assinatura do webhook inválida');
    }
    let payload: Record<string, string>;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      throw badRequest('Corpo do webhook não é um JSON válido');
    }
    return {
      outTradeNo: payload.out_trade_no,
      tradeNo: payload.trade_no,
      gatewayStatus: payload.trade_status,
      status: mapPagsmileStatus(payload.trade_status),
      amountCents: decimalStringToCents(payload.amount),
      raw: payload,
    };
  }

  simulate(outTradeNo: string, pagsmileStatus: 'SUCCESS' | 'REFUSED' | 'EXPIRED') {
    const charge = this.charges.get(outTradeNo);
    if (!charge) throw notFound('Cobrança não encontrada no simulador (o servidor foi reiniciado?)');
    charge.status = pagsmileStatus;

    const rawBody = JSON.stringify({
      trade_no: charge.tradeNo,
      out_trade_no: charge.outTradeNo,
      app_id: 'mock-app',
      trade_status: pagsmileStatus,
      amount: centsToDecimalString(charge.amountCents),
      method: 'PIX',
      currency: 'BRL',
      timestamp: String(Math.floor(Date.now() / 1000)),
    });
    return { rawBody, headers: { 'pagsmile-signature': buildSignatureHeader(rawBody, MOCK_SECRET) } };
  }
}
