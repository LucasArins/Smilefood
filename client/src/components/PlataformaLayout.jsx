import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import Logo from './Logo.jsx';
import { lerSessaoAdmin, salvarSessaoAdmin, salvarSessao } from '../api.js';

const MENU = [
  { para: '/admin', rotulo: 'Visão geral', icone: '📈', fim: true },
  { para: '/admin/marmitarias', rotulo: 'Marmitarias', icone: '🏪' },
  { para: '/admin/pedidos', rotulo: 'Pedidos', icone: '🧾' },
  { para: '/admin/clientes', rotulo: 'Clientes', icone: '👥' },
  { para: '/admin/administradores', rotulo: 'Admins', icone: '🔑' },
];

// Área do administrador da plataforma SmileFood
export default function PlataformaLayout() {
  const sessao = lerSessaoAdmin();
  const navegar = useNavigate();
  if (!sessao?.token) return <Navigate to="/entrar" replace />;

  const sair = () => {
    salvarSessaoAdmin(null);
    salvarSessao(null);
    navegar('/entrar');
  };

  return (
    <div className="admin plataforma">
      <aside className="admin-lateral">
        <Logo />
        <p className="admin-loja">Administração</p>
        <nav className="admin-menu" aria-label="Menu do administrador">
          {MENU.map((m) => (
            <NavLink key={m.para} to={m.para} end={m.fim} className="admin-link">
              <span aria-hidden="true">{m.icone}</span>
              <span>{m.rotulo}</span>
            </NavLink>
          ))}
        </nav>
        <div className="admin-rodape">
          <span>{sessao.admin?.nome}</span>
          <button className="btn-link" onClick={sair}>
            Sair
          </button>
        </div>
      </aside>
      <main className="admin-conteudo">
        <Outlet />
      </main>
      <nav className="admin-abas" aria-label="Menu do administrador">
        {MENU.map((m) => (
          <NavLink key={m.para} to={m.para} end={m.fim} className="admin-aba">
            <span aria-hidden="true">{m.icone}</span>
            <span>{m.rotulo}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
