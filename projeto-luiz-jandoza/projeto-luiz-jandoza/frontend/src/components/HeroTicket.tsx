import { useRef, type PointerEvent } from 'react';
import { Barcode } from './Barcode';

export function HeroTicket() {
  const ref = useRef<HTMLDivElement>(null);

  const handleMove = (e: PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || e.pointerType === 'touch') return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    el.style.setProperty('--ry', `${px * 14}deg`);
    el.style.setProperty('--rx', `${py * -14}deg`);
    el.style.setProperty('--gx', `${(px + 0.5) * 100}%`);
    el.style.setProperty('--gy', `${(py + 0.5) * 100}%`);
  };

  const reset = () => {
    ref.current?.style.setProperty('--rx', '0deg');
    ref.current?.style.setProperty('--ry', '0deg');
  };

  return (
    <div className="hero-ticket-stage" onPointerMove={handleMove} onPointerLeave={reset}>
      <div className="hero-ticket" ref={ref}>
        <div className="hero-ticket__main">
          <div className="hero-ticket__top">
            <span className="hero-ticket__brand">Luiz Jandoza</span>
            <span className="hero-ticket__tag">Admit one</span>
          </div>
          <p className="hero-ticket__title">
            Temporada
            <br />
            2027
          </p>
          <dl className="hero-ticket__grid">
            <div>
              <dt>Setor</dt>
              <dd>Pista</dd>
            </div>
            <div>
              <dt>Portão</dt>
              <dd>B</dd>
            </div>
            <div>
              <dt>Pagamento</dt>
              <dd>PIX</dd>
            </div>
          </dl>
        </div>
        <div className="hero-ticket__stub">
          <span className="hero-ticket__no">Nº 0001</span>
          <Barcode value="PLJ-2027-0001" height={56} />
        </div>
        <span className="hero-ticket__glare" aria-hidden="true" />
      </div>
    </div>
  );
}
