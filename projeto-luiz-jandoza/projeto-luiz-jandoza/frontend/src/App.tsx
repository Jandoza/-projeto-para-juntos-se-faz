import { Link, Route, Routes } from 'react-router-dom';
import { Header } from './components/Header';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthPage } from './pages/AuthPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { EventsPage } from './pages/EventsPage';
import { HistoryPage } from './pages/HistoryPage';
import { PaymentPage } from './pages/PaymentPage';

function NotFound() {
  return (
    <div className="container section empty">
      <h1 className="page-title">Página não encontrada</h1>
      <Link to="/" className="btn btn--dark">
        Voltar para os eventos
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<EventsPage />} />
          <Route path="/eventos/:slug" element={<CheckoutPage />} />
          <Route path="/entrar" element={<AuthPage mode="login" />} />
          <Route path="/cadastro" element={<AuthPage mode="register" />} />
          <Route
            path="/pagamentos/:id"
            element={
              <ProtectedRoute>
                <PaymentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/pedidos"
            element={
              <ProtectedRoute>
                <HistoryPage />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <footer className="footer">
        <div className="container">
          Projeto Luiz Jandoza · projeto de demonstração: festivais reais usados como exemplo, com datas e preços
          fictícios · PIX via Pagsmile em ambiente sandbox
        </div>
      </footer>
    </>
  );
}
