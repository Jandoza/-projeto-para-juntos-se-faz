import { describe, expect, it, vi } from 'vitest';
import { PagsmileGateway } from '../src/gateways/pagsmile/pagsmile.gateway';
import { buildSignatureHeader } from '../src/gateways/pagsmile/signature';
import { mapPagsmileStatus } from '../src/gateways/pagsmile/status-map';
import { GatewayError } from '../src/utils/errors';

const config = {
  baseUrl: 'https://gateway-test.pagsmile.com',
  appId: 'app123',
  securityKey: 'key456',
  webhookSecret: 'secret789',
  timeoutMs: 1000,
};

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const chargeInput = {
  outTradeNo: 'AUR123',
  amountCents: 19800,
  subject: '2x Festival de Cinema de Gramado',
  buyerId: 'user-1',
  notifyUrl: 'https://api.exemplo.com/api/webhooks/pagsmile',
  customer: { name: 'Test User Name', email: 'test@pagsmile.com', cpf: '11032341882' },
};

describe('PagsmileGateway', () => {
  it('cria cobrança PIX em /trade/pay com Basic auth e payload correto', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      jsonResponse({
        code: '10000',
        msg: 'Success',
        trade_no: '2022010110293900083',
        out_trade_no: 'AUR123',
        trade_status: 'PROCESSING',
        qr_code: '00020126580014br.gov.bcb.pix...',
        qr_code_img: 'data:image/png;base64,AAA',
        pay_url: 'https://checkout.pagsmile.com/checkout?prepay_id=x',
      }),
    );
    const gateway = new PagsmileGateway(config, fetchMock);

    const charge = await gateway.createPixCharge(chargeInput);

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://gateway-test.pagsmile.com/trade/pay');
    expect(init.headers.Authorization).toBe(`Basic ${Buffer.from('app123:key456').toString('base64')}`);

    const body = JSON.parse(init.body);
    expect(body).toMatchObject({
      app_id: 'app123',
      method: 'PIX',
      out_trade_no: 'AUR123',
      order_amount: '198.00',
      order_currency: 'BRL',
      buyer_id: 'user-1',
      customer: { identify: { type: 'CPF', number: '11032341882' } },
    });
    expect(body.timestamp).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);

    expect(charge).toMatchObject({
      tradeNo: '2022010110293900083',
      status: 'PENDING',
      pixCode: '00020126580014br.gov.bcb.pix...',
      qrCodeImage: 'data:image/png;base64,AAA',
    });
  });

  it('converte erro de negócio da Pagsmile em GatewayError', async () => {
    const fetchMock = vi
      .fn()
      .mockImplementation(async () =>
        jsonResponse(
          {
            code: '40002',
            msg: 'Business Failed',
            sub_code: 'duplicate-out_trade_no',
            sub_msg: 'out_trade_no is duplicate',
          },
          400,
        ),
      );
    const gateway = new PagsmileGateway(config, fetchMock);

    await expect(gateway.createPixCharge(chargeInput)).rejects.toThrowError(GatewayError);
    await expect(gateway.createPixCharge(chargeInput)).rejects.toThrow('out_trade_no is duplicate');
  });

  it('trata falha de rede', async () => {
    const gateway = new PagsmileGateway(config, vi.fn().mockRejectedValue(new Error('ECONNREFUSED')));
    await expect(gateway.createPixCharge(chargeInput)).rejects.toThrow(/Não foi possível conectar/);
  });

  it('consulta status em /trade/query', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        jsonResponse({ code: '10000', msg: 'Success', trade_no: 'T1', trade_status: 'SUCCESS', order_amount: '198' }),
      );
    const gateway = new PagsmileGateway(config, fetchMock);

    const result = await gateway.getChargeStatus({ outTradeNo: 'AUR123', tradeNo: 'T1' });

    expect(fetchMock.mock.calls[0][0]).toBe('https://gateway-test.pagsmile.com/trade/query');
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toMatchObject({ out_trade_no: 'AUR123', trade_no: 'T1' });
    expect(result).toMatchObject({ status: 'PAID', amountCents: 19800, gatewayStatus: 'SUCCESS' });
  });

  it('valida a assinatura do webhook', () => {
    const gateway = new PagsmileGateway(config, vi.fn());
    const raw = JSON.stringify({ out_trade_no: 'AUR123', trade_no: 'T1', trade_status: 'SUCCESS', amount: '198.00' });

    const ok = gateway.parseWebhook(raw, { 'pagsmile-signature': buildSignatureHeader(raw, 'secret789') });
    expect(ok).toMatchObject({ outTradeNo: 'AUR123', status: 'PAID', amountCents: 19800 });

    expect(() => gateway.parseWebhook(raw, { 'pagsmile-signature': buildSignatureHeader(raw, 'errado') })).toThrow(
      /Assinatura/,
    );
    expect(() => gateway.parseWebhook(raw, {})).toThrow(/Assinatura/);
  });

  it('mapeia status da Pagsmile para status interno', () => {
    expect(mapPagsmileStatus('SUCCESS')).toBe('PAID');
    expect(mapPagsmileStatus('PROCESSING')).toBe('PENDING');
    expect(mapPagsmileStatus('REFUSED')).toBe('FAILED');
    expect(mapPagsmileStatus('EXPIRED')).toBe('EXPIRED');
    expect(mapPagsmileStatus('CANCEL')).toBe('CANCELED');
    expect(mapPagsmileStatus('REFUNDED')).toBe('REFUNDED');
    expect(mapPagsmileStatus('ALGO_NOVO')).toBe('PENDING');
  });
});
