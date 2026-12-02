import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Logo from '../components/Logo.jsx';
import { api, salvarSessao } from '../api.js';
import { mascaraTelefone } from '../util.js';

export default function Cadastro() {
  const navegar = useNavigate();
  const [f, setF] = useState({ nome: '', email: '', telefone: '', senha: '', nome_estabelecimento: '', telefone_whatsapp: '' });
  const [erro, setErro] = useState('');
  const [enviando, setEnviando] = useState(false);
  const mudar = (campo, mascara) => (e) => setF({ ...f, [campo]: mascara ? mascaraTelefone(e.target.value) : e.target.value });

  const criar = async (e) => {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const r = await api('/auth/cadastro', { metodo: 'POST', publico: true, corpo: f });
      salvarSessao(r);
      navegar('/cardapio');
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  };

  return (
    <div className="acesso">
      <form className="acesso-cartao" onSubmit={criar}>
        <Link to="/" className="acesso-logo">
          <Logo tamanho={48} />
        </Link>
        <h1>Criar conta grátis</h1>
        <label className="campo">
          <span>Nome da marmitaria</span>
          <input required placeholder="Ex.: Marmitaria da Rosana" value={f.nome_estabelecimento} onChange={mudar('nome_estabelecimento')} />
        </label>
        <label className="campo">
          <span>WhatsApp da marmitaria</span>
          <input required inputMode="tel" value={f.telefone_whatsapp} onChange={mudar('telefone_whatsapp', true)} />
        </label>
        <label className="campo">
          <span>Seu nome</span>
          <input required autoComplete="name" value={f.nome} onChange={mudar('nome')} />
        </label>
        <label className="campo">
          <span>Seu telefone (opcional)</span>
          <input inputMode="tel" autoComplete="tel" value={f.telefone} onChange={mudar('telefone', true)} />
        </label>
        <label className="campo">
          <span>E-mail</span>
          <input required type="email" autoComplete="email" value={f.email} onChange={mudar('email')} />
        </label>
        <label className="campo">
          <span>Senha</span>
          <input required type="password" minLength={6} autoComplete="new-password" value={f.senha} onChange={mudar('senha')} />
          <small>Pelo menos 6 caracteres.</small>
        </label>
        {erro && (
          <p className="alerta" role="alert">
            {erro}
          </p>
        )}
        <button className="btn btn-verde btn-grande-centro" disabled={enviando}>
          {enviando ? 'Criando…' : 'Criar conta'}
        </button>
        <p className="centro texto-suave">
          Já tem conta? <Link to="/entrar">Entrar</Link>
        </p>
      </form>
    </div>
  );
}
