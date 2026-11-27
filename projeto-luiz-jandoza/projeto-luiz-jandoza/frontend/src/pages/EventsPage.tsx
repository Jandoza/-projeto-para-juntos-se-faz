import { useEffect, useMemo, useState } from 'react';
import { ApiError, api } from '../api/client';
import type { EventItem } from '../api/types';
import { EventCard } from '../components/EventCard';
import { Alert, Spinner } from '../components/ui';

export function EventsPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('Todos');

  const load = () => {
    setLoading(true);
    setError(null);
    api
      .events()
      .then(({ events }) => setEvents(events))
      .catch((err: ApiError) => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const categories = useMemo(() => ['Todos', ...new Set(events.map((e) => e.category))], [events]);
  const visible = category === 'Todos' ? events : events.filter((e) => e.category === category);

  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">Temporada 2027</p>
          <h1 className="hero__title">
            Escolha o rolê.
            <br />
            <span>Pague no PIX</span> em segundos.
          </h1>
          <p className="hero__lead">
            Os maiores festivais do Brasil: música, cultura, cinema e gastronomia. O QR Code sai na hora e a confirmação chega sozinha.
          </p>
        </div>
      </section>

      <section className="container section">
        {categories.length > 1 && (
          <div className="chips" role="tablist" aria-label="Filtrar por categoria">
            {categories.map((c) => (
              <button
                key={c}
                type="button"
                role="tab"
                aria-selected={category === c}
                className={`chip${category === c ? ' chip--active' : ''}`}
                onClick={() => setCategory(c)}
              >
                {c}
              </button>
            ))}
          </div>
        )}

        {loading && <Spinner label="Carregando eventos" />}
        {error && (
          <Alert
            title="Não conseguimos carregar os eventos"
            action={
              <button type="button" className="btn btn--ghost btn--sm" onClick={load}>
                Tentar de novo
              </button>
            }
          >
            {error}
          </Alert>
        )}
        {!loading && !error && (
          <div className="grid">
            {visible.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </div>
        )}
      </section>
    </>
  );
}
