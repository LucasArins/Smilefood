import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api.js';
import { moeda, dataCurta } from '../../util.js';

export default function Visao() {
  const [d, setD] = useState(null);
  const [erro, setErro] = useState('');
  useEffect(() => {
    api('/admin/resumo', { admin: true }).then(setD).catch((e) => setErro(e.message));
  }, []);
  if (!d) return <p className="pagina-carregando">{erro || 'Carregando…'}</p>;
  const maxDia = Math.max(1, ...d.por_dia.map((x) => x.total));

  return (
    <div className="pagina-estreita relatorio">
      <header className="pagina-topo">
        <div>
          <h1>Visão geral da plataforma</h1>
          <p className="texto-suave">Todas as marmitarias, sem pedidos cancelados</p>
        </div>
      </header>

      <section className="numeros">
        <div>
          <strong>{moeda(d.hoje.total)}</strong>
          <span>vendido hoje ({d.hoje.pedidos} {d.hoje.pedidos === 1 ? 'pedido' : 'pedidos'})</span>
        </div>
        <div>
          <strong>{moeda(d.mes.total)}</strong>
          <span>vendido no mês ({d.mes.pedidos} {d.mes.pedidos === 1 ? 'pedido' : 'pedidos'})</span>
        </div>
        <div>
          <strong>{d.marmitarias.ativas}</strong>
          <span>
            marmitarias ativas ({d.marmitarias.mensal} no mensal, {d.marmitarias.gratis} no grátis)
            {d.marmitarias.bloqueadas ? `, ${d.marmitarias.bloqueadas} bloqueadas` : ''}
          </span>
        </div>
        <div>
          <strong>{moeda(d.receita_mensal_prevista)}</strong>
          <span>receita de assinaturas por mês</span>
        </div>
      </section>

      <section className="bloco">
        <h2>Vendas nos últimos 14 dias</h2>
        {d.por_dia.length === 0 ? (
          <p className="texto-suave">Nenhuma venda nos últimos 14 dias.</p>
        ) : (
          <div className="barras">
            {d.por_dia.map((x) => (
              <div key={x.data} className="barra" title={`${dataCurta(x.data)}: ${moeda(x.total)}`}>
                <span className="barra-valor">{moeda(x.total).replace(',00', '')}</span>
                <span className="barra-coluna" style={{ height: `${(x.total / maxDia) * 100}%` }} />
                <span className="barra-rotulo">{dataCurta(x.data)}</span>
              </div>
            ))}
          </div>
        )}
      </section>

      <div className="grade-2 grade-relatorio">
        <section className="bloco">
          <h2>Marmitarias que mais venderam no mês</h2>
          <ol className="ranking">
            {d.top.map((t) => (
              <li key={t.id_estabelecimento}>
                <div className="ranking-linha">
                  <span>{t.nome}</span>
                  <b>{moeda(t.total)}</b>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section className="bloco">
          <h2>Atalhos</h2>
          <div className="atalhos">
            <Link className="btn btn-claro" to="/admin/marmitarias">
              Gerenciar marmitarias
            </Link>
            <Link className="btn btn-claro" to="/admin/pedidos">
              Ver pedidos de hoje
            </Link>
            <Link className="btn btn-claro" to="/admin/clientes">
              Clientes ({d.clientes})
            </Link>
          </div>
        </section>
      </div>
    </div>
  );
}
