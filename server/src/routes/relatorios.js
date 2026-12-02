import { Router } from 'express';
import { query } from '../db.js';

// UC12 - Emitir relatório de vendas (RF09). Usa as views do banco (RN06: sem cancelados).
const r = Router();

const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

r.get('/vendas', async (req, res) => {
  const idEstab = req.usuario.id_estabelecimento;
  const inicio = dataValida(req.query.inicio) ? req.query.inicio : null;
  const fim = dataValida(req.query.fim) ? req.query.fim : null;
  const p = [idEstab, inicio, fim];
  const periodo = `id_estabelecimento = $1
    AND data BETWEEN COALESCE($2::date, CURRENT_DATE - 6) AND COALESCE($3::date, CURRENT_DATE)`;

  const [porDia, itens, pagamentos, cancelados, tipos, datas] = await Promise.all([
    query(
      `SELECT data, qtd_pedidos, total_vendido, ticket_medio
         FROM vw_vendas_diarias WHERE ${periodo} ORDER BY data`,
      p
    ),
    query(
      `SELECT item, SUM(qtd_vendida)::int AS qtd_vendida, SUM(valor_vendido) AS valor_vendido
         FROM vw_itens_mais_vendidos WHERE ${periodo}
        GROUP BY item ORDER BY qtd_vendida DESC, valor_vendido DESC LIMIT 10`,
      p
    ),
    query(
      `SELECT forma_pagamento, SUM(qtd_pedidos)::int AS qtd_pedidos, SUM(total) AS total
         FROM vw_vendas_por_pagamento WHERE ${periodo}
        GROUP BY forma_pagamento ORDER BY total DESC`,
      p
    ),
    query(
      `SELECT COUNT(*)::int AS qtd, COALESCE(SUM(p.valor_total), 0) AS total
         FROM pedido p
         JOIN cardapio_dia cd ON cd.id_cardapio_dia = p.id_cardapio_dia
         JOIN status_pedido s ON s.id_status = p.id_status
        WHERE s.nome = 'Cancelado' AND cd.id_estabelecimento = $1
          AND p.data_hora_pedido::date BETWEEN COALESCE($2::date, CURRENT_DATE - 6)
                                           AND COALESCE($3::date, CURRENT_DATE)`,
      p
    ),
    query(
      `SELECT p.tipo_atendimento, COUNT(*)::int AS qtd
         FROM pedido p
         JOIN cardapio_dia cd ON cd.id_cardapio_dia = p.id_cardapio_dia
         JOIN status_pedido s ON s.id_status = p.id_status
        WHERE s.nome <> 'Cancelado' AND cd.id_estabelecimento = $1
          AND p.data_hora_pedido::date BETWEEN COALESCE($2::date, CURRENT_DATE - 6)
                                           AND COALESCE($3::date, CURRENT_DATE)
        GROUP BY p.tipo_atendimento`,
      p
    ),
    query(
      `SELECT COALESCE($1::date, CURRENT_DATE - 6) AS inicio, COALESCE($2::date, CURRENT_DATE) AS fim`,
      [inicio, fim]
    ),
  ]);

  const faturamento = porDia.rows.reduce((s, d) => s + d.total_vendido, 0);
  const pedidos = porDia.rows.reduce((s, d) => s + d.qtd_pedidos, 0);
  res.json({
    inicio: datas.rows[0].inicio,
    fim: datas.rows[0].fim,
    resumo: {
      faturamento: Math.round(faturamento * 100) / 100,
      pedidos,
      ticket_medio: pedidos ? Math.round((faturamento / pedidos) * 100) / 100 : 0,
      cancelados: cancelados.rows[0].qtd,
      valor_cancelado: cancelados.rows[0].total,
    },
    por_dia: porDia.rows,
    mais_vendidos: itens.rows,
    por_pagamento: pagamentos.rows,
    por_tipo: tipos.rows,
  });
});

// Resumo rápido do dia para o topo do painel
r.get('/hoje', async (req, res) => {
  const { rows } = await query(
    `SELECT COALESCE(SUM(qtd_pedidos), 0)::int AS pedidos, COALESCE(SUM(total_vendido), 0) AS total
       FROM vw_vendas_diarias WHERE id_estabelecimento = $1 AND data = CURRENT_DATE`,
    [req.usuario.id_estabelecimento]
  );
  res.json(rows[0]);
});

export default r;
