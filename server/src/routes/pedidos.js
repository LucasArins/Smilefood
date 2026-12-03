import { Router } from 'express';
import { query, transacao } from '../db.js';
import { criarPedido, buscarPedidos, buscarPedido, mudarStatus, ErroValidacao } from '../servicos/pedidos.js';
import { avisarPainel, avisarCliente } from '../tempoReal.js';

// UC07 - Gerenciar pedidos | UC08 - Registrar pedido manual
const r = Router();

const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));

// Painel do dia (RF06/RF10)
r.get('/', async (req, res) => {
  const idEstab = req.usuario.id_estabelecimento;
  const data = dataValida(req.query.data) ? req.query.data : null;
  const pedidos = await buscarPedidos(
    `cd.id_estabelecimento = $1 AND p.data_hora_pedido::DATE = COALESCE($2::date, CURRENT_DATE)`,
    [idEstab, data]
  );
  const { rows: hoje } = await query('SELECT CURRENT_DATE AS data');
  res.json({ data: data || hoje[0].data, pedidos });
});

r.get('/:id', async (req, res) => {
  const p = await buscarPedido(req.params.id);
  if (!p || p.id_estabelecimento !== req.usuario.id_estabelecimento)
    return res.status(404).json({ erro: 'Pedido não encontrado.' });
  res.json(p);
});

// Pedido manual (telefone / balcão)
r.post('/', async (req, res) => {
  const idEstab = req.usuario.id_estabelecimento;
  const { rows } = await query(
    `SELECT id_cardapio_dia FROM cardapio_dia
      WHERE id_estabelecimento = $1 AND data_cardapio = CURRENT_DATE`,
    [idEstab]
  );
  if (!rows[0]) throw new ErroValidacao('Monte o cardápio de hoje antes de registrar pedidos.');
  const idPedido = await transacao((c) =>
    criarPedido(c, { ...req.body, id_cardapio_dia: rows[0].id_cardapio_dia, id_estabelecimento: idEstab })
  );
  const pedido = await buscarPedido(idPedido);
  avisarPainel(idEstab, 'pedido:novo', pedido);
  res.status(201).json(pedido);
});

// Muda o status (regras em servicos/pedidos.js → mudarStatus)
r.patch('/:id/status', async (req, res) => {
  const p = await buscarPedido(req.params.id);
  if (!p || p.id_estabelecimento !== req.usuario.id_estabelecimento)
    return res.status(404).json({ erro: 'Pedido não encontrado.' });
  const atualizado = await mudarStatus(p, req.body);
  avisarPainel(p.id_estabelecimento, 'pedido:atualizado', atualizado);
  avisarCliente(p.id_pedido, 'pedido:atualizado', atualizado);
  res.json(atualizado);
});

export default r;
