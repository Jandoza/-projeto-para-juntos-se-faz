import crypto from 'node:crypto';

export interface ParsedSignature {
  timestamp: number;
  signature: string;
}

export function parseSignatureHeader(header: string | undefined | null): ParsedSignature | null {
  if (!header) return null;
  let timestamp: number | null = null;
  let signature: string | null = null;

  for (const part of header.split(',')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (key === 't') timestamp = Number(value);
    if (key === 'v2') signature = value.toLowerCase();
  }

  if (!timestamp || !Number.isFinite(timestamp) || !signature) return null;
  return { timestamp, signature };
}

export function computeSignature(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

export function verifySignature(
  rawBody: string,
  header: string | undefined | null,
  secret: string,
  options: { toleranceSeconds?: number; now?: number } = {},
): boolean {
  const parsed = parseSignatureHeader(header);
  if (!parsed) return false;

  const expected = Buffer.from(computeSignature(rawBody, secret), 'hex');
  const received = Buffer.from(parsed.signature, 'hex');

  if (expected.length !== received.length || !crypto.timingSafeEqual(expected, received)) {
    return false;
  }

  const tolerance = options.toleranceSeconds ?? 300;
  const now = options.now ?? Math.floor(Date.now() / 1000);
  return Math.abs(now - parsed.timestamp) <= tolerance;
}

export function buildSignatureHeader(rawBody: string, secret: string, timestamp = Math.floor(Date.now() / 1000)) {
  return `t=${timestamp},v2=${computeSignature(rawBody, secret)}`;
}
