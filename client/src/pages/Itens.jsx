import { useEffect, useState } from 'react';
import { api } from '../api.js';
import Modal from '../components/Modal.jsx';
import { moeda } from '../util.js';

// UC02 - Manter cardápio (itens e categorias)
export default function Itens() {
  const [itens, setItens] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [editando, setEditando] = useState(null); // item ou {} para novo
  const [catModal, setCatModal] = useState(false);
  const [erro, setErro] = useState('');

  const carregar = () =>
    Promise.all([api('/cardapio/itens'), api('/cardapio/categorias')])
      .then(([i, c]) => {
        setItens(i);
        setCategorias(c);
      })
      .catch((e) => setErro(e.message));

  useEffect(() => {
    carregar();
  }, []);

  const remover = async (item) => {
    const msg = item.tem_pedidos
      ? `"${item.nome}" já tem pedidos. Ele será desativado e sai do cardápio, mas o histórico fica guardado. Continuar?`
      : `Excluir "${item.nome}"?`;
    if (!window.confirm(msg)) return;
    try {
      await api(`/cardapio/itens/${item.id_item}`, { metodo: 'DELETE' });
      carregar();
    } catch (e) {
      setErro(e.message);
    }
  };

  const reativar = async (item) => {
    await api(`/cardapio/itens/${item.id_item}`, { metodo: 'PATCH', corpo: { ativo: true } }).catch((e) => setErro(e.message));
    carregar();
  };

  const ativos = itens.filter((i) => i.ativo);
  const inativos = itens.filter((i) => !i.ativo);

  return (
    <div className="pagina-estreita">
      <header className="pagina-topo">
        <div>
          <h1>Itens do cardápio</h1>
          <p className="texto-suave">Tudo o que você vende. No cardápio do dia você escolhe o que sai hoje.</p>
        </div>
        <div className="pagina-acoes">
          <button className="btn btn-claro" onClick={() => setCatModal(true)}>
            Categorias
          </button>
          <button className="btn btn-verde" onClick={() => setEditando({})} disabled={!categorias.length}>
            + Novo item
          </button>
        </div>
      </header>
      {erro && <p className="alerta">{erro}</p>}

      {categorias.map((c) => {
        const lista = ativos.filter((i) => i.id_categoria === c.id_categoria);
        return (
          <section key={c.id_categoria} className="bloco">
            <h2>{c.nome}</h2>
            {lista.length === 0 && <p className="texto-suave">Nenhum item nesta categoria.</p>}
            {lista.map((i) => (
              <div key={i.id_item} className="linha-item">
                <div>
                  <strong>{i.nome}</strong>
                  {i.esgotado && <span className="selo selo-esgotado">Esgotado</span>}
                  {i.descricao && <span className="texto-suave bloco-linha">{i.descricao}</span>}
                </div>
                <span className="preco">{moeda(i.preco)}</span>
                <div className="linha-item-acoes">
                  <button className="btn btn-mini btn-claro" onClick={() => setEditando(i)}>
                    Editar
                  </button>
                  <button className="btn-icone perigo" aria-label={`Remover ${i.nome}`} onClick={() => remover(i)}>
                    ✕
                  </button>
                </div>
              </div>
            ))}
          </section>
        );
      })}

      {inativos.length > 0 && (
        <section className="bloco bloco-apagado">
          <h2>Desativados</h2>
          {inativos.map((i) => (
            <div key={i.id_item} className="linha-item">
              <div>
                <strong>{i.nome}</strong>
                <span className="texto-suave bloco-linha">{i.categoria}</span>
              </div>
              <span className="preco">{moeda(i.preco)}</span>
              <button className="btn btn-mini btn-claro" onClick={() => reativar(i)}>
                Reativar
              </button>
            </div>
          ))}
        </section>
      )}

      {editando && (
        <ModalItem
          item={editando}
          categorias={categorias}
          aoFechar={() => setEditando(null)}
          aoSalvar={() => {
            setEditando(null);
            carregar();
          }}
        />
      )}
      {catModal && <ModalCategorias categorias={categorias} aoFechar={() => setCatModal(false)} aoMudar={carregar} />}
    </div>
  );
}

function ModalItem({ item, categorias, aoFechar, aoSalvar }) {
  const novo = !item.id_item;
  const [f, setF] = useState({
    nome: item.nome || '',
    descricao: item.descricao || '',
    preco: item.preco !== undefined ? String(item.preco).replace('.', ',') : '',
    id_categoria: item.id_categoria || categorias[0]?.id_categoria || '',
  });
  const [erro, setErro] = useState('');

  const salvar = async (e) => {
    e.preventDefault();
    try {
      await api(novo ? '/cardapio/itens' : `/cardapio/itens/${item.id_item}`, { metodo: novo ? 'POST' : 'PUT', corpo: f });
      aoSalvar();
    } catch (err) {
      setErro(err.message);
    }
  };

  return (
    <Modal titulo={novo ? 'Novo item' : `Editar ${item.nome}`} aberto aoFechar={aoFechar}>
      <form onSubmit={salvar}>
        <label className="campo">
          <span>Nome</span>
          <input required maxLength={100} value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
        </label>
        <label className="campo">
          <span>Descrição (o que vem na marmita)</span>
          <input maxLength={255} value={f.descricao} placeholder="Arroz, feijão, salada e fritas" onChange={(e) => setF({ ...f, descricao: e.target.value })} />
        </label>
        <div className="grade-2">
          <label className="campo">
            <span>Preço (R$)</span>
            <input required inputMode="decimal" value={f.preco} placeholder="19,00" onChange={(e) => setF({ ...f, preco: e.target.value })} />
          </label>
          <label className="campo">
            <span>Categoria</span>
            <select value={f.id_categoria} onChange={(e) => setF({ ...f, id_categoria: e.target.value })}>
              {categorias.map((c) => (
                <option key={c.id_categoria} value={c.id_categoria}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!novo && item.tem_pedidos && <p className="texto-suave">Mudar o preço vale só para os próximos pedidos.</p>}
        {erro && <p className="alerta">{erro}</p>}
        <div className="linha-acao fim">
          <button type="button" className="btn btn-claro" onClick={aoFechar}>
            Voltar
          </button>
          <button className="btn btn-verde">{novo ? 'Criar item' : 'Salvar item'}</button>
        </div>
      </form>
    </Modal>
  );
}

function ModalCategorias({ categorias, aoFechar, aoMudar }) {
  const [nome, setNome] = useState('');
  const [erro, setErro] = useState('');
  const acao = async (fn) => {
    setErro('');
    try {
      await fn();
      aoMudar();
    } catch (e) {
      setErro(e.message);
    }
  };
  return (
    <Modal titulo="Categorias" aberto aoFechar={aoFechar} largura={440}>
      {categorias.map((c) => (
        <div key={c.id_categoria} className="linha-item">
          <div>
            <strong>{c.nome}</strong>
            <span className="texto-suave bloco-linha">{c.qtd_itens} itens</span>
          </div>
          <button
            className="btn btn-mini btn-claro"
            onClick={() => {
              const n = window.prompt('Novo nome da categoria', c.nome);
              if (n) acao(() => api(`/cardapio/categorias/${c.id_categoria}`, { metodo: 'PUT', corpo: { nome: n } }));
            }}
          >
            Renomear
          </button>
          <button className="btn-icone perigo" aria-label={`Remover ${c.nome}`} onClick={() => acao(() => api(`/cardapio/categorias/${c.id_categoria}`, { metodo: 'DELETE' }))}>
            ✕
          </button>
        </div>
      ))}
      <form
        className="linha-acao"
        onSubmit={(e) => {
          e.preventDefault();
          acao(() => api('/cardapio/categorias', { metodo: 'POST', corpo: { nome } })).then(() => setNome(''));
        }}
      >
        <input className="campo-inline" required placeholder="Nova categoria" value={nome} onChange={(e) => setNome(e.target.value)} />
        <button className="btn btn-verde">Adicionar</button>
      </form>
      {erro && <p className="alerta">{erro}</p>}
    </Modal>
  );
}
