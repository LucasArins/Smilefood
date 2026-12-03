import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, transacao } from '../db.js';
import { gerarToken } from '../auth.js';
import {
  ErroValidacao,
  buscarPedidos,
  buscarPedido,
  mudarStatus,
  formatarTelefone,
  soDigitos,
} from '../servicos/pedidos.js';
import { avisarPainel, avisarCliente } from '../tempoReal.js';

// Administração da plataforma SmileFood: acesso a todas as marmitarias
const r = Router();

const dataValida = (d) => /^\d{4}-\d{2}-\d{2}$/.test(String(d || ''));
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
const emailValido = (e) => /^\S+@\S+\.\S+$/.test(e);

// ---------------------------------------------------------------- Visão geral
r.get('/resumo', async (req, res) => {
  const [estab, hoje, mes, clientes, porDia, topLojas] = await Promise.all([
    query(`SELECT COUNT(*)::int AS total,
                  COUNT(*) FILTER (WHERE ativo)::int AS ativas,
                  COUNT(*) FILTER (WHERE NOT ativo)::int AS bloqueadas,
                  COUNT(*) FILTER (WHERE plano = 'MENSAL' AND ativo)::int AS mensal,
                  COUNT(*) FILTER (WHERE plano = 'GRATIS' AND ativo)::int AS gratis
             FROM estabelecimento`),
    query(`SELECT COALESCE(SUM(qtd_pedidos), 0)::int AS pedidos, COALESCE(SUM(total_vendido), 0) AS total
             FROM vw_vendas_diarias WHERE data = CURRENT_DATE`),
    query(`SELECT COALESCE(SUM(qtd_pedidos), 0)::int AS pedidos, COALESCE(SUM(total_vendido), 0) AS total
             FROM vw_vendas_diarias WHERE DATE_TRUNC('month', data) = DATE_TRUNC('month', CURRENT_DATE)`),
    query(`SELECT COUNT(*)::int AS total FROM cliente`),
    query(`SELECT data, SUM(qtd_pedidos)::int AS pedidos, SUM(total_vendido) AS total
             FROM vw_vendas_diarias WHERE data >= CURRENT_DATE - 13
            GROUP BY data ORDER BY data`),
    query(`SELECT e.id_estabelecimento, e.nome, COALESCE(SUM(v.qtd_pedidos), 0)::int AS pedidos,
                  COALESCE(SUM(v.total_vendido), 0) AS total
             FROM estabelecimento e
             LEFT JOIN vw_vendas_diarias v ON v.id_estabelecimento = e.id_estabelecimento
                  AND DATE_TRUNC('month', v.data) = DATE_TRUNC('month', CURRENT_DATE)
            GROUP BY e.id_estabelecimento, e.nome ORDER BY total DESC LIMIT 5`),
  ]);
  res.json({
    marmitarias: estab.rows[0],
    hoje: hoje.rows[0],
    mes: mes.rows[0],
    clientes: clientes.rows[0].total,
    por_dia: porDia.rows,
    top: topLojas.rows,
    receita_mensal_prevista: estab.rows[0].mensal * 59.9,
  });
});

// ---------------------------------------------------------------- Marmitarias
const sqlMarmitarias = `
  SELECT e.id_estabelecimento, e.nome, e.telefone_whatsapp, e.plano, e.ativo, e.data_cadastro,
         TO_CHAR(e.hora_abertura, 'HH24:MI') AS hora_abertura,
         TO_CHAR(e.hora_limite_pedidos, 'HH24:MI') AS hora_limite_pedidos,
         e.valor_minimo_entrega, e.tempo_entrega_min, e.tempo_entrega_max,
         p.id_proprietario, p.nome AS dono, p.email, p.telefone AS telefone_dono,
         (SELECT COUNT(*) FROM pedido pe
            JOIN cardapio_dia cd ON cd.id_cardapio_dia = pe.id_cardapio_dia
            JOIN status_pedido s ON s.id_status = pe.id_status
           WHERE cd.id_estabelecimento = e.id_estabelecimento AND s.nome <> 'Cancelado'
             AND DATE_TRUNC('month', pe.data_hora_pedido) = DATE_TRUNC('month', CURRENT_DATE))::int AS pedidos_mes,
         (SELECT COALESCE(SUM(v.total_vendido), 0) FROM vw_vendas_diarias v
           WHERE v.id_estabelecimento = e.id_estabelecimento
             AND DATE_TRUNC('month', v.data) = DATE_TRUNC('month', CURRENT_DATE)) AS faturamento_mes,
         (SELECT COUNT(*) FROM pedido pe JOIN cardapio_dia cd ON cd.id_cardapio_dia = pe.id_cardapio_dia
           WHERE cd.id_estabelecimento = e.id_estabelecimento)::int AS pedidos_total,
         (SELECT COUNT(*) FROM item_cardapio i WHERE i.id_estabelecimento = e.id_estabelecimento AND i.ativo)::int AS itens
    FROM estabelecimento e
    JOIN proprietario p ON p.id_proprietario = e.id_proprietario`;

r.get('/marmitarias', async (req, res) => {
  const { rows } = await query(`${sqlMarmitarias} ORDER BY e.ativo DESC, e.nome`);
  res.json(rows);
});

r.get('/marmitarias/:id', async (req, res) => {
  const { rows } = await query(`${sqlMarmitarias} WHERE e.id_estabelecimento = $1`, [req.params.id]);
  if (!rows[0]) return res.status(404).json({ erro: 'Marmitaria não encontrada.' });
  res.json(rows[0]);
});

// Criar marmitaria + dono
r.post('/marmitarias', async (req, res) => {
  const b = req.body;
  const nome = String(b.nome || '').trim();
  const dono = String(b.dono || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  const senha = String(b.senha || '');
  if (!nome || !dono) throw new ErroValidacao('Preencha o nome da marmitaria e do dono.');
  if (!emailValido(email)) throw new ErroValidacao('Informe um e-mail válido.');
  if (senha.length < 6) throw new ErroValidacao('A senha precisa ter pelo menos 6 caracteres.');
  if (soDigitos(b.telefone_whatsapp).length < 10) throw new ErroValidacao('Informe o WhatsApp com DDD.');
  const plano = b.plano === 'MENSAL' ? 'MENSAL' : 'GRATIS';
  const hash = await bcrypt.hash(senha, 12);
  const id = await transacao(async (c) => {
    const { rows: p } = await c.query(
      'INSERT INTO proprietario (nome, email, senha_hash) VALUES ($1, $2, $3) RETURNING id_proprietario',
      [dono, email, hash]
    );
    const { rows: e } = await c.query(
      `INSERT INTO estabelecimento (id_proprietario, nome, telefone_whatsapp, hora_abertura,
                                    hora_limite_pedidos, tempo_entrega_min, tempo_entrega_max, plano)
       VALUES ($1, $2, $3, '10:00', '14:00', 30, 45, $4) RETURNING id_estabelecimento`,
      [p[0].id_proprietario, nome, formatarTelefone(b.telefone_whatsapp), plano]
    );
    await c.query(
      `INSERT INTO categoria (id_estabelecimento, nome) VALUES ($1, 'Marmitas'), ($1, 'Bebidas'), ($1, 'Sobremesas')`,
      [e[0].id_estabelecimento]
    );
    return e[0].id_estabelecimento;
  });
  res.status(201).json({ id_estabelecimento: id });
});

// Editar tudo: dados, horário, plano, bloqueio e dados do dono
r.put('/marmitarias/:id', async (req, res) => {
  const b = req.body;
  const nome = String(b.nome || '').trim();
  const dono = String(b.dono || '').trim();
  const email = String(b.email || '').trim().toLowerCase();
  if (!nome || !dono) throw new ErroValidacao('Preencha o nome da marmitaria e do dono.');
  if (!emailValido(email)) throw new ErroValidacao('Informe um e-mail válido.');
  if (soDigitos(b.telefone_whatsapp).length < 10) throw new ErroValidacao('Informe o WhatsApp com DDD.');
  if (!['GRATIS', 'MENSAL'].includes(b.plano)) throw new ErroValidacao('Escolha o plano.');

  await transacao(async (c) => {
    const { rows } = await c.query(
      `UPDATE estabelecimento
          SET nome = $2, telefone_whatsapp = $3, hora_abertura = $4, hora_limite_pedidos = $5,
              valor_minimo_entrega = $6, tempo_entrega_min = $7, tempo_entrega_max = $8,
              plano = $9, ativo = $10
        WHERE id_estabelecimento = $1 RETURNING id_proprietario`,
      [
        req.params.id,
        nome,
        formatarTelefone(b.telefone_whatsapp),
        hora(b.hora_abertura),
        hora(b.hora_limite_pedidos),
        numero(b.valor_minimo_entrega, 'Valor mínimo inválido.'),
        inteiroOpcional(b.tempo_entrega_min),
        inteiroOpcional(b.tempo_entrega_max),
        b.plano,
        b.ativo !== false,
      ]
    );
    if (!rows[0]) throw new ErroValidacao('Marmitaria não encontrada.');
    await c.query('UPDATE proprietario SET nome = $2, email = $3, telefone = $4 WHERE id_proprietario = $1', [
      rows[0].id_proprietario,
      dono,
      email,
      b.telefone_dono ? formatarTelefone(b.telefone_dono) : null,
    ]);
  });
  const { rows } = await query(`${sqlMarmitarias} WHERE e.id_estabelecimento = $1`, [req.params.id]);
  res.json(rows[0]);
});

// Bloquear / desbloquear ou trocar plano rapidamente
r.patch('/marmitarias/:id', async (req, res) => {
  const campos = [];
  const valores = [req.params.id];
  if (typeof req.body.ativo === 'boolean') {
    valores.push(req.body.ativo);
    campos.push(`ativo = $${valores.length}`);
  }
  if (['GRATIS', 'MENSAL'].includes(req.body.plano)) {
    valores.push(req.body.plano);
    campos.push(`plano = $${valores.length}`);
  }
  if (!campos.length) throw new ErroValidacao('Nada para alterar.');
  await query(`UPDATE estabelecimento SET ${campos.join(', ')} WHERE id_estabelecimento = $1`, valores);
  const { rows } = await query(`${sqlMarmitarias} WHERE e.id_estabelecimento = $1`, [req.params.id]);
  res.json(rows[0]);
});

// Nova senha para o dono
r.post('/marmitarias/:id/senha', async (req, res) => {
  const senha = String(req.body.senha || '');
  if (senha.length < 6) throw new ErroValidacao('A senha precisa ter pelo menos 6 caracteres.');
  const { rowCount } = await query(
    `UPDATE proprietario SET senha_hash = $2
      WHERE id_proprietario = (SELECT id_proprietario FROM estabelecimento WHERE id_estabelecimento = $1)`,
    [req.params.id, await bcrypt.hash(senha, 12)]
  );
  if (!rowCount) return res.status(404).json({ erro: 'Marmitaria não encontrada.' });
  res.json({ ok: true });
});

// Entrar no painel da marmitaria como administrador
r.post('/marmitarias/:id/entrar', async (req, res) => {
  const { rows } = await query(
    `SELECT e.id_estabelecimento, e.nome AS nome_estabelecimento, p.id_proprietario, p.nome, p.email, p.telefone
       FROM estabelecimento e JOIN proprietario p ON p.id_proprietario = e.id_proprietario
      WHERE e.id_estabelecimento = $1`,
    [req.params.id]
  );
  if (!rows[0]) return res.status(404).json({ erro: 'Marmitaria não encontrada.' });
  const u = rows[0];
  const token = gerarToken({
    id_proprietario: u.id_proprietario,
    id_estabelecimento: u.id_estabelecimento,
    admin: req.admin.id_admin,
  });
  res.json({ tipo: 'proprietario', token, usuario: { ...u, admin_nome: req.admin.nome } });
});

// Excluir marmitaria com todos os dados (irreversível)
r.delete('/marmitarias/:id', async (req, res) => {
  const id = req.params.id;
  const { rows } = await query('SELECT nome, id_proprietario FROM estabelecimento WHERE id_estabelecimento = $1', [id]);
  if (!rows[0]) return res.status(404).json({ erro: 'Marmitaria não encontrada.' });
  if (String(req.body?.confirmar || '').trim() !== rows[0].nome)
    throw new ErroValidacao('Digite o nome exato da marmitaria para confirmar.');
  await transacao(async (c) => {
    await c.query(
      `DELETE FROM pedido WHERE id_cardapio_dia IN (SELECT id_cardapio_dia FROM cardapio_dia WHERE id_estabelecimento = $1)`,
      [id]
    );
    await c.query('DELETE FROM cardapio_dia WHERE id_estabelecimento = $1', [id]);
    await c.query('DELETE FROM item_cardapio WHERE id_estabelecimento = $1', [id]);
    await c.query('DELETE FROM categoria WHERE id_estabelecimento = $1', [id]);
    await c.query('DELETE FROM bairro WHERE id_estabelecimento = $1', [id]);
    await c.query('DELETE FROM estabelecimento WHERE id_estabelecimento = $1', [id]);
    const { rows: outras } = await c.query('SELECT 1 FROM estabelecimento WHERE id_proprietario = $1', [
      rows[0].id_proprietario,
    ]);
    if (!outras[0]) await c.query('DELETE FROM proprietario WHERE id_proprietario = $1', [rows[0].id_proprietario]);
  });
  res.json({ excluido: true });
});

// ---------------------------------------------------------------- Pedidos (todas as marmitarias)
r.get('/pedidos', async (req, res) => {
  const cond = ['TRUE'];
  const params = [];
  if (dataValida(req.query.data)) {
    params.push(req.query.data);
    cond.push(`p.data_hora_pedido::DATE = $${params.length}::date`);
  }
  if (req.query.marmitaria) {
    params.push(parseInt(req.query.marmitaria, 10));
    cond.push(`cd.id_estabelecimento = $${params.length}`);
  }
  if (req.query.status) {
    params.push(String(req.query.status));
    cond.push(`s.nome = $${params.length}`);
  }
  if (req.query.busca) {
    params.push(`%${String(req.query.busca).trim()}%`);
    cond.push(`(c.nome ILIKE $${params.length} OR c.telefone ILIKE $${params.length} OR p.id_pedido::text = TRIM(LEADING '#0' FROM $${params.length}))`);
  }
  const pedidos = await buscarPedidos(cond.join(' AND '), params);
  const { rows: nomes } = await query('SELECT id_estabelecimento, nome FROM estabelecimento');
  const mapa = new Map(nomes.map((n) => [n.id_estabelecimento, n.nome]));
  res.json(
    pedidos
      .reverse()
      .slice(0, 300)
      .map((p) => ({ ...p, marmitaria: mapa.get(p.id_estabelecimento) }))
  );
});

r.patch('/pedidos/:id/status', async (req, res) => {
  const p = await buscarPedido(req.params.id);
  if (!p) return res.status(404).json({ erro: 'Pedido não encontrado.' });
  const atualizado = await mudarStatus(p, req.body);
  avisarPainel(p.id_estabelecimento, 'pedido:atualizado', atualizado);
  avisarCliente(p.id_pedido, 'pedido:atualizado', atualizado);
  res.json(atualizado);
});

// ---------------------------------------------------------------- Clientes (LGPD)
r.get('/clientes', async (req, res) => {
  const busca = String(req.query.busca || '').trim();
  const { rows } = await query(
    `SELECT c.id_cliente, c.nome, c.telefone, c.consentimento_lgpd, c.data_consentimento,
            COUNT(p.id_pedido)::int AS pedidos, MAX(p.data_hora_pedido) AS ultimo_pedido,
            STRING_AGG(DISTINCT e.nome, ', ') AS marmitarias
       FROM cliente c
       LEFT JOIN pedido p ON p.id_cliente = c.id_cliente
       LEFT JOIN cardapio_dia cd ON cd.id_cardapio_dia = p.id_cardapio_dia
       LEFT JOIN estabelecimento e ON e.id_estabelecimento = cd.id_estabelecimento
      WHERE $1 = '' OR c.nome ILIKE '%' || $1 || '%' OR c.telefone ILIKE '%' || $1 || '%'
      GROUP BY c.id_cliente
      ORDER BY MAX(p.data_hora_pedido) DESC NULLS LAST
      LIMIT 300`,
    [busca]
  );
  res.json(rows);
});

// Exclusão de dados pessoais a pedido do cliente (LGPD): anonimiza e apaga endereços
r.delete('/clientes/:id', async (req, res) => {
  const { rowCount } = await transacao(async (c) => {
    await c.query(
      `UPDATE pedido SET endereco = CASE WHEN tipo_atendimento = 'ENTREGA' THEN 'Removido (LGPD)' END
        WHERE id_cliente = $1`,
      [req.params.id]
    );
    return c.query(
      `UPDATE cliente SET nome = 'Cliente removido', telefone = '-', consentimento_lgpd = FALSE,
              data_consentimento = NULL
        WHERE id_cliente = $1`,
      [req.params.id]
    );
  });
  if (!rowCount) return res.status(404).json({ erro: 'Cliente não encontrado.' });
  res.json({ ok: true });
});

// ---------------------------------------------------------------- Administradores
r.get('/administradores', async (req, res) => {
  const { rows } = await query(
    'SELECT id_admin, nome, email, ativo, data_cadastro FROM administrador ORDER BY id_admin'
  );
  res.json({ eu: req.admin.id_admin, lista: rows });
});

r.post('/administradores', async (req, res) => {
  const nome = String(req.body.nome || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');
  if (!nome) throw new ErroValidacao('Informe o nome.');
  if (!emailValido(email)) throw new ErroValidacao('Informe um e-mail válido.');
  if (senha.length < 6) throw new ErroValidacao('A senha precisa ter pelo menos 6 caracteres.');
  const { rows } = await query(
    'INSERT INTO administrador (nome, email, senha_hash) VALUES ($1, $2, $3) RETURNING id_admin, nome, email, ativo',
    [nome, email, await bcrypt.hash(senha, 12)]
  );
  res.status(201).json(rows[0]);
});

r.patch('/administradores/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (typeof req.body.ativo === 'boolean') {
    if (id === req.admin.id_admin && !req.body.ativo)
      throw new ErroValidacao('Você não pode desativar o seu próprio acesso.');
    await query('UPDATE administrador SET ativo = $2 WHERE id_admin = $1', [id, req.body.ativo]);
  }
  if (req.body.senha !== undefined) {
    const senha = String(req.body.senha);
    if (senha.length < 6) throw new ErroValidacao('A senha precisa ter pelo menos 6 caracteres.');
    await query('UPDATE administrador SET senha_hash = $2 WHERE id_admin = $1', [id, await bcrypt.hash(senha, 12)]);
  }
  res.json({ ok: true });
});

r.delete('/administradores/:id', async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (id === req.admin.id_admin) throw new ErroValidacao('Você não pode excluir o seu próprio acesso.');
  await query('DELETE FROM administrador WHERE id_admin = $1', [id]);
  res.status(204).end();
});

r.get('/eu', (req, res) => res.json(req.admin));

export default r;
