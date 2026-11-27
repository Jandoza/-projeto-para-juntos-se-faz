import { useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ApiError, api } from '../api/client';
import type { EventItem } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { Alert, Field, Spinner } from '../components/ui';
import { isValidCpf, maskCpf, onlyDigits } from '../utils/cpf';
import { formatEventDate, formatMoney } from '../utils/format';

type Errors = Partial<Record<'quantity' | 'name' | 'email' | 'cpf', string>>;

const MAX_PER_ORDER = 10;

function validate(form: { name: string; email: string; cpf: string }, quantity: number, available: number): Errors {
  const errors: Errors = {};
  if (form.name.trim().length < 3) errors.name = 'Informe o nome completo';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'E-mail inválido';
  if (!isValidCpf(form.cpf)) errors.cpf = 'CPF inválido';
  if (quantity < 1) errors.quantity = 'Escolha ao menos 1 ingresso';
  else if (quantity > available) errors.quantity = `Restam apenas ${available} ingresso(s)`;
  return errors;
}

export function CheckoutPage() {
  const { slug = '' } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();

  const [event, setEvent] = useState<EventItem | null>(null);
  const [loadError, setLoadError] = useState<ApiError | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [form, setForm] = useState({ name: '', email: '', cpf: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api
      .event(slug)
      .then(({ event }) => setEvent(event))
      .catch((err: ApiError) => setLoadError(err));
  }, [slug]);

  useEffect(() => {
    if (user) setForm((f) => ({ ...f, name: f.name || user.name, email: f.email || user.email }));
  }, [user]);

  if (loadError) {
    return (
      <div className="container section narrow">
        <Alert title={loadError.status === 404 ? 'Evento não encontrado' : 'Erro ao carregar evento'}>
          {loadError.status === 404 ? 'Talvez o link esteja errado.' : loadError.message}{' '}
          <Link to="/">Ver todos os eventos</Link>
        </Alert>
      </div>
    );
  }
  if (!event) return <Spinner label="Carregando evento" />;

  const date = formatEventDate(event.startsAt);
  const maxQty = Math.min(MAX_PER_ORDER, event.available);
  const soldOut = event.available === 0;

  const update = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: key === 'cpf' ? maskCpf(value) : value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!event) return;
    if (!user) {
      navigate('/entrar', { state: { from: `/eventos/${event.slug}` } });
      return;
    }

    const found = validate(form, quantity, event.available);
    setErrors(found);
    setSubmitError(null);
    if (Object.keys(found).length > 0) return;

    setSubmitting(true);
    try {
      const { payment } = await api.createPayment({
        eventId: event.id,
        quantity,
        customer: { name: form.name.trim(), email: form.email.trim(), cpf: onlyDigits(form.cpf) },
      });
      navigate(`/pagamentos/${payment.id}`);
    } catch (err) {
      const apiErr = err as ApiError;
      const fieldErrors: Errors = {};
      for (const f of apiErr.fields ?? []) {
        const key = f.field.replace('customer.', '') as keyof Errors;
        fieldErrors[key] = f.message;
      }
      setErrors(fieldErrors);
      setSubmitError(
        apiErr.code === 'GATEWAY_ERROR'
          ? `O provedor de pagamento não respondeu como esperado: ${apiErr.message}`
          : apiErr.message,
      );
      if (apiErr.status === 409) api.event(slug).then(({ event }) => setEvent(event));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="container section checkout" style={{ '--accent': event.accent } as CSSProperties}>
      <Link to="/" className="back">
        ← Eventos
      </Link>

      <div className="checkout__layout">
        <article className="event-detail">
          <span className="ticket__category">{event.category}</span>
          <h1 className="event-detail__title">{event.title}</h1>
          <p className="event-detail__desc">{event.description}</p>
          <dl className="facts">
            <div>
              <dt>Quando</dt>
              <dd>{date.full}</dd>
            </div>
            <div>
              <dt>Onde</dt>
              <dd>
                {event.venue}
                <br />
                {event.city}
              </dd>
            </div>
            <div>
              <dt>Disponíveis</dt>
              <dd>{soldOut ? 'Esgotado' : `${event.available} ingressos`}</dd>
            </div>
          </dl>
        </article>

        <form className="card checkout__form" onSubmit={handleSubmit} noValidate>
          <h2 className="card__title">Seu pedido</h2>

          {submitError && <Alert>{submitError}</Alert>}
          {!user && (
            <Alert kind="info">
              Você vai precisar{' '}
              <Link to="/entrar" state={{ from: `/eventos/${event.slug}` }}>
                entrar
              </Link>{' '}
              para finalizar a compra.
            </Alert>
          )}

          <Field label="Quantidade" htmlFor="quantity" error={errors.quantity}>
            <div className="stepper">
              <button
                type="button"
                aria-label="Diminuir quantidade"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1 || soldOut}
              >
                −
              </button>
              <output id="quantity" aria-live="polite">
                {quantity}
              </output>
              <button
                type="button"
                aria-label="Aumentar quantidade"
                onClick={() => setQuantity((q) => Math.min(maxQty, q + 1))}
                disabled={quantity >= maxQty || soldOut}
              >
                +
              </button>
              <span className="stepper__unit">× {formatMoney(event.priceCents)}</span>
            </div>
          </Field>

          <Field label="Nome completo" htmlFor="name" error={errors.name}>
            <input
              id="name"
              autoComplete="name"
              value={form.name}
              onChange={(e) => update('name', e.target.value)}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'name-error' : undefined}
            />
          </Field>

          <Field label="E-mail" htmlFor="email" error={errors.email} hint="Enviamos a confirmação para cá">
            <input
              id="email"
              type="email"
              autoComplete="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'email-error' : undefined}
            />
          </Field>

          <Field label="CPF" htmlFor="cpf" error={errors.cpf} hint="Exigido pelo PIX. Guardamos só parte dele.">
            <input
              id="cpf"
              inputMode="numeric"
              placeholder="000.000.000-00"
              value={form.cpf}
              onChange={(e) => update('cpf', e.target.value)}
              aria-invalid={Boolean(errors.cpf)}
              aria-describedby={errors.cpf ? 'cpf-error' : undefined}
            />
          </Field>

          <div className="total">
            <span>Total</span>
            <strong>{formatMoney(event.priceCents * quantity)}</strong>
          </div>

          <button type="submit" className="btn btn--accent btn--block" disabled={submitting || soldOut}>
            {soldOut ? 'Esgotado' : submitting ? 'Gerando PIX…' : 'Pagar com PIX'}
          </button>
        </form>
      </div>
    </div>
  );
}
