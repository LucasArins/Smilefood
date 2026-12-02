import { Router } from 'express';
import crypto from 'node:crypto';
import { query, transacao } from '../db.js';
import { ErroValidacao } from '../servicos/pedidos.js';

// UC03 - Montar cardápio do dia (RF03)
const r = Router();

async function cardapioDeHoje(idEstab, executor = { query }) {
  const { rows } = await executor.query(
    `SELECT id_cardapio_dia, data_cardapio, token_link, publicado, data_publicacao
       FROM cardapio_dia WHERE id_estabelecimento = $1 AND data_cardapio = CURRENT_DATE`,
    [idEstab]
  );
  return rows[0] || null;
}

r.get('/hoje', async (req, res) => {
  const idEstab = req.usuario.id_estabelecimento;
  const cardapio = await cardapioDeHoje(idEstab);
  const { rows: itens } = await query(
    `SELECT i.id_item, i.nome, i.descricao, i.preco, i.esgotado, c.nome AS categoria,
            ${cardapio ? 'EXISTS (SELECT 1 FROM cardapio_dia_item x WHERE x.id_cardapio_dia = $2 AND x.id_item = i.id_item)' : 'FALSE'} AS no_cardapio,
            -- Sugestão: média vendida desse item no mesmo dia da semana (RF18)
            (SELECT ROUND(AVG(v.qtd))
               FROM (SELECT SUM(ip.quantidade) AS qtd
                       FROM item_pedido ip
                       JOIN pedido p ON p.id_pedido = ip.id_pedido
                       JOIN status_pedido s ON s.id_status = p.id_status
                      WHERE ip.id_item = i.id_item AND s.nome <> 'Cancelado'
                        AND EXTRACT(DOW FROM p.data_hora_pedido) = EXTRACT(DOW FROM CURRENT_DATE)
                      GROUP BY p.data_hora_pedido::DATE) v) AS media_dia_semana
       FROM item_cardapio i
       JOIN categoria c ON c.id_categoria = i.id_categoria
      WHERE i.id_estabelecimento = $1 AND i.ativo
      ORDER BY c.id_categoria, i.nome`,
    cardapio ? [idEstab, cardapio.id_cardapio_dia] : [idEstab]
  );
  // Se ainda não há cardápio hoje, sugere os itens do último cardápio montado
  if (!cardapio) {
    const { rows: ult } = await query(
      `SELECT cdi.id_item FROM cardapio_dia_item cdi
        WHERE cdi.id_cardapio_dia = (SELECT id_cardapio_dia FROM cardapio_dia
                                      WHERE id_estabelecimento = $1
                                      ORDER BY data_cardapio DESC LIMIT 1)`,
      [idEstab]
    );
    const anteriores = new Set(ult.map((x) => x.id_item));
    itens.forEach((i) => (i.no_cardapio = anteriores.has(i.id_item)));
  }
  const { rows: hoje } = await query(`SELECT CURRENT_DATE AS data`);
  res.json({ data: hoje[0].data, cardapio, itens });
});

// Salva (e opcionalmente publica) o cardápio de hoje
r.put('/hoje', async (req, res) => {
  const idEstab = req.usuario.id_estabelecimento;
  const ids = (req.body.itens || []).map((x) => parseInt(x, 10)).filter(Boolean);
  const publicar = !!req.body.publicar;
  if (publicar && ids.length === 0) throw new ErroValidacao('Escolha pelo menos um item para publicar.');

  const cardapio = await transacao(async (c) => {
    let atual = await cardapioDeHoje(idEstab, c);
    if (!atual) {
      const token = crypto.randomBytes(16).toString('hex');
      const { rows } = await c.query(
        `INSERT INTO cardapio_dia (id_estabelecimento, data_cardapio, token_link)
         VALUES ($1, CURRENT_DATE, $2)
         RETURNING id_cardapio_dia, data_cardapio, token_link, publicado, data_publicacao`,
        [idEstab, token]
      );
      atual = rows[0];
    }
    // Só itens deste estabelecimento (RNF08)
    const { rows: validos } = await c.query(
      'SELECT id_item FROM item_cardapio WHERE id_estabelecimento = $1 AND ativo AND id_item = ANY($2::int[])',
      [idEstab, ids]
    );
    const validosIds = validos.map((v) => v.id_item);
    await c.query(
      'DELETE FROM cardapio_dia_item WHERE id_cardapio_dia = $1 AND NOT (id_item = ANY($2::int[]))',
      [atual.id_cardapio_dia, validosIds]
    );
    await c.query(
      `INSERT INTO cardapio_dia_item (id_cardapio_dia, id_item)
       SELECT $1, UNNEST($2::int[]) ON CONFLICT DO NOTHING`,
      [atual.id_cardapio_dia, validosIds]
    );
    if (publicar) {
      const { rows } = await c.query(
        `UPDATE cardapio_dia SET publicado = TRUE, data_publicacao = COALESCE(data_publicacao, NOW())
          WHERE id_cardapio_dia = $1
          RETURNING id_cardapio_dia, data_cardapio, token_link, publicado, data_publicacao`,
        [atual.id_cardapio_dia]
      );
      atual = rows[0];
    }
    return atual;
  });
  res.json({ cardapio });
});

// Tira o cardápio do ar (despublica)
r.post('/hoje/despublicar', async (req, res) => {
  await query(
    `UPDATE cardapio_dia SET publicado = FALSE
      WHERE id_estabelecimento = $1 AND data_cardapio = CURRENT_DATE`,
    [req.usuario.id_estabelecimento]
  );
  res.json({ ok: true });
});

export default r;
