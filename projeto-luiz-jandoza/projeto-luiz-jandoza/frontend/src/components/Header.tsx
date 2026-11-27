import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';

export function Header() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <header className="header">
      <div className="container header__inner">
        <Link to="/" className="brand" aria-label="Projeto Luiz Jandoza, página inicial">
          <span className="brand__mark" aria-hidden="true" />
          <span className="brand__name">
            <span className="brand__pre">Projeto</span> Luiz Jandoza
          </span>
        </Link>

        <nav className="nav">
          <NavLink to="/" end>
            Eventos
          </NavLink>
          {user && <NavLink to="/pedidos">Meus pedidos</NavLink>}
          {user ? (
            <div className="nav__user">
              <span className="nav__name" title={user.email}>
                {user.name.split(' ')[0]}
              </span>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => {
                  logout();
                  navigate('/');
                }}
              >
                Sair
              </button>
            </div>
          ) : (
            <Link to="/entrar" className="btn btn--dark btn--sm">
              Entrar
            </Link>
          )}
        </nav>
      </div>
    </header>
  );
}
