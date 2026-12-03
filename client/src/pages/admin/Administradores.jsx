import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import { dataCurta } from '../../util.js';

// Quem tem acesso de administrador à plataforma
export default function Administradores() {
  const [dados, setDados] = useState({ eu: null, lista: [] });
  const [f, setF] = useState({ nome: '', email: '', senha: '' });
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');

  const carregar = () =>
    api('/admin/administradores', { admin: true })
      .then(setDados)
      .catch((e) => setErro(e.message));
  useEffect(() => {
    carregar();
  }, []);

  const acao = async (fn, texto) => {
    setErro('');
    setAviso('');
    try {
      await fn();
      if (texto) setAviso(texto);
      carregar();
      return true;
    } catch (e) {
      setErro(e.message);
      return false;
    }
  };

  const criar = async (e) => {
    e.preventDefault();
    if (await acao(() => api('/admin/administradores', { metodo: 'POST', admin: true, corpo: f }), 'Administrador criado.'))
      setF({ nome: '', email: '', senha: '' });
  };

  return (
    <div className="pagina-estreita">
      <header className="pagina-topo">
        <div>
          <h1>Administradores</h1>
          <p className="texto-suave">Todos aqui têm acesso total à plataforma.</p>
        </div>
      </header>
      {erro && <p className="alerta">{erro}</p>}
      {aviso && <p className="sucesso">{aviso}</p>}

      <section className="bloco">
        {dados.lista.map((a) => (
          <div key={a.id_admin} className="linha-item">
            <div>
              <strong>
                {a.nome}
                {a.id_admin === dados.eu && <span className="selo selo-verde">Você</span>}
                {!a.ativo && <span className="selo selo-esgotado">Desativado</span>}
              </strong>
              <span className="texto-suave bloco-linha">
                {a.email} · desde {dataCurta(a.data_cadastro)}
              </span>
            </div>
            <div className="linha-item-acoes">
              <button
                className="btn btn-claro btn-mini"
                onClick={() => {
                  const senha = window.prompt(`Nova senha para ${a.nome} (mínimo 6 caracteres)`);
                  if (senha) acao(() => api(`/admin/administradores/${a.id_admin}`, { metodo: 'PATCH', admin: true, corpo: { senha } }), 'Senha alterada.');
                }}
              >
                Nova senha
              </button>
              {a.id_admin !== dados.eu && (
                <>
                  <button
                    className="btn btn-claro btn-mini"
                    onClick={() => acao(() => api(`/admin/administradores/${a.id_admin}`, { metodo: 'PATCH', admin: true, corpo: { ativo: !a.ativo } }))}
                  >
                    {a.ativo ? 'Desativar' : 'Reativar'}
                  </button>
                  <button
                    className="btn-icone perigo"
                    aria-label={`Excluir ${a.nome}`}
                    onClick={() => {
                      if (window.confirm(`Excluir o acesso de ${a.nome}?`))
                        acao(() => api(`/admin/administradores/${a.id_admin}`, { metodo: 'DELETE', admin: true }), 'Administrador excluído.');
                    }}
                  >
                    ✕
                  </button>
                </>
              )}
            </div>
          </div>
        ))}
      </section>

      <form className="bloco" onSubmit={criar}>
        <h2>Novo administrador</h2>
        <div className="grade-2">
          <label className="campo">
            <span>Nome</span>
            <input required value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
          </label>
          <label className="campo">
            <span>E-mail</span>
            <input required type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} />
          </label>
          <label className="campo">
            <span>Senha inicial</span>
            <input required minLength={6} value={f.senha} onChange={(e) => setF({ ...f, senha: e.target.value })} />
          </label>
        </div>
        <div className="linha-acao fim">
          <button className="btn btn-verde">Criar administrador</button>
        </div>
      </form>
    </div>
  );
}
