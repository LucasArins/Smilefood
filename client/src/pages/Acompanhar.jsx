import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api } from '../api.js';
import { Sorriso } from '../components/Logo.jsx';
import { moeda, hora, numeroPedido, nomeStatus, linkWhatsApp, paraData } from '../util.js';

const ETAPAS = ['Recebido', 'Em preparo', 'Saiu para entrega', 'Entregue'];

// UC06 - Acompanhar pedido (Tela 3), atualiza sozinho via WebSocket
export default function Acompanhar() {
  const { id, assinatura } = useParams();
  const [pedido, setPedido] = useState(null);
  const [erro, setErro] = useState('');
  const [cancelando, setCancelando] = useState(false);

  useEffect(() => {
    api(`/publico/pedidos/${id}/${assinatura}`, { publico: true })
      .then(setPedido)
      .catch((e) => setErro(e.message));
    const socket = io({ auth: { pedido: id, assinatura } });
    socket.on('pedido:atualizado', (p) => setPedido((atual) => ({ ...atual, ...p })));
    return () => socket.disconnect();
  }, [id, assinatura]);

  if (erro)
    return (
      <div className="tela-aviso">
        <Sorriso tamanho={72} />
        <p>{erro}</p>
      </div>
    );
  if (!pedido) return <div className="tela-aviso">Carregando seu pedido…</div>;

  const loja = pedido.estabelecimento;
  const cancelado = pedido.status === 'Cancelado';
  const quando = (etapa) => pedido.historico.find((h) => h.status === etapa)?.data_hora;
  const previsao = (() => {
    if (pedido.tipo_atendimento !== 'ENTREGA' || !loja.tempo_entrega_max) return null;
    const d = paraData(pedido.data_hora_pedido);
    d.setMinutes(d.getMinutes() + loja.tempo_entrega_max);
    return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  })();

  const cancelar = async () => {
    if (!window.confirm('Cancelar este pedido?')) return;
    setCancelando(true);
    try {
      setPedido({ ...pedido, ...(await api(`/publico/pedidos/${id}/${assinatura}/cancelar`, { metodo: 'POST', publico: true })) });
    } catch (e) {
      alert(e.message);
    }
    setCancelando(false);
  };

  return (
    <div className="cliente acompanhar">
      <header className={`acompanhar-topo ${cancelado ? 'cancelado' : ''}`}>
        <Sorriso tamanho={64} fundo="#fff" cor={cancelado ? '#7A6F66' : '#24190F'} />
        <h1>
          Pedido {numeroPedido(pedido.id_pedido)} {cancelado ? 'cancelado' : 'enviado!'}
        </h1>
        <p>{loja.nome}</p>
      </header>

      <main className="checkout">
        {cancelado ? (
          <section className="bloco">
            <p>
              Cancelado às {hora(pedido.data_cancelamento)}.
              {pedido.motivo_cancelamento && <> Motivo: {pedido.motivo_cancelamento}.</>}
            </p>
          </section>
        ) : (
          <section className="bloco">
            <ol className="linha-tempo" aria-live="polite">
              {ETAPAS.map((etapa) => {
                const t = quando(etapa);
                const atual = pedido.status === etapa;
                return (
                  <li key={etapa} className={`${t ? 'feito' : ''} ${atual ? 'atual' : ''}`}>
                    <span className="marcador" aria-hidden="true" />
                    <div>
                      <strong>{nomeStatus(etapa, pedido.tipo_atendimento)}</strong>
                      {t && <span className="texto-suave">{hora(t)}</span>}
                      {etapa === 'Em preparo' && atual && previsao && (
                        <span className="texto-suave">previsão de entrega {previsao}</span>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </section>
        )}

        <section className="bloco">
          <h2>Resumo</h2>
          {pedido.itens.map((i, n) => (
            <div className="linha-resumo" key={n}>
              <span>
                {i.quantidade}× {i.nome}
                {i.observacao && <span className="obs">{i.observacao}</span>}
              </span>
              <span>{moeda(i.quantidade * i.preco_unitario)}</span>
            </div>
          ))}
          {pedido.tipo_atendimento === 'ENTREGA' && (
            <div className="linha-resumo">
              <span>Entrega ({pedido.bairro})</span>
              <span>{moeda(pedido.taxa_entrega)}</span>
            </div>
          )}
          <div className="linha-resumo total">
            <span>Total, {pedido.forma_pagamento}</span>
            <span>{moeda(pedido.valor_total)}</span>
          </div>
          {pedido.troco_para && <p className="texto-suave">Troco para {moeda(pedido.troco_para)}</p>}
          <p className="texto-suave">
            {pedido.tipo_atendimento === 'ENTREGA' ? `Entregar em ${pedido.endereco}` : 'Retirada no local'}
          </p>
        </section>

        <a
          className="btn btn-verde btn-grande-centro"
          href={linkWhatsApp(loja.telefone_whatsapp, `Oi! Sobre o meu pedido ${numeroPedido(pedido.id_pedido)}:`)}
        >
          Falar no WhatsApp
        </a>
        {pedido.status === 'Recebido' && (
          <button className="btn btn-perigo-claro btn-grande-centro" onClick={cancelar} disabled={cancelando}>
            {cancelando ? 'Cancelando…' : 'Cancelar pedido'}
          </button>
        )}
        {loja.token_link && (
          <p className="centro">
            <Link to={`/loja/${loja.id_estabelecimento}`}>Fazer outro pedido</Link>
          </p>
        )}
      </main>
    </div>
  );
}
