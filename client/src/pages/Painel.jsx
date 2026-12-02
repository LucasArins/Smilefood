import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api, lerSessao } from '../api.js';
import Modal from '../components/Modal.jsx';
import { moeda, hora, numeroPedido, nomeStatus, proximaAcao, tocarAlerta, mascaraTelefone } from '../util.js';

const COLUNAS = [
  { status: 'Recebido', titulo: 'Recebidos', icone: '🔔' },
  { status: 'Em preparo', titulo: 'Em preparo', icone: '🍳' },
  { status: 'Saiu para entrega', titulo: 'Saiu / pronto', icone: '🛵' },
];

// UC07 - Gerenciar pedidos (Tela 7)
export default function Painel() {
  const [pedidos, setPedidos] = useState([]);
  const [carregado, setCarregado] = useState(false);
  const [erro, setErro] = useState('');
  const [som, setSom] = useState(() => localStorage.getItem('smilefood_som') !== 'nao');
  const [cancelar, setCancelar] = useState(null);
  const [novo, setNovo] = useState(false);
  const [aba, setAba] = useState('Recebido');
  const somRef = useRef(som);
  somRef.current = som;

  const carregar = useCallback(() => {
    api('/pedidos')
      .then((r) => {
        setPedidos(r.pedidos);
        setCarregado(true);
      })
      .catch((e) => setErro(e.message));
  }, []);

  useEffect(() => {
    carregar();
    const t = setInterval(carregar, 30000); // atualiza os minutos de espera
    const socket = io({ auth: { token: lerSessao()?.token } });
    socket.on('pedido:novo', (p) => {
      setPedidos((lista) => (lista.some((x) => x.id_pedido === p.id_pedido) ? lista : [...lista, p]));
      if (somRef.current) tocarAlerta();
    });
    socket.on('pedido:atualizado', (p) =>
      setPedidos((lista) => lista.map((x) => (x.id_pedido === p.id_pedido ? p : x)))
    );
    socket.on('connect', carregar); // ao reconectar, sincroniza
    return () => {
      clearInterval(t);
      socket.disconnect();
    };
  }, [carregar]);

  const alternarSom = () => {
    const v = !som;
    setSom(v);
    try {
      localStorage.setItem('smilefood_som', v ? 'sim' : 'nao');
    } catch {
      /* ignora */
    }
    if (v) tocarAlerta();
  };

  const avancar = async (p) => {
    try {
      const atualizado = await api(`/pedidos/${p.id_pedido}/status`, { metodo: 'PATCH', corpo: { acao: 'avancar' } });
      setPedidos((l) => l.map((x) => (x.id_pedido === p.id_pedido ? atualizado : x)));
    } catch (e) {
      alert(e.message);
    }
  };

  const validos = pedidos.filter((p) => p.status !== 'Cancelado');
  const faturamento = validos.reduce((s, p) => s + p.valor_total, 0);
  const entregues = pedidos.filter((p) => p.status === 'Entregue').reverse();
  const cancelados = pedidos.filter((p) => p.status === 'Cancelado');

  return (
    <div className="painel">
      <header className="pagina-topo">
        <div>
          <h1>Pedidos de hoje</h1>
          <p className="texto-suave">
            {validos.length} {validos.length === 1 ? 'pedido' : 'pedidos'}, {moeda(faturamento)}
          </p>
        </div>
        <div className="pagina-acoes">
          <button className={`btn btn-claro ${som ? '' : 'riscado'}`} onClick={alternarSom} aria-pressed={som}>
            {som ? '🔊 Som ligado' : '🔇 Som desligado'}
          </button>
          <button className="btn btn-verde" onClick={() => setNovo(true)}>
            + Novo pedido
          </button>
        </div>
      </header>

      {erro && <p className="alerta">{erro}</p>}
      {carregado && pedidos.length === 0 && (
        <div className="vazio-grande">
          <p>Nenhum pedido hoje ainda.</p>
          <p className="texto-suave">
            Publique o <Link to="/cardapio-do-dia">cardápio do dia</Link> e mande o link para os clientes. Os pedidos
            aparecem aqui na hora, com um aviso sonoro.
          </p>
        </div>
      )}

      <div className="abas-colunas" role="tablist">
        {COLUNAS.map((c) => (
          <button
            key={c.status}
            role="tab"
            aria-selected={aba === c.status}
            className={aba === c.status ? 'ativo' : ''}
            onClick={() => setAba(c.status)}
          >
            {c.titulo} <b>{pedidos.filter((p) => p.status === c.status).length}</b>
          </button>
        ))}
      </div>

      <div className="quadro">
        {COLUNAS.map((c) => {
          const lista = pedidos.filter((p) => p.status === c.status);
          return (
            <section key={c.status} className={`coluna ${aba === c.status ? 'coluna-visivel' : ''}`}>
              <h2>
                <span aria-hidden="true">{c.icone}</span> {c.titulo} <b>{lista.length}</b>
              </h2>
              {lista.map((p) => (
                <CartaoPedido key={p.id_pedido} p={p} aoAvancar={() => avancar(p)} aoCancelar={() => setCancelar(p)} />
              ))}
            </section>
          );
        })}
      </div>

      {(entregues.length > 0 || cancelados.length > 0) && (
        <section className="concluidos">
          <h2>
            Entregues <b>{entregues.length}</b>
          </h2>
          <ul>
            {entregues.map((p) => (
              <li key={p.id_pedido}>
                <span>
                  {numeroPedido(p.id_pedido)} {p.cliente}
                </span>
                <span>{hora(p.data_hora_pedido)}</span>
                <span>
                  {moeda(p.valor_total)}, {p.forma_pagamento}
                </span>
              </li>
            ))}
          </ul>
          {cancelados.length > 0 && (
            <>
              <h2>
                Cancelados <b>{cancelados.length}</b>
              </h2>
              <ul className="lista-cancelados">
                {cancelados.map((p) => (
                  <li key={p.id_pedido}>
                    <span>
                      {numeroPedido(p.id_pedido)} {p.cliente}
                    </span>
                    <span>{p.motivo_cancelamento}</span>
                    <span>{moeda(p.valor_total)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      <ModalCancelar
        pedido={cancelar}
        aoFechar={() => setCancelar(null)}
        aoCancelar={(atualizado) => {
          setPedidos((l) => l.map((x) => (x.id_pedido === atualizado.id_pedido ? atualizado : x)));
          setCancelar(null);
        }}
      />
      {novo && (
        <ModalNovoPedido
          aoFechar={() => setNovo(false)}
          aoCriar={(p) => {
            setPedidos((l) => (l.some((x) => x.id_pedido === p.id_pedido) ? l : [...l, p]));
            setNovo(false);
          }}
        />
      )}
    </div>
  );
}

function CartaoPedido({ p, aoAvancar, aoCancelar }) {
  const atrasado = p.status === 'Recebido' && p.minutos > 10; // RN14 (doc. de requisitos)
  const acao = proximaAcao(p.status, p.tipo_atendimento);
  return (
    <article className={`cartao-pedido ${atrasado ? 'atrasado' : ''}`}>
      <header>
        <strong>
          {numeroPedido(p.id_pedido)} · {p.cliente}
        </strong>
        <span className="tempo" title={`Feito às ${hora(p.data_hora_pedido)}`}>
          {p.minutos < 1 ? 'agora' : `${p.minutos} min`}
        </span>
      </header>
      <ul className="itens">
        {p.itens.map((i, n) => (
          <li key={n}>
            <b>{i.quantidade}×</b> {i.nome}
            {i.observacao && <span className="obs">{i.observacao}</span>}
          </li>
        ))}
      </ul>
      <p className="detalhe">
        {p.tipo_atendimento === 'ENTREGA' ? (
          <>
            Entrega, {p.bairro}
            <br />
            <span className="texto-suave">{p.endereco}</span>
          </>
        ) : (
          'Retirada'
        )}
      </p>
      <p className="detalhe">
        <b>{moeda(p.valor_total)}</b>, {p.forma_pagamento}
        {p.troco_para ? ` (troco p/ ${moeda(p.troco_para)})` : ''}
        <br />
        <a className="texto-suave" href={`tel:${p.telefone}`}>
          {p.telefone}
        </a>
      </p>
      <footer>
        {acao && (
          <button className="btn btn-verde btn-cresce" onClick={aoAvancar}>
            {acao}
          </button>
        )}
        <button className="btn-icone" title="Imprimir comanda" aria-label="Imprimir comanda" onClick={() => imprimirComanda(p)}>
          🖨️
        </button>
        {p.status === 'Recebido' && (
          <button className="btn-icone perigo" title="Cancelar pedido" aria-label="Cancelar pedido" onClick={aoCancelar}>
            ✕
          </button>
        )}
      </footer>
      {p.status !== 'Recebido' && (
        <p className="status-sub">{nomeStatus(p.status, p.tipo_atendimento)} desde {hora(p.historico.at(-1)?.data_hora)}</p>
      )}
    </article>
  );
}

function imprimirComanda(p) {
  const janela = window.open('', '_blank', 'width=360,height=600');
  if (!janela) return;
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  janela.document.write(`<!doctype html><html><head><title>Comanda ${numeroPedido(p.id_pedido)}</title>
  <style>body{font:14px/1.4 monospace;width:72mm;margin:0 auto;padding:8px}h1{font-size:20px;margin:0}
  hr{border:0;border-top:1px dashed #000}.obs{display:block;padding-left:16px}</style></head><body>
  <h1>${numeroPedido(p.id_pedido)}</h1><p>${hora(p.data_hora_pedido)} · ${p.tipo_atendimento}</p><hr>
  ${p.itens.map((i) => `<div><b>${i.quantidade}x</b> ${esc(i.nome)}${i.observacao ? `<span class="obs">» ${esc(i.observacao)}</span>` : ''}</div>`).join('')}
  <hr><p>${esc(p.cliente)}<br>${esc(p.telefone)}${p.endereco ? `<br>${esc(p.endereco)}<br>${esc(p.bairro)}` : ''}</p>
  <p>Total: ${moeda(p.valor_total)}<br>${esc(p.forma_pagamento)}${p.troco_para ? ` · troco p/ ${moeda(p.troco_para)}` : ''}</p>
  <script>window.print()</script></body></html>`);
  janela.document.close();
}

function ModalCancelar({ pedido, aoFechar, aoCancelar }) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  useEffect(() => {
    setMotivo('');
    setErro('');
  }, [pedido]);
  if (!pedido) return null;
  const enviar = async (e) => {
    e.preventDefault();
    try {
      aoCancelar(await api(`/pedidos/${pedido.id_pedido}/status`, { metodo: 'PATCH', corpo: { acao: 'cancelar', motivo } }));
    } catch (err) {
      setErro(err.message);
    }
  };
  return (
    <Modal titulo={`Cancelar ${numeroPedido(pedido.id_pedido)}`} aberto aoFechar={aoFechar} largura={440}>
      <form onSubmit={enviar}>
        <label className="campo">
          <span>Motivo do cancelamento</span>
          <input required maxLength={200} value={motivo} placeholder="Ex.: cliente desistiu" onChange={(e) => setMotivo(e.target.value)} />
        </label>
        {erro && <p className="alerta">{erro}</p>}
        <div className="linha-acao fim">
          <button type="button" className="btn btn-claro" onClick={aoFechar}>
            Voltar
          </button>
          <button className="btn btn-perigo">Cancelar pedido</button>
        </div>
      </form>
    </Modal>
  );
}

// UC08 - Registrar pedido manual (telefone ou balcão)
function ModalNovoPedido({ aoFechar, aoCriar }) {
  const [base, setBase] = useState(null);
  const [erro, setErro] = useState('');
  const [f, setF] = useState({ telefone: '', nome: '', tipo: 'RETIRADA', id_bairro: '', endereco: '', pagamento: '', troco: '' });
  const [qtds, setQtds] = useState({});
  const [obs, setObs] = useState({});
  const [enviando, setEnviando] = useState(false);

  useEffect(() => {
    Promise.all([api('/cardapio-dia/hoje'), api('/estabelecimento/bairros'), api('/publico/formas-pagamento', { publico: true })])
      .then(([cd, bairros, formas]) => setBase({ cd, bairros, formas }))
      .catch((e) => setErro(e.message));
  }, []);

  const itens = base?.cd.itens.filter((i) => i.no_cardapio && !i.esgotado) || [];
  const subtotal = itens.reduce((s, i) => s + (qtds[i.id_item] || 0) * i.preco, 0);
  const bairro = base?.bairros.find((b) => String(b.id_bairro) === String(f.id_bairro));
  const total = subtotal + (f.tipo === 'ENTREGA' && bairro ? bairro.taxa_entrega : 0);
  const dinheiro = base?.formas.find((x) => x.nome === 'Dinheiro');

  const enviar = async (e) => {
    e.preventDefault();
    setErro('');
    setEnviando(true);
    try {
      const p = await api('/pedidos', {
        metodo: 'POST',
        corpo: {
          cliente: { nome: f.nome, telefone: f.telefone },
          tipo_atendimento: f.tipo,
          id_bairro: f.tipo === 'ENTREGA' ? f.id_bairro : null,
          endereco: f.tipo === 'ENTREGA' ? f.endereco : null,
          id_forma_pagamento: f.pagamento,
          troco_para: String(f.pagamento) === String(dinheiro?.id_forma_pagamento) ? f.troco : null,
          itens: Object.entries(qtds)
            .filter(([, q]) => q > 0)
            .map(([id, q]) => ({ id_item: id, quantidade: q, observacao: obs[id] })),
        },
      });
      aoCriar(p);
    } catch (err) {
      setErro(err.message);
      setEnviando(false);
    }
  };

  return (
    <Modal titulo="Novo pedido" aberto aoFechar={aoFechar} largura={620}>
      {!base && !erro && <p>Carregando…</p>}
      {base && !base.cd.cardapio && (
        <p className="alerta">
          Monte o <Link to="/cardapio-do-dia">cardápio de hoje</Link> antes de registrar pedidos.
        </p>
      )}
      {base?.cd.cardapio && (
        <form onSubmit={enviar} className="form-novo">
          <div className="grade-2">
            <label className="campo">
              <span>Telefone</span>
              <input required inputMode="tel" value={f.telefone} onChange={(e) => setF({ ...f, telefone: mascaraTelefone(e.target.value) })} />
            </label>
            <label className="campo">
              <span>Nome</span>
              <input required value={f.nome} onChange={(e) => setF({ ...f, nome: e.target.value })} />
            </label>
          </div>

          <h3>Itens</h3>
          <div className="lista-itens-novo">
            {itens.map((i) => (
              <div key={i.id_item} className="item-novo">
                <div>
                  <strong>{i.nome}</strong> <span className="texto-suave">{moeda(i.preco)}</span>
                  {qtds[i.id_item] > 0 && (
                    <input
                      className="obs-input"
                      placeholder="Observação"
                      value={obs[i.id_item] || ''}
                      onChange={(e) => setObs({ ...obs, [i.id_item]: e.target.value })}
                    />
                  )}
                </div>
                <div className="contador contador-peq">
                  <button type="button" aria-label="Diminuir" onClick={() => setQtds({ ...qtds, [i.id_item]: Math.max(0, (qtds[i.id_item] || 0) - 1) })}>
                    −
                  </button>
                  <span>{qtds[i.id_item] || 0}</span>
                  <button type="button" aria-label="Aumentar" onClick={() => setQtds({ ...qtds, [i.id_item]: (qtds[i.id_item] || 0) + 1 })}>
                    +
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="alternador">
            {['RETIRADA', 'ENTREGA'].map((t) => (
              <button type="button" key={t} className={f.tipo === t ? 'ativo' : ''} onClick={() => setF({ ...f, tipo: t })}>
                {t === 'ENTREGA' ? 'Entrega' : 'Retirada / balcão'}
              </button>
            ))}
          </div>
          {f.tipo === 'ENTREGA' && (
            <div className="grade-2">
              <label className="campo">
                <span>Bairro</span>
                <select required value={f.id_bairro} onChange={(e) => setF({ ...f, id_bairro: e.target.value })}>
                  <option value="">Escolha</option>
                  {base.bairros.map((b) => (
                    <option key={b.id_bairro} value={b.id_bairro}>
                      {b.nome} ({moeda(b.taxa_entrega)})
                    </option>
                  ))}
                </select>
              </label>
              <label className="campo">
                <span>Endereço</span>
                <input required value={f.endereco} onChange={(e) => setF({ ...f, endereco: e.target.value })} />
              </label>
            </div>
          )}
          <div className="grade-2">
            <label className="campo">
              <span>Pagamento</span>
              <select required value={f.pagamento} onChange={(e) => setF({ ...f, pagamento: e.target.value })}>
                <option value="">Escolha</option>
                {base.formas.map((x) => (
                  <option key={x.id_forma_pagamento} value={x.id_forma_pagamento}>
                    {x.nome}
                  </option>
                ))}
              </select>
            </label>
            {String(f.pagamento) === String(dinheiro?.id_forma_pagamento) && (
              <label className="campo">
                <span>Troco para</span>
                <input inputMode="decimal" value={f.troco} onChange={(e) => setF({ ...f, troco: e.target.value })} />
              </label>
            )}
          </div>
          {erro && <p className="alerta">{erro}</p>}
          <div className="linha-acao fim">
            <span className="total-novo">Total {moeda(total)}</span>
            <button className="btn btn-verde" disabled={enviando || subtotal === 0}>
              {enviando ? 'Salvando…' : 'Registrar pedido'}
            </button>
          </div>
        </form>
      )}
      {erro && !base && <p className="alerta">{erro}</p>}
    </Modal>
  );
}
