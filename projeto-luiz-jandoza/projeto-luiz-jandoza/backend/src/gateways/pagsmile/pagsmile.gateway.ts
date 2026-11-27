import { GatewayError, unauthorized, badRequest } from '../../utils/errors';
import { centsToDecimalString, decimalStringToCents } from '../../utils/money';
import { formatPagsmileTimestamp } from '../../utils/date';
import type {
  ChargeStatusResult,
  CreatePixChargeInput,
  PaymentGateway,
  PixCharge,
  WebhookNotification,
} from '../types';
import { mapPagsmileStatus } from './status-map';
import { verifySignature } from './signature';

export interface PagsmileConfig {
  baseUrl: string;
  appId: string;
  securityKey: string;

  webhookSecret: string;
  timeoutMs: number;
}

interface PagsmileResponse {
  code: string;
  msg: string;
  sub_code?: string;
  sub_msg?: string;
  trade_no?: string;
  out_trade_no?: string;
  trade_status?: string;
  order_amount?: string;
  qr_code?: string;
  qr_code_url?: string;
  qr_code_img?: string;
  pay_url?: string;
  web_url?: string;
  refuse_detail?: unknown;
  [key: string]: unknown;
}

const SUCCESS_CODE = '10000';

export class PagsmileGateway implements PaymentGateway {
  readonly name = 'pagsmile';

  constructor(
    private readonly config: PagsmileConfig,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  private get authHeader(): string {
    const token = Buffer.from(`${this.config.appId}:${this.config.securityKey}`).toString('base64');
    return `Basic ${token}`;
  }

  private async post(path: string, body: Record<string, unknown>): Promise<PagsmileResponse> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.config.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchFn(`${this.config.baseUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json; charset=UTF-8',
          Authorization: this.authHeader,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } catch (err) {
      const reason = (err as Error).name === 'AbortError' ? 'tempo limite excedido' : (err as Error).message;
      throw new GatewayError(`Não foi possível conectar à Pagsmile: ${reason}`);
    } finally {
      clearTimeout(timer);
    }

    let data: PagsmileResponse;
    try {
      data = (await response.json()) as PagsmileResponse;
    } catch {
      throw new GatewayError(`Resposta inválida da Pagsmile (HTTP ${response.status})`);
    }

    if (data.code !== SUCCESS_CODE) {
      throw new GatewayError(data.sub_msg || data.msg || 'Pagsmile recusou a requisição', {
        code: data.code,
        subCode: data.sub_code,
      });
    }
    return data;
  }

  async createPixCharge(input: CreatePixChargeInput): Promise<PixCharge> {
    const data = await this.post('/trade/pay', {
      app_id: this.config.appId,
      method: 'PIX',
      out_trade_no: input.outTradeNo,
      notify_url: input.notifyUrl,
      timestamp: formatPagsmileTimestamp(),
      subject: input.subject.slice(0, 128),
      content: input.description?.slice(0, 255),
      order_amount: centsToDecimalString(input.amountCents),
      order_currency: 'BRL',
      buyer_id: input.buyerId,
      customer: {
        name: input.customer.name,
        email: input.customer.email,
        identify: { type: 'CPF', number: input.customer.cpf },
      },
    });

    if (!data.trade_no) throw new GatewayError('Pagsmile não retornou o trade_no da transação');

    return {
      tradeNo: data.trade_no,
      gatewayStatus: data.trade_status ?? 'PROCESSING',
      status: mapPagsmileStatus(data.trade_status ?? 'PROCESSING'),
      pixCode: data.qr_code ?? null,
      qrCodeImage: data.qr_code_img || data.qr_code_url || null,
      payUrl: data.pay_url || data.web_url || null,
      raw: data,
    };
  }

  async getChargeStatus(ref: { outTradeNo: string; tradeNo?: string | null }): Promise<ChargeStatusResult> {
    const data = await this.post('/trade/query', {
      app_id: this.config.appId,
      timestamp: formatPagsmileTimestamp(),
      out_trade_no: ref.outTradeNo,
      ...(ref.tradeNo ? { trade_no: ref.tradeNo } : {}),
    });

    return {
      tradeNo: data.trade_no ?? null,
      gatewayStatus: data.trade_status ?? 'UNKNOWN',
      status: mapPagsmileStatus(data.trade_status),
      amountCents: data.order_amount ? decimalStringToCents(data.order_amount) : null,
      failureReason: data.refuse_detail ? JSON.stringify(data.refuse_detail) : null,
      raw: data,
    };
  }

  parseWebhook(rawBody: string, headers: Record<string, string | string[] | undefined>): WebhookNotification {
    const header = headers['pagsmile-signature'];
    const signature = Array.isArray(header) ? header[0] : header;

    if (!verifySignature(rawBody, signature, this.config.webhookSecret)) {
      throw unauthorized('Assinatura do webhook inválida');
    }

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      throw badRequest('Corpo do webhook não é um JSON válido');
    }

    const outTradeNo = String(payload.out_trade_no ?? '');
    const tradeStatus = String(payload.trade_status ?? '');
    if (!outTradeNo || !tradeStatus) throw badRequest('Webhook sem out_trade_no ou trade_status');

    return {
      outTradeNo,
      tradeNo: String(payload.trade_no ?? ''),
      gatewayStatus: tradeStatus,
      status: mapPagsmileStatus(tradeStatus),
      amountCents: decimalStringToCents(String(payload.amount ?? '0')),
      raw: payload,
    };
  }
}
