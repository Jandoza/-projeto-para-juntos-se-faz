import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../auth/AuthContext';
import { AuthPage } from '../pages/AuthPage';

function renderPage(mode: 'login' | 'register') {
  return render(
    <MemoryRouter>
      <AuthProvider>
        <AuthPage mode={mode} />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('AuthPage', () => {
  it('mostra erros de validação sem chamar a API', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    renderPage('register');

    await userEvent.type(screen.getByLabelText('E-mail'), 'invalido');
    await userEvent.type(screen.getByLabelText('Senha'), 'abc');
    await userEvent.click(screen.getByRole('button', { name: 'Criar conta' }));

    expect(screen.getByText('Informe seu nome')).toBeInTheDocument();
    expect(screen.getByText('E-mail inválido')).toBeInTheDocument();
    expect(screen.getByText('Mínimo de 8 caracteres')).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('exibe a mensagem de erro retornada pela API', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ error: { code: 'UNAUTHORIZED', message: 'E-mail ou senha incorretos' } }), {
        status: 401,
      }),
    );
    renderPage('login');

    await userEvent.type(screen.getByLabelText('E-mail'), 'maria@teste.com');
    await userEvent.type(screen.getByLabelText('Senha'), 'errada123');
    await userEvent.click(screen.getByRole('button', { name: 'Entrar' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha incorretos');
  });

  it('entra com a conta de demonstração', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          token: 't',
          user: { id: '1', name: 'Conta Demonstração', email: 'demo@projetoluizjandoza.com', createdAt: '' },
        }),
        { status: 200 },
      ),
    );
    renderPage('login');

    await userEvent.click(screen.getByRole('button', { name: 'Entrar com a conta de demonstração' }));

    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain('/api/auth/login');
    expect(JSON.parse(String((init as RequestInit).body))).toEqual({
      email: 'demo@projetoluizjandoza.com',
      password: 'demo1234',
    });
  });
});
