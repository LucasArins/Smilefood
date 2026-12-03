/**
 * Cria o banco do SmileFood a partir de database/smilefood.sql.
 *
 *   npm run db:setup            -> roda o script + prepara a demonstração
 *   npm run db:setup -- --puro  -> roda só o script do trabalho
 *   npm run db:setup -- --se-vazio -> só cria se o banco ainda não tiver as tabelas
 *
 * Sempre aplica database/admin.sql (sem apagar dados) e cria o primeiro administrador
 * (ADMIN_EMAIL / ADMIN_SENHA; padrão admin@smilefood.com / admin123).
 *
 * Demonstração: define a senha da Rosana como 123456 (o script traz um hash de exemplo)
 * e publica o cardápio de HOJE, para o site já abrir com algo para pedir.
 */
import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import pg from 'pg';
import bcrypt from 'bcryptjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const url = process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/smilefood';
const ssl = process.env.DATABASE_SSL === 'true' ? { rejectUnauthorized: false } : undefined;
const puro = process.argv.includes('--puro');

async function garantirBanco() {
  const u = new URL(url);
  const nome = u.pathname.slice(1);
  u.pathname = '/postgres';
  const admin = new pg.Client({ connectionString: u.toString(), ssl });
  try {
    await admin.connect();
    const { rows } = await admin.query('SELECT 1 FROM pg_database WHERE datname = $1', [nome]);
    if (!rows[0]) {
      await admin.query(`CREATE DATABASE "${nome.replace(/"/g, '')}"`);
      console.log(`✔ Banco "${nome}" criado`);
    }
  } catch {
    // Sem permissão para criar (ex.: banco na nuvem): segue usando o banco informado
  } finally {
    await admin.end().catch(() => {});
  }
}

async function aplicarAdmin(db) {
  const sql = fs.readFileSync(path.resolve(__dirname, '../../database/admin.sql'), 'utf8');
  await db.query(sql);
  const { rows } = await db.query('SELECT COUNT(*)::int AS n FROM administrador');
  if (rows[0].n === 0) {
    const email = (process.env.ADMIN_EMAIL || 'admin@smilefood.com').toLowerCase();
    const senha = process.env.ADMIN_SENHA || 'admin123';
    await db.query(
      'INSERT INTO administrador (nome, email, senha_hash) VALUES ($1, $2, $3)',
      ['Administrador', email, await bcrypt.hash(senha, 12)]
    );
    console.log(`✔ Administrador criado: ${email}  |  senha: ${process.env.ADMIN_SENHA ? '(a do ADMIN_SENHA)' : senha}`);
  }
  console.log('✔ admin.sql aplicado (administradores, planos e limite do plano grátis)');
}

async function main() {
  await garantirBanco();
  const db = new pg.Client({ connectionString: url, ssl, options: '-c TimeZone=America/Sao_Paulo' });
  await db.connect();
  db.on('notice', () => {});

  // --se-vazio: usado no deploy, não apaga os dados se o banco já existe
  if (process.argv.includes('--se-vazio')) {
    const { rows } = await db.query(`SELECT to_regclass('public.proprietario') AS t`);
    if (rows[0].t) {
      console.log('✔ Banco já criado, mantendo os dados.');
      await aplicarAdmin(db);
      await db.end();
      return;
    }
  }

  const sql = fs.readFileSync(path.resolve(__dirname, '../../database/smilefood.sql'), 'utf8');
  await db.query(sql);
  console.log('✔ Script smilefood.sql executado (13 tabelas, triggers, views e dados de exemplo)');
  await aplicarAdmin(db);

  if (!puro) {
    const hash = await bcrypt.hash('123456', 12);
    await db.query(`UPDATE proprietario SET senha_hash = $1 WHERE email = 'rosana@email.com'`, [hash]);

    const token = crypto.randomBytes(16).toString('hex');
    const { rows } = await db.query(
      `INSERT INTO cardapio_dia (id_estabelecimento, data_cardapio, token_link, publicado, data_publicacao)
       VALUES (1, CURRENT_DATE, $1, TRUE, NOW())
       ON CONFLICT (id_estabelecimento, data_cardapio) DO UPDATE SET publicado = TRUE
       RETURNING id_cardapio_dia, token_link`,
      [token]
    );
    await db.query(
      `INSERT INTO cardapio_dia_item (id_cardapio_dia, id_item)
       SELECT $1, id_item FROM item_cardapio WHERE id_estabelecimento = 1 AND ativo
       ON CONFLICT DO NOTHING`,
      [rows[0].id_cardapio_dia]
    );
    console.log('✔ Demonstração pronta');
    console.log('   Marmitaria: rosana@email.com  |  senha: 123456');
    console.log(`   Cardápio:   /c/${rows[0].token_link}   (ou /loja/1)`);
    console.log('   Obs.: a Marmitaria da Rosana aceita pedidos das 09:00 às 13:30 (RN01).');
    console.log('         Para testar fora desse horário, mude em Ajustes.');
  }
  await db.end();
}

main().catch((err) => {
  console.error('✖ Erro ao preparar o banco:', err.message);
  process.exit(1);
});
