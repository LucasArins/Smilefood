import { useEffect, useState } from 'react';
import { api } from '../../api.js';
import Modal from '../../components/Modal.jsx';
import { moeda, hora, dataCurta, numeroPedido, nomeStatus, proximaAcao } from '../../util.js';

const hojeISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};
const STATUS = ['Recebido', 'Em preparo', 'Saiu para entrega', 'Entregue', 'Cancelado'];

// Todos os pedidos de todas as marmitarias
export default function Pedidos() {
  const [f, setF] = useState({ data: hojeISO(), marmitaria: '', status: '', busca: '' });
  const [pedidos, setPedidos] = useState([]);
  const [marmitarias, setMarmitarias] = useState([]);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState(null);
  const [cancelar, setCancelar] = useState(null);

  const carregar = () => {
    const q = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    api(`/admin/pedidos?${q}`, { admin: true })
      .then(setPedidos)
      .catch((e) => setErro(e.message));
  };
  useEffect(() => {
    api('/admin/marmitarias', { admin: true }).then(setMarmitarias).catch(() => {});
  }, []);
  useEffect(() => {
    const t = setTimeout(carregar, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f]);

  const trocar = (atualizado) => {
    setPedidos((l) => l.map((p) => (p.id_pedido === atualizado.id_pedido ? { ...p, ...atualizado } : p)));
    setAberto((a) => (a && a.id_pedido === atualizado.id_pedido ? { ...a, ...atualizado } : a));
  };

  const avancar = async (p) => {
    setErro('');
    try {
      trocar(await api(`/admin/pedidos/${p.id_pedido}/status`, { metodo: 'PATCH', admin: true, corpo: { acao: 'avancar' } }));
    } catch (e) {
      setErro(e.message);
    }
  };

  const total = pedidos.filter((p) => p.status !== 'Cancelado').reduce((s, p) => s + p.valor_total, 0);

  return (
    <div>
      <header className="pagina-topo">
        <div>
          <h1>Pedidos</h1>
          <p className="texto-suave">
            {pedidos.length} pedidos, {moeda(total)} sem cancelados
          </p>
        </div>
      </header>

      <div className="filtros">
        <label className="campo">
          <span>Dia</span>
          <input type="date" value={f.data} onChange={(e) => setF({ ...f, data: e.target.value })} />
        </label>
        <label className="campo">
          <span>Marmitaria</span>
          <select value={f.marmitaria} onChange={(e) => setF({ ...f, marmitaria: e.target.value })}>
            <option value="">Todas</option>
            {marmitarias.map((m) => (
              <option key={m.id_estabelecimento} value={m.id_estabelecimento}>
                {m.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Status</span>
          <select value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })}>
            <option value="">Todos</option>
            {STATUS.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label className="campo">
          <span>Cliente ou nº</span>
          <input value={f.busca} placeholder="Nome, telefone ou número" onChange={(e) => setF({ ...f, busca: e.target.value })} />
        </label>
        {f.data && (
          <button className="btn-link" onClick={() => setF({ ...f, data: '' })}>
            Ver todos os dias
          </button>
        )}
      </div>

      {erro && <p className="alerta">{erro}</p>}

      <div className="tabela-rolagem">
        <table className="tabela">
          <thead>
            <tr>
              <th>Pedido</th>
              <th>Marmitaria</th>
              <th>Cliente</th>
              <th>Quando</th>
              <th>Status</th>
              <th>Total</th>
              <th aria-label="Ações" />
            </tr>
          </thead>
          <tbody>
            {pedidos.map((p) => {
              const acao = proximaAcao(p.status, p.tipo_atendimento);
              return (
                <tr key={p.id_pedido} className={p.status === 'Cancelado' ? 'linha-cancelada' : ''}>
                  <td>
                    <button className="btn-link" onClick={() => setAberto(p)}>
                      {numeroPedido(p.id_pedido)}
                    </button>
                  </td>
                  <td>{p.marmitaria}</td>
                  <td>{p.cliente}</td>
                  <td>
                    {dataCurta(p.data_hora_pedido)} {hora(p.data_hora_pedido)}
                  </td>
                  <td>
                    <span className={`selo selo-status st-${p.ordem_status}`}>{nomeStatus(p.status, p.tipo_atendimento)}</span>
                  </td>
                  <td>{moeda(p.valor_total)}</td>
                  <td className="acoes-tabela">
                    {acao && (
                      <button className="btn btn-verde btn-mini" onClick={() => avancar(p)}>
                        {acao}
                      </button>
                    )}
                    {p.status === 'Recebido' && (
                      <button className="btn-icone perigo" aria-label="Cancelar pedido" title="Cancelar" onClick={() => setCancelar(p)}>
                        ✕
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {pedidos.length === 0 && <p className="vazio">Nenhum pedido com esses filtros.</p>}
      </div>

      {aberto && (
        <Modal titulo={`Pedido ${numeroPedido(aberto.id_pedido)}`} aberto aoFechar={() => setAberto(null)}>
          <p className="texto-suave">
            {aberto.marmitaria} · {dataCurta(aberto.data_hora_pedido)} às {hora(aberto.data_hora_pedido)}
          </p>
          <div className="detalhe-pedido">
            {aberto.itens.map((i, n) => (
              <div className="linha-resumo" key={n}>
                <span>
                  {i.quantidade}× {i.nome}
                  {i.observacao && <span className="obs">{i.observacao}</span>}
                </span>
                <span>{moeda(i.quantidade * i.preco_unitario)}</span>
              </div>
            ))}
            <div className="linha-resumo total">
              <span>Total, {aberto.forma_pagamento}</span>
              <span>{moeda(aberto.valor_total)}</span>
            </div>
            <p>
              {aberto.cliente}, {aberto.telefone}
              <br />
              {aberto.tipo_atendimento === 'ENTREGA' ? `${aberto.endereco}, ${aberto.bairro}` : 'Retirada'}
            </p>
            {aberto.motivo_cancelamento && <p className="alerta">Cancelado: {aberto.motivo_cancelamento}</p>}
            <h3 className="sub">Histórico</h3>
            <ul className="historico">
              {aberto.historico.map((h, n) => (
                <li key={n}>
                  {hora(h.data_hora)} · {nomeStatus(h.status, aberto.tipo_atendimento)}
                </li>
              ))}
            </ul>
            <a href={aberto.link_acompanhamento} target="_blank" rel="noreferrer">
              Abrir a tela do cliente
            </a>
          </div>
        </Modal>
      )}
      {cancelar && (
        <ModalCancelar
          p={cancelar}
          aoFechar={() => setCancelar(null)}
          aoCancelar={(a) => {
            trocar(a);
            setCancelar(null);
          }}
        />
      )}
    </div>
  );
}

function ModalCancelar({ p, aoFechar, aoCancelar }) {
  const [motivo, setMotivo] = useState('');
  const [erro, setErro] = useState('');
  const enviar = async (e) => {
    e.preventDefault();
    try {
      aoCancelar(
        await api(`/admin/pedidos/${p.id_pedido}/status`, { metodo: 'PATCH', admin: true, corpo: { acao: 'cancelar', motivo } })
      );
    } catch (err) {
      setErro(err.message);
    }
  };
  return (
    <Modal titulo={`Cancelar ${numeroPedido(p.id_pedido)}`} aberto aoFechar={aoFechar} largura={440}>
      <form onSubmit={enviar}>
        <label className="campo">
          <span>Motivo do cancelamento</span>
          <input required value={motivo} onChange={(e) => setMotivo(e.target.value)} />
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
