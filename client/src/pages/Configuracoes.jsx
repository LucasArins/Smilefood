import { useEffect, useState } from 'react';
import { api, lerSessao, salvarSessao } from '../api.js';
import { moeda, mascaraTelefone } from '../util.js';

// UC13 - Configurações do estabelecimento e bairros atendidos
export default function Configuracoes() {
  const [f, setF] = useState(null);
  const [bairros, setBairros] = useState([]);
  const [novoBairro, setNovoBairro] = useState({ nome: '', taxa_entrega: '' });
  const [aviso, setAviso] = useState('');
  const [erro, setErro] = useState('');
  const [erroBairro, setErroBairro] = useState('');

  const carregarBairros = () => api('/estabelecimento/bairros').then(setBairros);

  useEffect(() => {
    api('/estabelecimento')
      .then((e) => setF({ ...e, valor_minimo_entrega: String(e.valor_minimo_entrega).replace('.', ',') }))
      .catch((e) => setErro(e.message));
    carregarBairros();
  }, []);

  if (!f) return <p className="pagina-carregando">{erro || 'Carregando…'}</p>;

  const mudar = (campo) => (e) => setF({ ...f, [campo]: e.target.value });

  const salvar = async (e) => {
    e.preventDefault();
    setErro('');
    setAviso('');
    try {
      await api('/estabelecimento', { metodo: 'PUT', corpo: f });
      const s = lerSessao();
      salvarSessao({ ...s, usuario: { ...s.usuario, nome_estabelecimento: f.nome } });
      setAviso('Configurações salvas.');
    } catch (err) {
      setErro(err.message);
    }
  };

  const bairroAcao = async (fn) => {
    setErroBairro('');
    try {
      await fn();
      await carregarBairros();
      return true;
    } catch (e) {
      setErroBairro(e.message);
      return false;
    }
  };

  return (
    <div className="pagina-estreita">
      <header className="pagina-topo">
        <h1>Ajustes da marmitaria</h1>
      </header>

      <form className="bloco" onSubmit={salvar}>
        <h2>Dados e horário</h2>
        <div className="grade-2">
          <label className="campo">
            <span>Nome da marmitaria</span>
            <input required maxLength={100} value={f.nome} onChange={mudar('nome')} />
          </label>
          <label className="campo">
            <span>WhatsApp</span>
            <input required inputMode="tel" value={f.telefone_whatsapp} onChange={(e) => setF({ ...f, telefone_whatsapp: mascaraTelefone(e.target.value) })} />
          </label>
          <label className="campo">
            <span>Começa a aceitar pedidos às</span>
            <input type="time" required value={f.hora_abertura} onChange={mudar('hora_abertura')} />
          </label>
          <label className="campo">
            <span>Último pedido às</span>
            <input type="time" required value={f.hora_limite_pedidos} onChange={mudar('hora_limite_pedidos')} />
          </label>
          <label className="campo">
            <span>Pedido mínimo para entrega (R$)</span>
            <input inputMode="decimal" required value={f.valor_minimo_entrega} onChange={mudar('valor_minimo_entrega')} />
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
        </div>
        <p className="texto-suave">Fora desse horário o cardápio aparece como fechado e não aceita pedidos.</p>
        {erro && <p className="alerta">{erro}</p>}
        {aviso && <p className="sucesso">{aviso}</p>}
        <div className="linha-acao fim">
          <button className="btn btn-verde">Salvar ajustes</button>
        </div>
      </form>

      <section className="bloco">
        <h2>Bairros atendidos</h2>
        <p className="texto-suave">Só quem mora nesses bairros pode escolher entrega. Os outros clientes podem retirar.</p>
        {bairros.map((b) => (
          <LinhaBairro key={b.id_bairro} b={b} acao={bairroAcao} />
        ))}
        <form
          className="linha-bairro novo"
          onSubmit={async (e) => {
            e.preventDefault();
            if (await bairroAcao(() => api('/estabelecimento/bairros', { metodo: 'POST', corpo: novoBairro })))
              setNovoBairro({ nome: '', taxa_entrega: '' });
          }}
        >
          <input required placeholder="Nome do bairro" value={novoBairro.nome} onChange={(e) => setNovoBairro({ ...novoBairro, nome: e.target.value })} />
          <input
            required
            inputMode="decimal"
            placeholder="Taxa R$"
            value={novoBairro.taxa_entrega}
            onChange={(e) => setNovoBairro({ ...novoBairro, taxa_entrega: e.target.value })}
          />
          <button className="btn btn-verde">Adicionar</button>
        </form>
        {erroBairro && <p className="alerta">{erroBairro}</p>}
      </section>
    </div>
  );
}

function LinhaBairro({ b, acao }) {
  const [editando, setEditando] = useState(false);
  const [taxa, setTaxa] = useState(String(b.taxa_entrega).replace('.', ','));
  const [nome, setNome] = useState(b.nome);
  if (editando)
    return (
      <form
        className="linha-bairro"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await acao(() => api(`/estabelecimento/bairros/${b.id_bairro}`, { metodo: 'PUT', corpo: { nome, taxa_entrega: taxa } })))
            setEditando(false);
        }}
      >
        <input required value={nome} onChange={(e) => setNome(e.target.value)} aria-label="Nome do bairro" />
        <input required inputMode="decimal" value={taxa} onChange={(e) => setTaxa(e.target.value)} aria-label="Taxa" />
        <button className="btn btn-verde btn-mini">Salvar</button>
      </form>
    );
  return (
    <div className="linha-bairro">
      <span>{b.nome}</span>
      <span>{moeda(b.taxa_entrega)}</span>
      <span className="linha-item-acoes">
        <button className="btn btn-mini btn-claro" onClick={() => setEditando(true)}>
          Editar
        </button>
        {!b.tem_pedidos && (
          <button className="btn-icone perigo" aria-label={`Remover ${b.nome}`} onClick={() => acao(() => api(`/estabelecimento/bairros/${b.id_bairro}`, { metodo: 'DELETE' }))}>
            ✕
          </button>
        )}
      </span>
    </div>
  );
}
