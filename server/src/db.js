import pg from 'pg';

// NUMERIC -> number, BIGINT (COUNT) -> number
pg.types.setTypeParser(1700, (v) => (v === null ? null : parseFloat(v)));
pg.types.setTypeParser(20, (v) => (v === null ? null : parseInt(v, 10)));
// TIMESTAMP sem fuso e DATE ficam como texto ("2026-09-24 11:42:00"),
// pois o banco já trabalha no horário de Brasília.
pg.types.setTypeParser(1114, (v) => v);
pg.types.setTypeParser(1082, (v) => v);

export const TIMEZONE = process.env.TZ_BANCO || 'America/Sao_Paulo';

export const pool = new pg.Pool({
  connectionString:
    process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/smilefood',
  ssl: process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined,
  // Garante que NOW(), CURRENT_DATE e as regras RN01 usem o horário local
  options: `-c TimeZone=${TIMEZONE}`,
});

export const query = (text, params) => pool.query(text, params);

/** Executa uma função dentro de uma transação. */
export async function transacao(fn) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const resultado = await fn(client);
    await client.query('COMMIT');
    return resultado;
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Converte erros do PostgreSQL (triggers RN01..RN05 e CHECKs) em
 * mensagens amigáveis para mostrar na tela.
 */
export function mensagemErroBanco(err) {
  if (!err || !err.code) return null;
  if (err.code === 'P0001') {
    // RAISE EXCEPTION das regras de negócio
    return traduzRegra(err.message);
  }
  const porConstraint = {
    ck_pedido_troco: 'O valor para troco precisa ser maior ou igual ao total do pedido.',
    ck_pedido_entrega_dados: 'Para entrega, informe o endereço e o bairro.',
    ck_pedido_valores: 'Os valores do pedido não conferem.',
    ck_ip_quantidade: 'A quantidade de cada item precisa ser maior que zero.',
    ck_estab_horario: 'O horário-limite precisa ser depois do horário de abertura.',
    ck_estab_valor_minimo: 'O valor mínimo não pode ser negativo.',
    ck_estab_tempo: 'O tempo máximo de entrega não pode ser menor que o mínimo.',
    ck_item_preco: 'O preço não pode ser negativo.',
    ck_bairro_taxa: 'A taxa de entrega não pode ser negativa.',
    uq_proprietario_email: 'Já existe uma conta com este e-mail.',
    uq_administrador_email: 'Já existe um administrador com este e-mail.',
    ck_estab_plano: 'Plano inválido.',
    uq_categoria_nome: 'Já existe uma categoria com esse nome.',
    uq_item_nome: 'Já existe um item com esse nome no cardápio.',
    uq_bairro_nome: 'Esse bairro já está cadastrado.',
  };
  if (err.constraint && porConstraint[err.constraint]) return porConstraint[err.constraint];
  if (err.code === '23503') return 'Este registro está ligado a outros dados e não pode ser removido.';
  if (err.code === '22001') return 'Algum campo passou do tamanho máximo permitido.';
  return null;
}

function traduzRegra(msg) {
  const m = msg.match(/^RN01: pedidos só podem ser feitos entre (\d\d:\d\d)(?::\d\d)? e (\d\d:\d\d)/);
  if (m) return `Estamos fechados agora. Pedidos só entre ${m[1]} e ${m[2]}.`;
  const m3 = msg.match(/^RN03: .*R\$ (\d+(?:\.\d+)?)/);
  if (m3) return `Para entrega, o pedido mínimo é de R$ ${Number(m3[1]).toFixed(2).replace('.', ',')}.`;
  if (msg.startsWith('RN02')) return 'O pedido precisa ter pelo menos um item.';
  if (msg.startsWith('RN04')) return msg.replace(/^RN04: /, '').replace(/^o item/, 'O item');
  if (msg.startsWith('RN15'))
    return 'Esta marmitaria chegou ao limite de 150 pedidos do plano gratuito neste mês. Chame no WhatsApp para pedir.';
  if (msg.startsWith('RN05')) return 'O pedido só pode ser cancelado enquanto estiver como "Recebido".';
  return msg;
}
