import { useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { EventItem } from '../api/types';
import { formatEventDate, formatMoney } from '../utils/format';

const TEAR_DURATION_MS = 420;

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export function EventCard({ event }: { event: EventItem }) {
  const navigate = useNavigate();
  const ref = useRef<HTMLAnchorElement>(null);
  const [torn, setTorn] = useState(false);

  const date = formatEventDate(event.startsAt);
  const soldOut = event.available === 0;
  const fewLeft = !soldOut && event.available <= 20;
  const href = `/eventos/${event.slug}`;

  const handleMove = (e: PointerEvent<HTMLAnchorElement>) => {
    const el = ref.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty('--ry', `${px * 8}deg`);
    el.style.setProperty('--rx', `${py * -8}deg`);
    el.style.setProperty('--gx', `${(px + 0.5) * 100}%`);
    el.style.setProperty('--gy', `${(py + 0.5) * 100}%`);
  };

  const resetTilt = () => {
    ref.current?.style.setProperty('--rx', '0deg');
    ref.current?.style.setProperty('--ry', '0deg');
  };

  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0 || prefersReducedMotion()) return;
    e.preventDefault();
    if (torn) return;
    setTorn(true);
    window.setTimeout(() => navigate(href), TEAR_DURATION_MS);
  };

  return (
    <Link
      ref={ref}
      to={href}
      onClick={handleClick}
      onPointerMove={handleMove}
      onPointerLeave={resetTilt}
      className={`ticket${soldOut ? ' ticket--soldout' : ''}${torn ? ' is-torn' : ''}`}
      style={{ '--accent': event.accent } as CSSProperties}
    >
      <div className="ticket__stub">
        <span className="ticket__month">{date.month}</span>
        <span className="ticket__day">{date.day}</span>
        <span className="ticket__weekday">{date.weekday}</span>
      </div>
      <div className="ticket__body">
        <span className="ticket__category">{event.category}</span>
        <h3 className="ticket__title">{event.title}</h3>
        <p className="ticket__place">
          {event.venue} · {event.city}
        </p>
        <div className="ticket__footer">
          <span className="ticket__price">{formatMoney(event.priceCents)}</span>
          {soldOut ? (
            <span className="tag tag--muted">Esgotado</span>
          ) : fewLeft ? (
            <span className="tag tag--warn">Últimos {event.available}</span>
          ) : (
            <span className="ticket__time">{date.time}</span>
          )}
        </div>
      </div>
      <span className="ticket__glare" aria-hidden="true" />
    </Link>
  );
}
