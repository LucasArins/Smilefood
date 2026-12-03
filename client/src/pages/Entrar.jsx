import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import { api, salvarSessao, salvarSessaoAdmin } from '../api.js';

// UC01 - Autenticar no sistema (Tela 4)
export default function Entrar() {
  const navegar = useNavigate();
  const [login, setLogin] = useState('');
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);

  const entrar = async (e) => {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const r = await api('/auth/login', { metodo: 'POST', publico: true, corpo: { login, senha } });
      if (r.tipo === 'admin') {
        salvarSessaoAdmin(r);
        navegar('/admin');
      } else {
        salvarSessao(r);
        navegar('/painel');
      }
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  };

  return (
    <div className="acesso">
      <form className="acesso-cartao" onSubmit={entrar}>
        <Link to="/" className="acesso-logo">
          <Logo tamanho={48} />
        </Link>
        <h1>Acesso da marmitaria</h1>
        <label className="campo">
          <span>E-mail ou telefone</span>
          <input autoComplete="username" required value={login} onChange={(e) => setLogin(e.target.value)} />
        </label>
        <label className="campo">
          <span>Senha</span>
          <input type="password" autoComplete="current-password" required value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        {erro && (
          <p className="alerta" role="alert">
            {erro}
          </p>
        )}
        <button className="btn btn-verde btn-grande-centro" disabled={enviando}>
          {enviando ? 'Entrando…' : 'Entrar'}
        </button>
        <p className="centro texto-suave">
          Ainda não usa? <Link to="/cadastro">Criar conta grátis</Link>
        </p>
        <p className="dica">
          Demonstração: marmitaria <b>rosana@email.com</b> / 123456
          <br />
          administrador <b>admin@smilefood.com</b> / admin123
        </p>
      </form>
    </div>
  );
}
