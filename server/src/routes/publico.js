import { Router } from 'express';
import { query, transacao } from '../db.js';
import { conferirAssinatura, assinaturaPedido } from '../auth.js';
import { criarPedido, buscarPedido, soDigitos, ErroValidacao } from '../servicos/pedidos.js';
import { avisarPainel, avisarCliente } from '../tempoReal.js';

// Rotas abertas ao cliente: sem login (RNF01 / RNF02)
const r = Router();

const camposEstab = `e.id_estabelecimento, e.nome, e.telefone_whatsapp,
  TO_CHAR(e.hora_abertura, 'HH24:MI') AS hora_abertura,
  TO_CHAR(e.hora_limite_pedidos, 'HH24:MI') AS hora_limite_pedidos,
  e.valor_minimo_entrega, e.tempo_entrega_min, e.tempo_entrega_max, e.ativo`;

async function cardapioPorToken(token) {
  const { rows } = await query(
    `SELECT cd.id_cardapio_dia, cd.data_cardapio, cd.publicado, ${camposEstab},
            (cd.data_cardapio = CURRENT_DATE) AS e_hoje,
            (cd.data_cardapio = CURRENT_DATE AND e.ativo
              AND LOCALTIME BETWEEN e.hora_abertura AND e.hora_limite_pedidos) AS aberto
       FROM cardapio_dia cd
       JOIN estabelecimento e ON e.id_estabelecimento = cd.id_estabelecimento
      WHERE cd.token_link = $1 AND cd.publicado AND e.ativo`,
    [token]
  );
  return rows[0] || null;
}

r.get('/formas-pagamento', async (req, res) => {
  const { rows } = await query('SELECT * FROM forma_pagamento ORDER BY id_forma_pagamento');
  res.json(rows);
});

// Link fixo da marmitaria: leva sempre ao cardápio publicado de hoje
r.get('/loja/:id', async (req, res) => {
  const { rows } = await query(
    `SELECT ${camposEstab},
            (SELECT token_link FROM cardapio_dia cd
              WHERE cd.id_estabelecimento = e.id_estabelecimento
                AND cd.data_cardapio = CURRENT_DATE AND cd.publicado) AS token_hoje
       FROM estabelecimento e WHERE e.id_estabelecimento = $1 AND e.ativo`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ erro: 'Marmitaria não encontrada.' });
  res.json(rows[0]);
});

// UC04 - Consultar cardápio (RF05)
r.get('/cardapio/:token', async (req, res) => {
  const cd = await cardapioPorToken(req.params.token);
  if (!cd) return res.status(404).json({ erro: 'Cardápio não encontrado ou ainda não publicado.' });

  const { rows: itens } = await query(
    `SELECT i.id_item, i.nome, i.descricao, i.preco, i.esgotado, c.id_categoria, c.nome AS categoria
       FROM cardapio_dia_item cdi
       JOIN item_cardapio i ON i.id_item = cdi.id_item
       JOIN categoria c ON c.id_categoria = i.id_categoria
      WHERE cdi.id_cardapio_dia = $1 AND i.ativo
      ORDER BY c.id_categoria, i.esgotado, i.nome`,
    [cd.id_cardapio_dia]
  );
  const categorias = [];
  for (const it of itens) {
    let cat = categorias.find((c) => c.id_categoria === it.id_categoria);
    if (!cat) categorias.push((cat = { id_categoria: it.id_categoria, nome: it.categoria, itens: [] }));
    cat.itens.push(it);
  }
  const { rows: bairros } = await query(
    'SELECT id_bairro, nome, taxa_entrega FROM bairro WHERE id_estabelecimento = $1 ORDER BY nome',
    [cd.id_estabelecimento]
  );
  const { rows: formas } = await query('SELECT * FROM forma_pagamento ORDER BY id_forma_pagamento');
  const { id_cardapio_dia, ...resto } = cd;
  res.json({ ...resto, categorias, bairros, formas_pagamento: formas });
});

// RN07: o cliente é reconhecido pelo telefone (preenche os dados salvos)
r.get('/cardapio/:token/cliente', async (req, res) => {
  const cd = await cardapioPorToken(req.params.token);
  const fone = soDigitos(req.query.telefone);
  if (!cd || fone.length < 10) return res.json(null);
  const { rows } = await query(
    `SELECT c.nome, p.endereco, p.id_bairro
       FROM cliente c
       JOIN pedido p ON p.id_cliente = c.id_cliente
       JOIN cardapio_dia cd ON cd.id_cardapio_dia = p.id_cardapio_dia
      WHERE regexp_replace(c.telefone, '\\D', '', 'g') = $1
        AND cd.id_estabelecimento = $2 AND c.consentimento_lgpd
      ORDER BY p.data_hora_pedido DESC LIMIT 1`,
    [fone, cd.id_estabelecimento]
  );
  res.json(rows[0] || null);
});

// UC05 - Realizar pedido
r.post('/cardapio/:token/pedidos', async (req, res) => {
  const cd = await cardapioPorToken(req.params.token);
  if (!cd) return res.status(404).json({ erro: 'Cardápio não encontrado.' });
  if (!cd.e_hoje) throw new ErroValidacao('Este cardápio não é de hoje. Peça o link atualizado.');
  if (!req.body.consentimento)
    throw new ErroValidacao('Para enviar o pedido, aceite o uso dos seus dados (LGPD).');

  const idPedido = await transacao((c) =>
    criarPedido(c, { ...req.body, id_cardapio_dia: cd.id_cardapio_dia, id_estabelecimento: cd.id_estabelecimento })
  );
  const pedido = await buscarPedido(idPedido);
  avisarPainel(cd.id_estabelecimento, 'pedido:novo', pedido); // RF10
  res.status(201).json({
    id_pedido: idPedido,
    link_acompanhamento: `/acompanhar/${idPedido}/${assinaturaPedido(idPedido)}`,
  });
});

// UC06 - Acompanhar pedido
async function pedidoDoLink(req, res) {
  const { id, assinatura } = req.params;
  if (!conferirAssinatura(id, assinatura)) {
    res.status(404).json({ erro: 'Pedido não encontrado.' });
    return null;
  }
  const pedido = await buscarPedido(id);
  if (!pedido) res.status(404).json({ erro: 'Pedido não encontrado.' });
  return pedido;
}

r.get('/pedidos/:id/:assinatura', async (req, res) => {
  const pedido = await pedidoDoLink(req, res);
  if (!pedido) return;
  const { rows } = await query(
    `SELECT ${camposEstab}, cd.token_link
       FROM estabelecimento e JOIN cardapio_dia cd ON cd.id_estabelecimento = e.id_estabelecimento
      WHERE cd.id_cardapio_dia = $1`,
    [pedido.id_cardapio_dia]
  );
  res.json({ ...pedido, estabelecimento: rows[0] });
});

// Cliente cancela enquanto o status é "Recebido" (RN05 garantida pelo trigger)
r.post('/pedidos/:id/:assinatura/cancelar', async (req, res) => {
  const pedido = await pedidoDoLink(req, res);
  if (!pedido) return;
  await query(
    `UPDATE pedido SET id_status = (SELECT id_status FROM status_pedido WHERE nome = 'Cancelado'),
            motivo_cancelamento = 'Cancelado pelo cliente'
      WHERE id_pedido = $1`,
    [pedido.id_pedido]
  );
  const atualizado = await buscarPedido(pedido.id_pedido);
  avisarPainel(pedido.id_estabelecimento, 'pedido:atualizado', atualizado);
  avisarCliente(pedido.id_pedido, 'pedido:atualizado', atualizado);
  res.json(atualizado);
});

export default r;
