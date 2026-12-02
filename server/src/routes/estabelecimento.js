import { Router } from 'express';
import { query } from '../db.js';
import { ErroValidacao, formatarTelefone, soDigitos } from '../servicos/pedidos.js';

// UC13 - Configurações do estabelecimento e bairros atendidos
const r = Router();

const hora = (h) => {
  if (!/^\d{2}:\d{2}$/.test(String(h || ''))) throw new ErroValidacao('Horário inválido (use HH:MM).');
  return h;
};
const numero = (v, msg) => {
  const n = Number(String(v ?? '').replace(',', '.'));
  if (!Number.isFinite(n) || n < 0) throw new ErroValidacao(msg);
  return Math.round(n * 100) / 100;
};
const inteiroOpcional = (v) => (v === '' || v === null || v === undefined ? null : parseInt(v, 10));

r.get('/', async (req, res) => {
  const { rows } = await query(
    `SELECT id_estabelecimento, nome, telefone_whatsapp,
            TO_CHAR(hora_abertura, 'HH24:MI') AS hora_abertura,
            TO_CHAR(hora_limite_pedidos, 'HH24:MI') AS hora_limite_pedidos,
            valor_minimo_entrega, tempo_entrega_min, tempo_entrega_max, ativo
       FROM estabelecimento WHERE id_estabelecimento = $1`,
    [req.usuario.id_estabelecimento]
  );
  res.json(rows[0]);
});

r.put('/', async (req, res) => {
  const b = req.body;
  const nome = String(b.nome || '').trim();
  if (!nome) throw new ErroValidacao('Informe o nome da marmitaria.');
  if (soDigitos(b.telefone_whatsapp).length < 10) throw new ErroValidacao('Informe o WhatsApp com DDD.');
  const { rows } = await query(
    `UPDATE estabelecimento
        SET nome = $2, telefone_whatsapp = $3, hora_abertura = $4, hora_limite_pedidos = $5,
            valor_minimo_entrega = $6, tempo_entrega_min = $7, tempo_entrega_max = $8
      WHERE id_estabelecimento = $1 RETURNING id_estabelecimento`,
    [
      req.usuario.id_estabelecimento,
      nome,
      formatarTelefone(b.telefone_whatsapp),
      hora(b.hora_abertura),
      hora(b.hora_limite_pedidos),
      numero(b.valor_minimo_entrega, 'Valor mínimo inválido.'),
      inteiroOpcional(b.tempo_entrega_min),
      inteiroOpcional(b.tempo_entrega_max),
    ]
  );
  res.json(rows[0]);
});

// ---------- Bairros ----------
r.get('/bairros', async (req, res) => {
  const { rows } = await query(
    `SELECT b.id_bairro, b.nome, b.taxa_entrega,
            EXISTS (SELECT 1 FROM pedido p WHERE p.id_bairro = b.id_bairro) AS tem_pedidos
       FROM bairro b WHERE b.id_estabelecimento = $1 ORDER BY b.nome`,
    [req.usuario.id_estabelecimento]
  );
  res.json(rows);
});

r.post('/bairros', async (req, res) => {
  const nome = String(req.body.nome || '').trim();
  if (!nome) throw new ErroValidacao('Informe o nome do bairro.');
  const { rows } = await query(
    'INSERT INTO bairro (id_estabelecimento, nome, taxa_entrega) VALUES ($1, $2, $3) RETURNING *',
    [req.usuario.id_estabelecimento, nome, numero(req.body.taxa_entrega, 'Taxa inválida.')]
  );
  res.status(201).json(rows[0]);
});

r.put('/bairros/:id', async (req, res) => {
  const nome = String(req.body.nome || '').trim();
  if (!nome) throw new ErroValidacao('Informe o nome do bairro.');
  const { rows } = await query(
    `UPDATE bairro SET nome = $3, taxa_entrega = $4
      WHERE id_bairro = $1 AND id_estabelecimento = $2 RETURNING *`,
    [req.params.id, req.usuario.id_estabelecimento, nome, numero(req.body.taxa_entrega, 'Taxa inválida.')]
  );
  if (!rows[0]) return res.status(404).json({ erro: 'Bairro não encontrado.' });
  res.json(rows[0]);
});

r.delete('/bairros/:id', async (req, res) => {
  const { rows } = await query('SELECT 1 FROM pedido WHERE id_bairro = $1 LIMIT 1', [req.params.id]);
  if (rows[0]) throw new ErroValidacao('Este bairro já tem pedidos e não pode ser removido. Você pode alterar a taxa.');
  await query('DELETE FROM bairro WHERE id_bairro = $1 AND id_estabelecimento = $2', [
    req.params.id,
    req.usuario.id_estabelecimento,
  ]);
  res.status(204).end();
});

export default r;
