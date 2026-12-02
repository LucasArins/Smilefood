import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { moeda, dataCurta } from '../util.js';

const iso = (d) => {
  const z = new Date(d.getTime() - d.getTimezoneOffset() * 60000);
  return z.toISOString().slice(0, 10);
};

function periodo(tipo) {
  const hoje = new Date();
  if (tipo === 'hoje') return [iso(hoje), iso(hoje)];
  if (tipo === 'mes') return [iso(new Date(hoje.getFullYear(), hoje.getMonth(), 1)), iso(hoje)];
  const ini = new Date(hoje);
  ini.setDate(ini.getDate() - 6);
  return [iso(ini), iso(hoje)];
}

// UC12 - Emitir relatório de vendas (Tela 9). Cancelados não entram (RN06).
export default function Relatorios() {
  const [tipo, setTipo] = useState('semana');
  const [[inicio, fim], setDatas] = useState(periodo('semana'));
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');

  useEffect(() => {
    setErro('');
    api(`/relatorios/vendas?inicio=${inicio}&fim=${fim}`).then(setDados).catch((e) => setErro(e.message));
  }, [inicio, fim]);

  const escolher = (t) => {
    setTipo(t);
    if (t !== 'outro') setDatas(periodo(t));
  };

  const exportarCSV = () => {
    const linhas = [
      ['Relatório de vendas', `${inicio} a ${fim}`],
      [],
      ['Data', 'Pedidos', 'Faturamento', 'Ticket médio'],
      ...dados.por_dia.map((d) => [d.data, d.qtd_pedidos, d.total_vendido, d.ticket_medio]),
      [],
      ['Item', 'Quantidade', 'Valor'],
      ...dados.mais_vendidos.map((i) => [i.item, i.qtd_vendida, i.valor_vendido]),
      [],
      ['Forma de pagamento', 'Pedidos', 'Total'],
      ...dados.por_pagamento.map((p) => [p.forma_pagamento, p.qtd_pedidos, p.total]),
    ];
    const csv = linhas.map((l) => l.map((c) => `"${String(c ?? '').replace('.', ',')}"`).join(';')).join('\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `smilefood-vendas-${inicio}-a-${fim}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const maxDia = Math.max(1, ...(dados?.por_dia.map((d) => d.total_vendido) || [1]));
  const totalPag = dados?.por_pagamento.reduce((s, p) => s + p.total, 0) || 1;
  const maxItem = Math.max(1, ...(dados?.mais_vendidos.map((i) => i.qtd_vendida) || [1]));

  return (
    <div className="pagina-estreita relatorio">
      <header className="pagina-topo">
        <div>
          <h1>Relatório de vendas</h1>
          <p className="texto-suave">
            {dataCurta(inicio)} a {dataCurta(fim)}, sem pedidos cancelados
          </p>
        </div>
        {dados && dados.resumo.pedidos > 0 && (
          <div className="pagina-acoes nao-imprimir">
            <button className="btn btn-claro" onClick={exportarCSV}>
              Exportar planilha
            </button>
            <button className="btn btn-claro" onClick={() => window.print()}>
              Exportar PDF
            </button>
          </div>
        )}
      </header>

      <div className="filtro-periodo nao-imprimir">
        <div className="alternador">
          {[
            ['hoje', 'Hoje'],
            ['semana', '7 dias'],
            ['mes', 'Este mês'],
            ['outro', 'Outro período'],
          ].map(([k, r]) => (
            <button key={k} className={tipo === k ? 'ativo' : ''} onClick={() => escolher(k)}>
              {r}
            </button>
          ))}
        </div>
        {tipo === 'outro' && (
          <div className="grade-2">
            <label className="campo">
              <span>De</span>
              <input type="date" value={inicio} max={fim} onChange={(e) => setDatas([e.target.value, fim])} />
            </label>
            <label className="campo">
              <span>Até</span>
              <input type="date" value={fim} min={inicio} onChange={(e) => setDatas([inicio, e.target.value])} />
            </label>
          </div>
        )}
      </div>

      {erro && <p className="alerta">{erro}</p>}
      {dados && dados.resumo.pedidos === 0 && <div className="vazio-grande">Nenhuma venda neste período.</div>}

      {dados && dados.resumo.pedidos > 0 && (
        <>
          <section className="numeros">
            <div>
              <strong>{moeda(dados.resumo.faturamento)}</strong>
              <span>faturamento</span>
            </div>
            <div>
              <strong>{dados.resumo.pedidos}</strong>
              <span>pedidos</span>
            </div>
            <div>
              <strong>{moeda(dados.resumo.ticket_medio)}</strong>
              <span>ticket médio</span>
            </div>
            <div>
              <strong>{dados.resumo.cancelados}</strong>
              <span>cancelados ({moeda(dados.resumo.valor_cancelado)})</span>
            </div>
          </section>

          <section className="bloco">
            <h2>Vendas por dia</h2>
            <div className="barras" role="list">
              {dados.por_dia.map((d) => (
                <div key={d.data} className="barra" role="listitem" title={`${dataCurta(d.data)}: ${moeda(d.total_vendido)} em ${d.qtd_pedidos} pedidos`}>
                  <span className="barra-valor">{moeda(d.total_vendido).replace(',00', '')}</span>
                  <span className="barra-coluna" style={{ height: `${(d.total_vendido / maxDia) * 100}%` }} />
                  <span className="barra-rotulo">{dataCurta(d.data)}</span>
                </div>
              ))}
            </div>
          </section>

          <div className="grade-2 grade-relatorio">
            <section className="bloco">
              <h2>Mais vendidos</h2>
              <ol className="ranking">
                {dados.mais_vendidos.map((i) => (
                  <li key={i.item}>
                    <div className="ranking-linha">
                      <span>{i.item}</span>
                      <b>{i.qtd_vendida}</b>
                    </div>
                    <span className="trilho">
                      <span style={{ width: `${(i.qtd_vendida / maxItem) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="bloco">
              <h2>Por forma de pagamento</h2>
              <ul className="ranking">
                {dados.por_pagamento.map((p) => (
                  <li key={p.forma_pagamento}>
                    <div className="ranking-linha">
                      <span>{p.forma_pagamento}</span>
                      <b>
                        {Math.round((p.total / totalPag) * 100)}% <span className="texto-suave">{moeda(p.total)}</span>
                      </b>
                    </div>
                    <span className="trilho">
                      <span style={{ width: `${(p.total / totalPag) * 100}%` }} />
                    </span>
                  </li>
                ))}
              </ul>
              {dados.por_tipo.length > 0 && (
                <p className="texto-suave">
                  {dados.por_tipo.map((t) => `${t.qtd} ${t.tipo_atendimento === 'ENTREGA' ? 'entregas' : 'retiradas'}`).join(' e ')}
                </p>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
