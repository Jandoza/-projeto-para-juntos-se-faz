import { useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import type { ApiError } from '../api/client';
import { useAuth } from '../auth/AuthContext';
import { HeroTicket } from '../components/HeroTicket';
import { Alert, Field } from '../components/ui';

type Mode = 'login' | 'register';
type Errors = Partial<Record<'name' | 'email' | 'password', string>>;

function validate(mode: Mode, form: { name: string; email: string; password: string }): Errors {
  const errors: Errors = {};
  if (mode === 'register' && form.name.trim().length < 3) errors.name = 'Informe seu nome';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'E-mail inválido';
  if (mode === 'register') {
    if (form.password.length < 8) errors.password = 'Mínimo de 8 caracteres';
    else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) errors.password = 'Use letras e números';
  } else if (!form.password) {
    errors.password = 'Informe a senha';
  }
  return errors;
}

function passwordStrength(password: string) {
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Za-z]/.test(password) && /\d/.test(password)) score++;
  if (password.length >= 12 || /[^A-Za-z0-9]/.test(password)) score++;
  return score;
}

const STRENGTH_LABEL = ['Fraca', 'Fraca', 'Boa', 'Forte'];

const DEMO_ACCOUNT = { email: 'demo@projetoluizjandoza.com', password: 'demo1234' };

export function AuthPage({ mode }: { mode: Mode }) {
  const { user, login, register } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from ?? '/';

  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const isRegister = mode === 'register';
  const strength = passwordStrength(form.password);

  const update = (key: keyof typeof form, value: string) => {
    setForm((f) => ({ ...f, [key]: value }));
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }));
  };

  async function enterDemo() {
    setErrors({});
    setError(null);
    setSubmitting(true);
    try {
      await login(DEMO_ACCOUNT.email, DEMO_ACCOUNT.password);
      navigate(from, { replace: true });
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const found = validate(mode, form);
    setErrors(found);
    setError(null);
    if (Object.keys(found).length) return;

    setSubmitting(true);
    try {
      if (isRegister) await register(form.name.trim(), form.email.trim(), form.password);
      else await login(form.email.trim(), form.password);
      navigate(from, { replace: true });
    } catch (err) {
      const apiErr = err as ApiError;
      const fieldErrors: Errors = {};
      for (const f of apiErr.fields ?? []) fieldErrors[f.field as keyof Errors] = f.message;
      setErrors(fieldErrors);
      setError(apiErr.message);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="auth">
      <aside className="auth__showcase">
        <div className="auth__showcase-inner">
          <p className="eyebrow eyebrow--light">Projeto Luiz Jandoza</p>
          <h2 className="auth__headline">
            Seu lugar na fila
            <br />
            <span>já está guardado.</span>
          </h2>
          <HeroTicket />
          <ul className="auth__perks">
            <li>QR Code PIX na hora</li>
            <li>Confirmação automática</li>
            <li>Todos os pedidos num lugar só</li>
          </ul>
        </div>
      </aside>

      <section className="auth__panel">
        <form className="auth__form" onSubmit={handleSubmit} noValidate>
          <nav className="auth__tabs" aria-label="Acesso">
            <Link
              to="/entrar"
              state={location.state}
              className={!isRegister ? 'is-active' : undefined}
              aria-current={!isRegister ? 'page' : undefined}
            >
              Já tenho conta
            </Link>
            <Link
              to="/cadastro"
              state={location.state}
              className={isRegister ? 'is-active' : undefined}
              aria-current={isRegister ? 'page' : undefined}
            >
              Sou novo aqui
            </Link>
          </nav>

          <div>
            <h1 className="auth__title">{isRegister ? 'Crie sua conta' : 'Bem-vindo de volta'}</h1>
            <p className="muted">
              {isRegister
                ? 'Leva menos de um minuto e você já sai com o ingresso.'
                : 'Entre para comprar e acompanhar seus pedidos.'}
            </p>
          </div>

          {error && <Alert>{error}</Alert>}

          {isRegister && (
            <Field label="Nome" htmlFor="name" error={errors.name}>
              <input
                id="name"
                autoComplete="name"
                placeholder="Como está no documento"
                value={form.name}
                onChange={(e) => update('name', e.target.value)}
              />
            </Field>
          )}

          <Field label="E-mail" htmlFor="email" error={errors.email}>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="voce@email.com"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
            />
          </Field>

          <Field label="Senha" htmlFor="password" error={errors.password}>
            <div className="password">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                value={form.password}
                onChange={(e) => update('password', e.target.value)}
              />
              <button
                type="button"
                className="password__toggle"
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                aria-pressed={showPassword}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
          </Field>

          {isRegister && form.password && (
            <div className={`strength strength--${strength}`} aria-live="polite">
              <span className="strength__bars" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
              <span>Senha {STRENGTH_LABEL[strength].toLowerCase()}</span>
            </div>
          )}

          <button type="submit" className="btn btn--accent btn--block btn--lg" disabled={submitting}>
            {submitting ? 'Aguarde…' : isRegister ? 'Criar conta' : 'Entrar'}
          </button>

          <div className="demo">
            <div>
              <strong>Quer só testar?</strong>
              <span>
                E-mail <code>{DEMO_ACCOUNT.email}</code> · senha <code>{DEMO_ACCOUNT.password}</code>
              </span>
            </div>
            <button type="button" className="btn btn--ghost btn--block" onClick={enterDemo} disabled={submitting}>
              Entrar com a conta de demonstração
            </button>
          </div>

          <p className="auth__legal">
            Pagamentos processados pela Pagsmile em ambiente de testes. Nenhum valor real é cobrado.
          </p>
        </form>
      </section>
    </div>
  );
}
