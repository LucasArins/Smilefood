import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api, salvarSessao } from '../../api.js';
import Modal from '../../components/Modal.jsx';
import { moeda, mascaraTelefone, dataCurta } from '../../util.js';

export default function Marmitarias() {
  const navegar = useNavigate();
  const [lista, setLista] = useState([]);
  const [busca, setBusca] = useState('');
  const [erro, setErro] = useState('');
  const [aviso, setAviso] = useState('');
  const [editando, setEditando] = useState(null);
  const [nova, setNova] = useState(false);
  const [senhaDe, setSenhaDe] = useState(null);
  const [excluir, setExcluir] = useState(null);

  const carregar = () =>
    api('/admin/marmitarias', { admin: true })
      .then(setLista)
      .catch((e) => setErro(e.message));
  useEffect(() => {
    carregar();
  }, []);

  const avisar = (t) => {
    setAviso(t);
    setTimeout(() => setAviso(''), 3500);
  };

  const alternar = async (m, corpo, texto) => {
    setErro('');
    try {
      await api(`/admin/marmitarias/${m.id_estabelecimento}`, { metodo: 'PATCH', admin: true, corpo });
      avisar(texto);
      carregar();
    } catch (e) {
      setErro(e.message);
    }
  };

  const entrar = async (m) => {
    try {
      const r = await api(`/admin/marmitarias/${m.id_estabelecimento}/entrar`, { metodo: 'POST', admin: true });
      salvarSessao(r);
      navegar('/painel');
    } catch (e) {
      setErro(e.message);
    }
  };

  const filtro = busca.trim().toLowerCase();
  const visiveis = lista.filter(
    (m) => !filtro || [m.nome, m.dono, m.email, m.telefone_whatsapp].join(' ').toLowerCase().includes(filtro)
  );

  return (
    <div>
      <header className="pagina-topo">
        <div>
          <h1>Marmitarias</h1>
          <p className="texto-suave">{lista.length} {lista.length === 1 ? 'cadastrada' : 'cadastradas'}</p>
        </div>
        <div className="pagina-acoes">
          <input
            className="campo-inline busca"
            placeholder="Buscar por nome, dono, e-mail"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            aria-label="Buscar marmitaria"
          />
          <button className="btn btn-verde" onClick={() => setNova(true)}>
            + Nova marmitaria
          </button>
        </div>
      </header>
      {erro && <p className="alerta">{erro}</p>}
      {aviso && (
        <p className="sucesso" role="status">
          {aviso}
        </p>
      )}

      <div className="lista-cartoes">
        {visiveis.map((m) => (
          <article key={m.id_estabelecimento} className={`cartao-marmitaria ${m.ativo ? '' : 'bloqueada'}`}>
            <div className="cm-topo">
              <div>
                <h2>{m.nome}</h2>
                <p className="texto-suave">
                  {m.dono} · {m.email}
                </p>
              </div>
              <div className="cm-selos">
                <span className={`selo ${m.plano === 'MENSAL' ? 'selo-verde' : 'selo-cinza'}`}>
                  {m.plano === 'MENSAL' ? 'Mensal' : 'Grátis'}
                </span>
                {!m.ativo && <span className="selo selo-esgotado">Bloqueada</span>}
              </div>
            </div>
            <dl className="cm-numeros">
              <div>
                <dt>Pedidos no mês</dt>
                <dd>
                  {m.pedidos_mes}
                  {m.plano === 'GRATIS' && <span className="texto-suave"> / 150</span>}
                </dd>
              </div>
              <div>
                <dt>Vendido no mês</dt>
                <dd>{moeda(m.faturamento_mes)}</dd>
              </div>
              <div>
                <dt>WhatsApp</dt>
                <dd>{m.telefone_whatsapp}</dd>
              </div>
              <div>
                <dt>Desde</dt>
                <dd>{dataCurta(m.data_cadastro)}</dd>
              </div>
            </dl>
            <div className="cm-acoes">
              <button className="btn btn-verde btn-mini" onClick={() => entrar(m)}>
                Entrar no painel
              </button>
              <button className="btn btn-claro btn-mini" onClick={() => setEditando(m)}>
                Editar
              </button>
              <button className="btn btn-claro btn-mini" onClick={() => setSenhaDe(m)}>
                Nova senha
              </button>
              <button
                className="btn btn-claro btn-mini"
                onClick={() =>
                  alternar(
                    m,
                    { plano: m.plano === 'MENSAL' ? 'GRATIS' : 'MENSAL' },
                    `${m.nome} agora está no plano ${m.plano === 'MENSAL' ? 'Grátis' : 'Mensal'}.`
                  )
                }
              >
                {m.plano === 'MENSAL' ? 'Mudar para Grátis' : 'Mudar para Mensal'}
              </button>
              <button
                className={`btn btn-mini ${m.ativo ? 'btn-perigo-claro' : 'btn-claro'}`}
                onClick={() => alternar(m, { ativo: !m.ativo }, m.ativo ? `${m.nome} foi bloqueada.` : `${m.nome} foi desbloqueada.`)}
              >
                {m.ativo ? 'Bloquear' : 'Desbloquear'}
              </button>
              <button className="btn-icone perigo" aria-label={`Excluir ${m.nome}`} title="Excluir" onClick={() => setExcluir(m)}>
                🗑️
              </button>
            </div>
          </article>
        ))}
        {visiveis.length === 0 && <p className="vazio">Nenhuma marmitaria encontrada.</p>}
      </div>

      {editando && (
        <ModalEditar
          m={editando}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null);
            avisar('Marmitaria salva.');
            carregar();
          }}
        />
      )}
      {nova && (
        <ModalNova
          aoFechar={() => setNova(false)}
          aoCriar={() => {
            setNova(false);
            avisar('Marmitaria criada.');
            carregar();
          }}
        />
      )}
      {senhaDe && <ModalSenha m={senhaDe} aoFechar={() => setSenhaDe(null)} aoSalvar={() => { setSenhaDe(null); avisar('Senha alterada.'); }} />}
      {excluir && (
        <ModalExcluir
          m={excluir}
          aoFechar={() => setExcluir(null)}
          aoExcluir={() => {
            setExcluir(null);
            avisar('Marmitaria excluída.');
            carregar();
          }}
        />
      )}
    </div>
  );
}

function ModalEditar({ m, aoFechar, aoSalvar }) {
  const [f, setF] = useState({
    ...m,
    valor_minimo_entrega: String(m.valor_minimo_entrega).replace('.', ','),
    telefone_dono: m.telefone_dono || '',
  });
  const [erro, setErro] = useState('');
  const mudar = (c) => (e) => setF({ ...f, [c]: e.target.value });
  const salvar = async (e) => {
    e.preventDefault();
    try {
      await api(`/admin/marmitarias/${m.id_estabelecimento}`, { metodo: 'PUT', admin: true, corpo: f });
      aoSalvar();
    } catch (err) {
      setErro(err.message);
    }
  };
  return (
    <Modal titulo={`Editar ${m.nome}`} aberto aoFechar={aoFechar} largura={680}>
      <form onSubmit={salvar}>
        <h3 className="sub">Marmitaria</h3>
        <div className="grade-2">
          <label className="campo">
            <span>Nome</span>
            <input required value={f.nome} onChange={mudar('nome')} />
          </label>
          <label className="campo">
            <span>WhatsApp</span>
            <input required value={f.telefone_whatsapp} onChange={(e) => setF({ ...f, telefone_whatsapp: mascaraTelefone(e.target.value) })} />
          </label>
          <label className="campo">
            <span>Aceita pedidos de</span>
            <input type="time" required value={f.hora_abertura} onChange={mudar('hora_abertura')} />
          </label>
          <label className="campo">
            <span>até</span>
            <input type="time" required value={f.hora_limite_pedidos} onChange={mudar('hora_limite_pedidos')} />
          </label>
          <label className="campo">
            <span>Pedido mínimo para entrega (R$)</span>
            <input inputMode="decimal" value={f.valor_minimo_entrega} onChange={mudar('valor_minimo_entrega')} />
          </label>
          <div className="grade-2 grade-interna">
            <label className="campo">
              <span>Entrega de (min)</span>
              <input type="number" min="0" value={f.tempo_entrega_min ?? ''} onChange={mudar('tempo_entrega_min')} />
            </label>
            <label className="campo">
              <span>até (min)</span>
              <input type="number" min="0" value={f.tempo_entrega_max ?? ''} onChange={mudar('tempo_entrega_max')} />
            </label>
          </div>
          <label className="campo">
            <span>Plano</span>
            <select value={f.plano} onChange={mudar('plano')}>
              <option value="GRATIS">Grátis (até 150 pedidos/mês)</option>
              <option value="MENSAL">Mensal (ilimitado)</option>
            </select>
          </label>
          <label className="campo">
            <span>Situação</span>
            <select value={f.ativo ? 'sim' : 'nao'} onChange={(e) => setF({ ...f, ativo: e.target.value === 'sim' })}>
              <option value="sim">Ativa</option>
              <option value="nao">Bloqueada</option>
            </select>
          </label>
        </div>
        <h3 className="sub">Dono</h3>
        <div className="grade-2">
          <label className="campo">
            <span>Nome</span>
            <input required value={f.dono} onChange={mudar('dono')} />
          </label>
          <label className="campo">
            <span>E-mail de acesso</span>
            <input required type="email" value={f.email} onChange={mudar('email')} />
          </label>
          <label className="campo">
            <span>Telefone</span>
            <input value={f.telefone_dono} onChange={(e) => setF({ ...f, telefone_dono: mascaraTelefone(e.target.value) })} />
          </label>
        </div>
        {erro && <p className="alerta">{erro}</p>}
        <div className="linha-acao fim">
          <button type="button" className="btn btn-claro" onClick={aoFechar}>
            Voltar
          </button>
          <button className="btn btn-verde">Salvar marmitaria</button>
        </div>
      </form>
    </Modal>
  );
}

function ModalNova({ aoFechar, aoCriar }) {
  const [f, setF] = useState({ nome: '', telefone_whatsapp: '', dono: '', email: '', senha: '', plano: 'GRATIS' });
  const [erro, setErro] = useState('');
  const mudar = (c) => (e) => setF({ ...f, [c]: e.target.value });
  const criar = async (e) => {
    e.preventDefault();
    try {
      await api('/admin/marmitarias', { metodo: 'POST', admin: true, corpo: f });
      aoCriar();
    } catch (err) {
      setErro(err.message);
    }
  };
  return (
    <Modal titulo="Nova marmitaria" aberto aoFechar={aoFechar} largura={600}>
      <form onSubmit={criar}>
        <div className="grade-2">
          <label className="campo">
            <span>Nome da marmitaria</span>
            <input required value={f.nome} onChange={mudar('nome')} />
          </label>
          <label className="campo">
            <span>WhatsApp</span>
            <input required value={f.telefone_whatsapp} onChange={(e) => setF({ ...f, telefone_whatsapp: mascaraTelefone(e.target.value) })} />
          </label>
          <label className="campo">
            <span>Nome do dono</span>
            <input required value={f.dono} onChange={mudar('dono')} />
          </label>
          <label className="campo">
            <span>E-mail de acesso</span>
            <input required type="email" value={f.email} onChange={mudar('email')} />
          </label>
          <label className="campo">
            <span>Senha inicial</span>
            <input required minLength={6} value={f.senha} onChange={mudar('senha')} />
          </label>
          <label className="campo">
            <span>Plano</span>
            <select value={f.plano} onChange={mudar('plano')}>
              <option value="GRATIS">Grátis</option>
              <option value="MENSAL">Mensal</option>
            </select>
          </label>
        </div>
        {erro && <p className="alerta">{erro}</p>}
        <div className="linha-acao fim">
          <button type="button" className="btn btn-claro" onClick={aoFechar}>
            Voltar
          </button>
          <button className="btn btn-verde">Criar marmitaria</button>
        </div>
      </form>
    </Modal>
  );
}

function ModalSenha({ m, aoFechar, aoSalvar }) {
  const [senha, setSenha] = useState('');
  const [erro, setErro] = useState('');
  const salvar = async (e) => {
    e.preventDefault();
    try {
      await api(`/admin/marmitarias/${m.id_estabelecimento}/senha`, { metodo: 'POST', admin: true, corpo: { senha } });
      aoSalvar();
    } catch (err) {
      setErro(err.message);
    }
  };
  return (
    <Modal titulo={`Nova senha para ${m.dono}`} aberto aoFechar={aoFechar} largura={440}>
      <form onSubmit={salvar}>
        <p className="texto-suave">Login: {m.email}</p>
        <label className="campo">
          <span>Nova senha</span>
          <input required minLength={6} value={senha} onChange={(e) => setSenha(e.target.value)} />
        </label>
        {erro && <p className="alerta">{erro}</p>}
        <div className="linha-acao fim">
          <button type="button" className="btn btn-claro" onClick={aoFechar}>
            Voltar
          </button>
          <button className="btn btn-verde">Salvar senha</button>
        </div>
      </form>
    </Modal>
  );
}

function ModalExcluir({ m, aoFechar, aoExcluir }) {
  const [confirmar, setConfirmar] = useState('');
  const [erro, setErro] = useState('');
  const excluir = async (e) => {
    e.preventDefault();
    try {
      await api(`/admin/marmitarias/${m.id_estabelecimento}`, { metodo: 'DELETE', admin: true, corpo: { confirmar } });
      aoExcluir();
    } catch (err) {
      setErro(err.message);
    }
  };
  return (
    <Modal titulo={`Excluir ${m.nome}`} aberto aoFechar={aoFechar} largura={480}>
      <form onSubmit={excluir}>
        <p className="alerta">
          Isso apaga de vez a marmitaria, o cardápio, os bairros e {m.pedidos_total} pedidos. Não dá para desfazer. Para
          só tirar do ar, use Bloquear.
        </p>
        <label className="campo">
          <span>Digite “{m.nome}” para confirmar</span>
          <input value={confirmar} onChange={(e) => setConfirmar(e.target.value)} />
        </label>
        {erro && <p className="alerta">{erro}</p>}
        <div className="linha-acao fim">
          <button type="button" className="btn btn-claro" onClick={aoFechar}>
            Voltar
          </button>
          <button className="btn btn-perigo" disabled={confirmar.trim() !== m.nome}>
            Excluir marmitaria
          </button>
        </div>
      </form>
    </Modal>
  );
}
