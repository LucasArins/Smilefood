import { query } from '../db.js';
import { assinaturaPedido } from '../auth.js';

export class ErroValidacao extends Error {
  constructor(msg) {
    super(msg);
    this.status = 400;
  }
}

export const soDigitos = (t) => String(t || '').replace(/\D/g, '');

/** (47) 99912-3456 */
export function formatarTelefone(t) {
  const d = soDigitos(t);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return String(t || '').trim();
}

const centavos = (v) => Math.round(Number(v) * 100);

/**
 * Cria um pedido completo dentro de uma transação já aberta (client).
 * Usado pelo cardápio público (UC05) e pelo pedido manual do painel (UC08).
 * As regras RN01–RN04 também são garantidas pelos triggers do banco.
 */
export async function criarPedido(client, dados) {
  const {
    id_cardapio_dia,
    id_estabelecimento,
    cliente = {},
    consentimento = false,
    tipo_atendimento,
    id_bairro,
    endereco,
    id_forma_pagamento,
    troco_para,
    itens,
  } = dados;

  // ---------- Validações amigáveis ----------
  const nome = String(cliente.nome || '').trim();
  const fone = soDigitos(cliente.telefone);
  if (!nome) throw new ErroValidacao('Informe o seu nome.');
  if (fone.length < 10 || fone.length > 11) throw new ErroValidacao('Informe um telefone válido com DDD.');
  if (!['ENTREGA', 'RETIRADA'].includes(tipo_atendimento))
    throw new ErroValidacao('Escolha entrega ou retirada.');
  if (!Array.isArray(itens) || itens.length === 0)
    throw new ErroValidacao('Adicione pelo menos um item ao carrinho.'); // RN02

  // Junta itens repetidos com a mesma observação
  const linhas = [];
  for (const it of itens) {
    const id_item = parseInt(it.id_item, 10);
    const quantidade = parseInt(it.quantidade, 10);
    const observacao = String(it.observacao || '').trim().slice(0, 200) || null;
    if (!id_item || !quantidade || quantidade < 1 || quantidade > 99)
      throw new ErroValidacao('Quantidade inválida no carrinho.');
    linhas.push({ id_item, quantidade, observacao });
  }

  // Itens do cardápio do dia (RN04)
  const ids = [...new Set(linhas.map((l) => l.id_item))];
  const { rows: doCardapio } = await client.query(
    `SELECT ic.id_item, ic.nome, ic.preco, ic.esgotado, ic.ativo
       FROM cardapio_dia_item cdi
       JOIN item_cardapio ic ON ic.id_item = cdi.id_item
      WHERE cdi.id_cardapio_dia = $1 AND ic.id_item = ANY($2::int[])`,
    [id_cardapio_dia, ids]
  );
  const mapa = new Map(doCardapio.map((r) => [r.id_item, r]));
  let subtotalCent = 0;
  for (const l of linhas) {
    const item = mapa.get(l.id_item);
    if (!item) throw new ErroValidacao('Um dos itens não está mais no cardápio de hoje.');
    if (item.esgotado || !item.ativo)
      throw new ErroValidacao(`O item "${item.nome}" acabou de esgotar. Remova-o do carrinho.`);
    l.preco = item.preco;
    subtotalCent += centavos(item.preco) * l.quantidade;
  }

  // Entrega: bairro atendido + endereço (RN03 é conferida pelo trigger)
  let taxaCent = 0;
  let bairroId = null;
  let enderecoFinal = null;
  if (tipo_atendimento === 'ENTREGA') {
    bairroId = parseInt(id_bairro, 10) || null;
    enderecoFinal = String(endereco || '').trim().slice(0, 200);
    if (!bairroId) throw new ErroValidacao('Escolha o bairro de entrega.');
    if (!enderecoFinal) throw new ErroValidacao('Informe o endereço de entrega.');
    const { rows } = await client.query(
      'SELECT taxa_entrega FROM bairro WHERE id_bairro = $1 AND id_estabelecimento = $2',
      [bairroId, id_estabelecimento]
    );
    if (!rows[0]) throw new ErroValidacao('Não entregamos nesse bairro. Escolha retirada.');
    taxaCent = centavos(rows[0].taxa_entrega);
  }

  const { rows: fp } = await client.query(
    'SELECT id_forma_pagamento, nome FROM forma_pagamento WHERE id_forma_pagamento = $1',
    [id_forma_pagamento]
  );
  if (!fp[0]) throw new ErroValidacao('Escolha a forma de pagamento.');

  const totalCent = subtotalCent + taxaCent;
  let troco = null;
  if (fp[0].nome === 'Dinheiro' && troco_para !== undefined && troco_para !== null && troco_para !== '') {
    troco = Number(String(troco_para).replace(',', '.'));
    if (!Number.isFinite(troco)) throw new ErroValidacao('Valor do troco inválido.');
    if (centavos(troco) < totalCent)
      throw new ErroValidacao('O valor para troco precisa ser maior ou igual ao total do pedido.');
  }

  // ---------- Cliente (identificado pelo telefone) ----------
  const telefoneFmt = formatarTelefone(fone);
  const { rows: existentes } = await client.query(
    `SELECT id_cliente, consentimento_lgpd FROM cliente
      WHERE regexp_replace(telefone, '\\D', '', 'g') = $1
      ORDER BY id_cliente DESC LIMIT 1`,
    [fone]
  );
  let idCliente;
  if (existentes[0]) {
    idCliente = existentes[0].id_cliente;
    const darConsent = consentimento && !existentes[0].consentimento_lgpd;
    await client.query(
      `UPDATE cliente SET nome = $2,
              consentimento_lgpd = consentimento_lgpd OR $3,
              data_consentimento = CASE WHEN $4 THEN NOW() ELSE data_consentimento END
        WHERE id_cliente = $1`,
      [idCliente, nome.slice(0, 100), !!consentimento, darConsent]
    );
  } else {
    const { rows } = await client.query(
      `INSERT INTO cliente (nome, telefone, consentimento_lgpd, data_consentimento)
       VALUES ($1, $2, $3, CASE WHEN $3 THEN NOW() END) RETURNING id_cliente`,
      [nome.slice(0, 100), telefoneFmt, !!consentimento]
    );
    idCliente = rows[0].id_cliente;
  }

  // ---------- Pedido + itens ----------
  const { rows: ped } = await client.query(
    `INSERT INTO pedido (id_cardapio_dia, id_cliente, id_forma_pagamento, id_bairro,
                         tipo_atendimento, endereco, troco_para, subtotal, taxa_entrega, valor_total)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING id_pedido`,
    [
      id_cardapio_dia,
      idCliente,
      fp[0].id_forma_pagamento,
      bairroId,
      tipo_atendimento,
      enderecoFinal,
      troco,
      subtotalCent / 100,
      taxaCent / 100,
      totalCent / 100,
    ]
  );
  const idPedido = ped[0].id_pedido;

  for (const l of linhas) {
    // preco_unitario = preço do momento (RN06 do documento de requisitos)
    await client.query(
      `INSERT INTO item_pedido (id_pedido, id_item, quantidade, preco_unitario, observacao)
       VALUES ($1, $2, $3, $4, $5)`,
      [idPedido, l.id_item, l.quantidade, l.preco, l.observacao]
    );
  }
  return idPedido;
}

/** Consulta completa de pedidos (painel, acompanhamento). */
export async function buscarPedidos(where, params, executor = { query }) {
  const { rows } = await executor.query(
    `SELECT p.id_pedido, p.id_cardapio_dia, cd.id_estabelecimento,
            p.tipo_atendimento, p.endereco, p.troco_para,
            p.subtotal, p.taxa_entrega, p.valor_total,
            p.data_hora_pedido, p.motivo_cancelamento, p.data_cancelamento,
            s.id_status, s.nome AS status, s.ordem AS ordem_status,
            c.nome AS cliente, c.telefone,
            b.nome AS bairro, fp.nome AS forma_pagamento,
            FLOOR(EXTRACT(EPOCH FROM (NOW()::timestamp - p.data_hora_pedido)) / 60)::int AS minutos,
            (SELECT json_agg(json_build_object(
                      'id_item', ip.id_item, 'nome', ic.nome, 'quantidade', ip.quantidade,
                      'preco_unitario', ip.preco_unitario, 'observacao', ip.observacao)
                    ORDER BY ip.id_item_pedido)
               FROM item_pedido ip JOIN item_cardapio ic ON ic.id_item = ip.id_item
              WHERE ip.id_pedido = p.id_pedido) AS itens,
            (SELECT json_agg(json_build_object('status', s2.nome, 'ordem', s2.ordem,
                                               'data_hora', h.data_hora)
                    ORDER BY h.data_hora, h.id_historico)
               FROM historico_status_pedido h
               JOIN status_pedido s2 ON s2.id_status = h.id_status
              WHERE h.id_pedido = p.id_pedido) AS historico
       FROM pedido p
       JOIN cardapio_dia cd    ON cd.id_cardapio_dia = p.id_cardapio_dia
       JOIN status_pedido s    ON s.id_status = p.id_status
       JOIN cliente c          ON c.id_cliente = p.id_cliente
       JOIN forma_pagamento fp ON fp.id_forma_pagamento = p.id_forma_pagamento
       LEFT JOIN bairro b      ON b.id_bairro = p.id_bairro
      WHERE ${where}
      ORDER BY p.data_hora_pedido, p.id_pedido`,
    params
  );
  return rows.map((r) => ({
    ...r,
    itens: r.itens || [],
    historico: r.historico || [],
    link_acompanhamento: `/acompanhar/${r.id_pedido}/${assinaturaPedido(r.id_pedido)}`,
  }));
}

export async function buscarPedido(idPedido, executor) {
  const lista = await buscarPedidos('p.id_pedido = $1', [idPedido], executor);
  return lista[0] || null;
}

/**
 * Muda o status de um pedido. Só avança para o próximo da sequência
 * Recebido → Em preparo → Saiu para entrega/Pronto → Entregue.
 * Cancelar só a partir de "Recebido" (RN05, trigger trg_pedido_validar_status).
 */
export async function mudarStatus(p, { acao, motivo }) {
  if (acao === 'cancelar') {
    const m = String(motivo || '').trim();
    if (!m) throw new ErroValidacao('Informe o motivo do cancelamento.');
    await query(
      `UPDATE pedido SET id_status = (SELECT id_status FROM status_pedido WHERE nome = 'Cancelado'),
              motivo_cancelamento = $2
        WHERE id_pedido = $1`,
      [p.id_pedido, m.slice(0, 200)]
    );
  } else if (acao === 'avancar') {
    if (p.status === 'Cancelado' || p.status === 'Entregue')
      throw new ErroValidacao(`Pedido já está como "${p.status}".`);
    const { rows } = await query(
      `SELECT id_status FROM status_pedido WHERE ordem = $1 + 1 AND nome <> 'Cancelado'`,
      [p.ordem_status]
    );
    if (!rows[0]) throw new ErroValidacao('Não há próximo status.');
    await query('UPDATE pedido SET id_status = $2 WHERE id_pedido = $1', [p.id_pedido, rows[0].id_status]);
  } else {
    throw new ErroValidacao('Ação inválida.');
  }
  return buscarPedido(p.id_pedido);
}
