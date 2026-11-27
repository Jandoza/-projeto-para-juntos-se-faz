import { useEffect, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { PaymentList, PaymentStatus } from '../api/types';
import { Alert, Spinner, StatusBadge } from '../components/ui';
import { formatDateTime, formatMoney } from '../utils/format';

const FILTERS: { value: PaymentStatus | undefined; label: string }[] = [
  { value: undefined, label: 'Todos' },
  { value: 'PAID', label: 'Pagos' },
  { value: 'PENDING', label: 'Pendentes' },
  { value: 'FAILED', label: 'Recusados' },
  { value: 'EXPIRED', label: 'Expirados' },
];

export function HistoryPage() {
  const [status, setStatus] = useState<PaymentStatus | undefined>();
  const [page, setPage] = useState(1);
  const [data, setData] = useState<PaymentList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    api
      .payments({ status, page })
      .then((res) => active && setData(res))
      .catch((err: ApiError) => active && setError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, [status, page]);

  const paid = data?.summary.find((s) => s.status === 'PAID');
  const totalOrders = data?.summary.reduce((acc, s) => acc + s.count, 0) ?? 0;

  return (
    <div className="container section">
      <h1 className="page-title">Meus pedidos</h1>

      {data && (
        <div className="stats">
          <div className="stat">
            <span className="stat__label">Pedidos</span>
            <span className="stat__value">{totalOrders}</span>
          </div>
          <div className="stat">
            <span className="stat__label">Pagos</span>
            <span className="stat__value">{paid?.count ?? 0}</span>
          </div>
          <div className="stat">
            <span className="stat__label">Total investido</span>
            <span className="stat__value">{formatMoney(paid?.amount ?? 0)}</span>
          </div>
        </div>
      )}

      <div className="chips" role="tablist" aria-label="Filtrar por status">
        {FILTERS.map((f) => (
          <button
            key={f.label}
            type="button"
            role="tab"
            aria-selected={status === f.value}
            className={`chip${status === f.value ? ' chip--active' : ''}`}
            onClick={() => {
              setStatus(f.value);
              setPage(1);
            }}
          >
            {f.label}
          </button>
        ))}
      </div>

      {error && <Alert title="Erro ao carregar pedidos">{error}</Alert>}
      {loading && !data && <Spinner />}

      {data && data.items.length === 0 && (
        <div className="empty">
          <p>{status ? 'Nenhum pedido com este status.' : 'Você ainda não comprou nenhum ingresso.'}</p>
          <Link to="/" className="btn btn--dark">
            Explorar eventos
          </Link>
        </div>
      )}

      {data && data.items.length > 0 && (
        <ul className={`orders${loading ? ' orders--loading' : ''}`}>
          {data.items.map((p) => (
            <li key={p.id}>
              <Link
                to={`/pagamentos/${p.id}`}
                className="order"
                style={{ '--accent': p.event.accent } as CSSProperties}
              >
                <span className="order__bar" aria-hidden="true" />
                <div className="order__main">
                  <strong>{p.event.title}</strong>
                  <span className="muted">
                    {p.quantity} ingresso(s) · {formatDateTime(p.createdAt)}
                  </span>
                </div>
                <div className="order__side">
                  <span className="order__amount">{formatMoney(p.amountCents)}</span>
                  <StatusBadge status={p.status} />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}

      {data && data.totalPages > 1 && (
        <nav className="pager" aria-label="Paginação">
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Anterior
          </button>
          <span>
            {data.page} de {data.totalPages}
          </span>
          <button
            type="button"
            className="btn btn--ghost btn--sm"
            disabled={page >= data.totalPages}
            onClick={() => setPage(page + 1)}
          >
            Próxima
          </button>
        </nav>
      )}
    </div>
  );
}
