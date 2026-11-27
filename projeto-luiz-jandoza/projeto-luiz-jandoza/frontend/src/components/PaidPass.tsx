import { useState, type KeyboardEvent } from 'react';
import type { Payment } from '../api/types';
import { formatDateTime, formatEventDate, formatMoney } from '../utils/format';
import { Barcode } from './Barcode';

export function PaidPass({ payment }: { payment: Payment }) {
  const [flipped, setFlipped] = useState(false);
  const date = formatEventDate(payment.event.startsAt);
  const admit = payment.quantity > 1 ? String(payment.quantity) : 'one';

  const toggle = () => setFlipped((v) => !v);
  const handleKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      toggle();
    }
  };

  return (
    <div className="pass-wrap">
      <span className="stamp" aria-hidden="true">
        Pago
      </span>
      <div
        className={`pass-flip${flipped ? ' is-flipped' : ''}`}
        role="button"
        tabIndex={0}
        aria-pressed={flipped}
        aria-label={flipped ? 'Ver frente do ingresso' : 'Ver verso do ingresso'}
        onClick={toggle}
        onKeyDown={handleKey}
      >
        <div className="pass pass--front" aria-hidden={flipped}>
          <div className="pass__main">
            <span className="pass__label">Admit {admit}</span>
            <strong className="pass__title">{payment.event.title}</strong>
            <span className="pass__meta">
              {date.day} {date.month} · {date.time} · {payment.event.venue}
            </span>
            <span className="pass__holder">{payment.customer.name}</span>
          </div>
          <div className="pass__stub">
            <Barcode value={payment.outTradeNo} height={64} />
            <span className="pass__code">{payment.outTradeNo.slice(-10)}</span>
          </div>
        </div>

        <div className="pass pass--back" aria-hidden={!flipped}>
          <dl className="pass__details">
            <div>
              <dt>Pedido</dt>
              <dd>{payment.outTradeNo}</dd>
            </div>
            <div>
              <dt>Pago em</dt>
              <dd>{payment.paidAt ? formatDateTime(payment.paidAt) : '—'}</dd>
            </div>
            <div>
              <dt>Valor</dt>
              <dd>
                {formatMoney(payment.amountCents)} · {payment.method}
              </dd>
            </div>
            <div>
              <dt>Local</dt>
              <dd>
                {payment.event.venue}, {payment.event.city}
              </dd>
            </div>
          </dl>
          <p className="pass__terms">
            Válido para {payment.quantity} pessoa(s). Documento com foto na entrada. Não transferível.
          </p>
        </div>
      </div>
      <p className="pass__hint">Toque no ingresso para ver o verso</p>
    </div>
  );
}
