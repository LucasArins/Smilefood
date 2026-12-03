import { NavLink, Navigate, Outlet, useNavigate } from 'react-router-dom';
import Logo from './Logo.jsx';
import { lerSessao, salvarSessao, lerSessaoAdmin } from '../api.js';

const MENU = [
  { para: '/painel', rotulo: 'Pedidos', icone: '🔔' },
  { para: '/cardapio-do-dia', rotulo: 'Cardápio do dia', icone: '📅' },
  { para: '/cardapio', rotulo: 'Itens', icone: '🍱' },
  { para: '/relatorios', rotulo: 'Relatórios', icone: '📊' },
  { para: '/configuracoes', rotulo: 'Ajustes', icone: '⚙️' },
];

export default function AdminLayout() {
  const sessao = lerSessao();
  const navegar = useNavigate();
  if (!sessao?.token) return <Navigate to="/entrar" replace />;

  const comoAdmin = !!sessao.usuario?.admin_nome && !!lerSessaoAdmin();

  const sair = () => {
    salvarSessao(null);
    navegar(comoAdmin ? '/admin/marmitarias' : '/entrar');
  };

  return (
    <div className={`admin ${comoAdmin ? 'com-faixa' : ''}`}>
      {comoAdmin && (
        <div className="faixa-admin" role="status">
          <span>
            Modo administrador: você está no painel da <b>{sessao.usuario.nome_estabelecimento}</b>
          </span>
          <button className="btn btn-mini btn-claro" onClick={sair}>
            Voltar ao admin
          </button>
        </div>
      )}
      <aside className="admin-lateral">
        <Logo />
        <p className="admin-loja">{sessao.usuario?.nome_estabelecimento}</p>
        <nav className="admin-menu" aria-label="Menu principal">
          {MENU.map((m) => (
            <NavLink key={m.para} to={m.para} className="admin-link">
              <span aria-hidden="true">{m.icone}</span>
              <span>{m.rotulo}</span>
            </NavLink>
          ))}
        </nav>
        <div className="admin-rodape">
          <span>{sessao.usuario?.nome}</span>
          <button className="btn-link" onClick={sair}>
            {comoAdmin ? 'Voltar ao admin' : 'Sair'}
          </button>
        </div>
      </aside>
      <main className="admin-conteudo">
        <Outlet />
      </main>
      <nav className="admin-abas" aria-label="Menu principal">
        {MENU.map((m) => (
          <NavLink key={m.para} to={m.para} className="admin-aba">
            <span aria-hidden="true">{m.icone}</span>
            <span>{m.rotulo}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
