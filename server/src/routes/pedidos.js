import { Router } from 'express';
import { query, transacao } from '../db.js';
import { criarPedido, buscarPedidos, buscarPedido, ErroValidacao } from '../servicos/pedidos.js';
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

/**
 * Muda o status. RN: só avança para o próximo da sequência
 * Recebido → Em preparo → Saiu para entrega/Pronto → Entregue.
 * Cancelar só a partir de "Recebido" (RN05, trigger trg_pedido_validar_status).
 */
r.patch('/:id/status', async (req, res) => {
  const p = await buscarPedido(req.params.id);
  if (!p || p.id_estabelecimento !== req.usuario.id_estabelecimento)
    return res.status(404).json({ erro: 'Pedido não encontrado.' });

  if (req.body.acao === 'cancelar') {
    const motivo = String(req.body.motivo || '').trim();
    if (!motivo) throw new ErroValidacao('Informe o motivo do cancelamento.');
    await query(
      `UPDATE pedido SET id_status = (SELECT id_status FROM status_pedido WHERE nome = 'Cancelado'),
              motivo_cancelamento = $2
        WHERE id_pedido = $1`,
      [p.id_pedido, motivo.slice(0, 200)]
    );
  } else if (req.body.acao === 'avancar') {
    if (p.status === 'Cancelado' || p.status === 'Entregue')
      throw new ErroValidacao(`Pedido já está como "${p.status}".`);
    const { rows } = await query(
      `SELECT id_status FROM status_pedido
        WHERE ordem = $1 + 1 AND nome <> 'Cancelado'`,
      [p.ordem_status]
    );
    if (!rows[0]) throw new ErroValidacao('Não há próximo status.');
    await query('UPDATE pedido SET id_status = $2 WHERE id_pedido = $1', [p.id_pedido, rows[0].id_status]);
  } else {
    throw new ErroValidacao('Ação inválida.');
  }

  const atualizado = await buscarPedido(p.id_pedido);
  avisarPainel(p.id_estabelecimento, 'pedido:atualizado', atualizado);
  avisarCliente(p.id_pedido, 'pedido:atualizado', atualizado);
  res.json(atualizado);
});

export default r;
