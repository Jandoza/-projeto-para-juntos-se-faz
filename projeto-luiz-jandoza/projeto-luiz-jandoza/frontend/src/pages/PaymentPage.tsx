import { useEffect, useState, type CSSProperties } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { Payment, TimelineEntry } from '../api/types';
import { PaidPass } from '../components/PaidPass';
import { Alert, Spinner, StatusBadge } from '../components/ui';
import { useCountdown } from '../hooks/useCountdown';
import { usePayment } from '../hooks/usePayment';
import { formatDateTime, formatEventDate, formatMoney } from '../utils/format';

const SOURCE_LABEL: Record<string, string> = {
  create: 'Cobrança criada',
  query: 'Consulta ao gateway',
  webhook: 'Notificação do gateway',
  expiration: 'Prazo encerrado',
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="btn btn--dark btn--block"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2500);
        } catch {
          setCopied(false);
        }
      }}
    >
      {copied ? 'Código copiado ✓' : 'Copiar código PIX'}
    </button>
  );
}

function PixBox({ payment }: { payment: Payment }) {
  const countdown = useCountdown(payment.pix?.expiresAt);
  const pix = payment.pix;
  if (!pix) return null;

  return (
    <div className="pix">
      <div className="pix__qr">
        {pix.qrCodeImage ? (
          <img src={pix.qrCodeImage} alt="QR Code PIX para pagamento" width={240} height={240} />
        ) : (
          <div className="pix__noqr">QR Code indisponível. Use o código abaixo.</div>
        )}
      </div>
      <div className="pix__info">
        <p className="pix__step">
          <b>1.</b> Abra o app do seu banco e escolha <b>Pagar com PIX</b>.
        </p>
        <p className="pix__step">
          <b>2.</b> Escaneie o QR Code ou cole o código.
        </p>
        <p className="pix__step">
          <b>3.</b> Pronto. Esta tela atualiza sozinha quando o pagamento for confirmado.
        </p>
        {pix.code && (
          <>
            <textarea className="pix__code" readOnly value={pix.code} aria-label="Código PIX copia e cola" rows={3} />
            <CopyButton text={pix.code} />
          </>
        )}
        {pix.payUrl && (
          <a className="btn btn--ghost btn--block" href={pix.payUrl} target="_blank" rel="noreferrer noopener">
            Abrir checkout da Pagsmile
          </a>
        )}
        {countdown && (
          <p className={`pix__timer${countdown.remaining < 120000 ? ' pix__timer--late' : ''}`}>
            Expira em <span>{countdown.label}</span>
          </p>
        )}
      </div>
    </div>
  );
}

function Simulator({ id, onDone }: { id: string; onDone: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const run = async (outcome: 'PAID' | 'FAILED' | 'EXPIRED') => {
    setBusy(outcome);
    setError(null);
    try {
      await api.simulate(id, outcome);
      onDone();
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="simulator">
      <p>
        <b>Modo simulação.</b> O gateway está em modo <code>mock</code>. Escolha o que o pagador fez: o servidor gera um
        webhook assinado igual ao da Pagsmile.
      </p>
      {error && <Alert>{error}</Alert>}
      <div className="simulator__actions">
        <button type="button" className="btn btn--sm btn--success" disabled={!!busy} onClick={() => run('PAID')}>
          {busy === 'PAID' ? '…' : 'Pagou'}
        </button>
        <button type="button" className="btn btn--sm btn--ghost" disabled={!!busy} onClick={() => run('FAILED')}>
          {busy === 'FAILED' ? '…' : 'Recusado'}
        </button>
        <button type="button" className="btn btn--sm btn--ghost" disabled={!!busy} onClick={() => run('EXPIRED')}>
          {busy === 'EXPIRED' ? '…' : 'Expirou'}
        </button>
      </div>
    </div>
  );
}

function Timeline({ entries }: { entries: TimelineEntry[] }) {
  if (entries.length === 0) return null;
  return (
    <details className="timeline">
      <summary>Histórico da transação ({entries.length})</summary>
      <ol>
        {entries.map((t, i) => (
          <li key={i}>
            <span className="timeline__when">{formatDateTime(t.createdAt)}</span>
            <span>{SOURCE_LABEL[t.source] ?? t.source}</span>
            <code>{t.status}</code>
          </li>
        ))}
      </ol>
    </details>
  );
}

function Outcome({ payment }: { payment: Payment }) {
  switch (payment.status) {
    case 'PAID':
      return (
        <div className="outcome outcome--paid">
          <h2>Pagamento confirmado!</h2>
          <p>Enviamos os detalhes para {payment.customer.email}. Apresente o código na entrada.</p>
          <PaidPass payment={payment} />
        </div>
      );
    case 'FAILED':
      return (
        <div className="outcome outcome--failed">
          <div className="outcome__icon" aria-hidden="true">
            ×
          </div>
          <h2>Pagamento não aprovado</h2>
          <p>{payment.failureReason ?? 'O pagamento foi recusado.'} Nenhum valor foi cobrado.</p>
        </div>
      );
    case 'EXPIRED':
    case 'CANCELED':
      return (
        <div className="outcome outcome--muted">
          <div className="outcome__icon" aria-hidden="true">
            ⏱
          </div>
          <h2>{payment.status === 'EXPIRED' ? 'O PIX expirou' : 'Pagamento cancelado'}</h2>
          <p>Os ingressos voltaram para a venda. Você pode fazer um novo pedido quando quiser.</p>
        </div>
      );
    case 'REFUNDED':
      return (
        <div className="outcome outcome--muted">
          <h2>Pagamento reembolsado</h2>
          <p>O valor foi devolvido.</p>
        </div>
      );
    default:
      return null;
  }
}

export function PaymentPage() {
  const { id } = useParams();
  const { data, error, loading, reload } = usePayment(id);
  const [simulated, setSimulated] = useState(false);

  useEffect(() => {
    api
      .health()
      .then((h) => setSimulated(h.simulated))
      .catch(() => setSimulated(false));
  }, []);

  if (loading) return <Spinner label="Carregando pagamento" />;

  if (!data) {
    return (
      <div className="container section narrow">
        <Alert title="Não foi possível abrir este pagamento">
          {error?.message} <Link to="/pedidos">Ver meus pedidos</Link>
        </Alert>
      </div>
    );
  }

  const { payment, timeline } = data;
  const date = formatEventDate(payment.event.startsAt);
  const pending = payment.status === 'PENDING';

  return (
    <div className="container section narrow" style={{ '--accent': payment.event.accent } as CSSProperties}>
      <Link to="/pedidos" className="back">
        ← Meus pedidos
      </Link>

      <div className={`card payment receipt${payment.status === 'PAID' ? ' receipt--paid' : ''}`}>
        <div className="payment__head">
          <div>
            <p className="eyebrow">Pedido {payment.outTradeNo}</p>
            <h1 className="payment__title">{payment.event.title}</h1>
            <p className="muted">
              {date.full} · {payment.event.venue}
            </p>
          </div>
          <StatusBadge status={payment.status} />
        </div>

        {error && pending && (
          <Alert kind="info">Sem conexão com o servidor no momento. Vamos continuar tentando…</Alert>
        )}

        {pending ? <PixBox payment={payment} /> : <Outcome payment={payment} />}

        {pending && (
          <div className="payment__waiting" aria-live="polite">
            <span className="pulse" aria-hidden="true" /> Aguardando confirmação do banco
          </div>
        )}

        {pending && simulated && <Simulator id={payment.id} onDone={reload} />}

        <dl className="summary">
          <div style={{ '--i': 1 } as CSSProperties}>
            <dt>Ingressos</dt>
            <dd>
              {payment.quantity} × {formatMoney(payment.unitPriceCents)}
            </dd>
          </div>
          <div style={{ '--i': 2 } as CSSProperties}>
            <dt>Comprador</dt>
            <dd>
              {payment.customer.name} · {payment.customer.document}
            </dd>
          </div>
          <div style={{ '--i': 3 } as CSSProperties}>
            <dt>Gateway</dt>
            <dd>
              {payment.gateway} {payment.gatewayStatus && <code>{payment.gatewayStatus}</code>}
            </dd>
          </div>
          <div className="summary__total" style={{ '--i': 4 } as CSSProperties}>
            <dt>Total</dt>
            <dd>{formatMoney(payment.amountCents)}</dd>
          </div>
        </dl>

        <Timeline entries={timeline} />

        {!pending && (
          <div className="payment__actions">
            <Link to="/" className="btn btn--ghost">
              Ver outros eventos
            </Link>
            {payment.status !== 'PAID' && (
              <Link to={`/eventos/${payment.event.id}`} className="btn btn--accent">
                Tentar novamente
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
