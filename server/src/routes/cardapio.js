import { Router } from 'express';
import { query } from '../db.js';
import { ErroValidacao } from '../servicos/pedidos.js';

// UC02 - Manter cardápio (categorias e itens)
const r = Router();

const preco = (v) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) throw new ErroValidacao('Informe um preço válido.');
  return Math.round(n * 100) / 100;
};

// ---------- Categorias ----------
r.get('/categorias', async (req, res) => {
  const { rows } = await query(
    `SELECT c.id_categoria, c.nome,
            (SELECT COUNT(*) FROM item_cardapio i WHERE i.id_categoria = c.id_categoria AND i.ativo) AS qtd_itens
       FROM categoria c WHERE c.id_estabelecimento = $1 ORDER BY c.id_categoria`,
    [req.usuario.id_estabelecimento]
  );
  res.json(rows);
});

r.post('/categorias', async (req, res) => {
  const nome = String(req.body.nome || '').trim();
  if (!nome) throw new ErroValidacao('Informe o nome da categoria.');
  const { rows } = await query(
    'INSERT INTO categoria (id_estabelecimento, nome) VALUES ($1, $2) RETURNING *',
    [req.usuario.id_estabelecimento, nome]
  );
  res.status(201).json(rows[0]);
});

r.put('/categorias/:id', async (req, res) => {
  const nome = String(req.body.nome || '').trim();
  if (!nome) throw new ErroValidacao('Informe o nome da categoria.');
  const { rows } = await query(
    'UPDATE categoria SET nome = $3 WHERE id_categoria = $1 AND id_estabelecimento = $2 RETURNING *',
    [req.params.id, req.usuario.id_estabelecimento, nome]
  );
  if (!rows[0]) return res.status(404).json({ erro: 'Categoria não encontrada.' });
  res.json(rows[0]);
});

r.delete('/categorias/:id', async (req, res) => {
  const { rows } = await query('SELECT COUNT(*) AS n FROM item_cardapio WHERE id_categoria = $1', [
    req.params.id,
  ]);
  if (rows[0].n > 0) throw new ErroValidacao('Mova ou exclua os itens desta categoria antes de removê-la.');
  await query('DELETE FROM categoria WHERE id_categoria = $1 AND id_estabelecimento = $2', [
    req.params.id,
    req.usuario.id_estabelecimento,
  ]);
  res.status(204).end();
});

// ---------- Itens ----------
r.get('/itens', async (req, res) => {
  const { rows } = await query(
    `SELECT i.id_item, i.id_categoria, c.nome AS categoria, i.nome, i.descricao, i.preco,
            i.esgotado, i.ativo,
            EXISTS (SELECT 1 FROM item_pedido ip WHERE ip.id_item = i.id_item) AS tem_pedidos
       FROM item_cardapio i
       JOIN categoria c ON c.id_categoria = i.id_categoria
      WHERE i.id_estabelecimento = $1
      ORDER BY i.ativo DESC, c.id_categoria, i.nome`,
    [req.usuario.id_estabelecimento]
  );
  res.json(rows);
});

async function validarItem(body, idEstab) {
  const nome = String(body.nome || '').trim();
  if (!nome) throw new ErroValidacao('Informe o nome do item.');
  const { rows } = await query(
    'SELECT 1 FROM categoria WHERE id_categoria = $1 AND id_estabelecimento = $2',
    [body.id_categoria, idEstab]
  );
  if (!rows[0]) throw new ErroValidacao('Escolha uma categoria.');
  return {
    nome,
    descricao: String(body.descricao || '').trim() || null,
    preco: preco(body.preco),
    id_categoria: body.id_categoria,
  };
}

r.post('/itens', async (req, res) => {
  const d = await validarItem(req.body, req.usuario.id_estabelecimento);
  const { rows } = await query(
    `INSERT INTO item_cardapio (id_estabelecimento, id_categoria, nome, descricao, preco)
     VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.usuario.id_estabelecimento, d.id_categoria, d.nome, d.descricao, d.preco]
  );
  res.status(201).json(rows[0]);
});

// Alterar o preço vale só para pedidos futuros: item_pedido guarda o preço do momento.
r.put('/itens/:id', async (req, res) => {
  const d = await validarItem(req.body, req.usuario.id_estabelecimento);
  const { rows } = await query(
    `UPDATE item_cardapio SET id_categoria = $3, nome = $4, descricao = $5, preco = $6
      WHERE id_item = $1 AND id_estabelecimento = $2 RETURNING *`,
    [req.params.id, req.usuario.id_estabelecimento, d.id_categoria, d.nome, d.descricao, d.preco]
  );
  if (!rows[0]) return res.status(404).json({ erro: 'Item não encontrado.' });
  res.json(rows[0]);
});

// Marcar como esgotado / disponível (RN04) ou ativar / desativar
r.patch('/itens/:id', async (req, res) => {
  const campos = [];
  const valores = [req.params.id, req.usuario.id_estabelecimento];
  for (const campo of ['esgotado', 'ativo']) {
    if (typeof req.body[campo] === 'boolean') {
      valores.push(req.body[campo]);
      campos.push(`${campo} = $${valores.length}`);
    }
  }
  if (!campos.length) throw new ErroValidacao('Nada para alterar.');
  const { rows } = await query(
    `UPDATE item_cardapio SET ${campos.join(', ')}
      WHERE id_item = $1 AND id_estabelecimento = $2 RETURNING *`,
    valores
  );
  if (!rows[0]) return res.status(404).json({ erro: 'Item não encontrado.' });
  res.json(rows[0]);
});

// Itens com pedidos são só desativados, para manter o histórico (UC02, 3b)
r.delete('/itens/:id', async (req, res) => {
  const { id } = req.params;
  const idEstab = req.usuario.id_estabelecimento;
  const { rows } = await query(
    `SELECT EXISTS (SELECT 1 FROM item_pedido WHERE id_item = $1) AS tem_pedidos
       FROM item_cardapio WHERE id_item = $1 AND id_estabelecimento = $2`,
    [id, idEstab]
  );
  if (!rows[0]) return res.status(404).json({ erro: 'Item não encontrado.' });
  if (rows[0].tem_pedidos) {
    await query('UPDATE item_cardapio SET ativo = FALSE WHERE id_item = $1', [id]);
    return res.json({ desativado: true });
  }
  await query('DELETE FROM cardapio_dia_item WHERE id_item = $1', [id]);
  await query('DELETE FROM item_cardapio WHERE id_item = $1', [id]);
  res.json({ excluido: true });
});

export default r;
