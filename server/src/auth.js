import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { query } from './db.js';

export const JWT_SECRET = process.env.JWT_SECRET || 'troque-este-segredo-em-producao';

export function gerarToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
}

export function verificarToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

function lerToken(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return null;
  try {
    return verificarToken(token);
  } catch {
    return null;
  }
}

/**
 * Middleware: exige proprietário autenticado (RF01 / RNF08).
 * Também aceita o administrador "entrando como" a marmitaria (token com campo admin).
 * Marmitaria bloqueada pelo administrador perde o acesso na hora.
 */
export async function exigeLogin(req, res, next) {
  const dados = lerToken(req);
  if (!dados || !dados.id_estabelecimento)
    return res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  if (!dados.admin) {
    const { rows } = await query('SELECT ativo FROM estabelecimento WHERE id_estabelecimento = $1', [
      dados.id_estabelecimento,
    ]);
    if (!rows[0]?.ativo) return res.status(401).json({ erro: 'Esta marmitaria está bloqueada. Fale com o SmileFood.' });
  }
  req.usuario = dados; // { id_proprietario, id_estabelecimento, admin? }
  next();
}

/** Middleware: exige administrador da plataforma. */
export async function exigeAdmin(req, res, next) {
  const dados = lerToken(req);
  if (!dados || dados.tipo !== 'admin')
    return res.status(401).json({ erro: 'Acesso restrito ao administrador.' });
  const { rows } = await query('SELECT id_admin, nome, email FROM administrador WHERE id_admin = $1 AND ativo', [
    dados.id_admin,
  ]);
  if (!rows[0]) return res.status(401).json({ erro: 'Acesso de administrador desativado.' });
  req.admin = rows[0];
  next();
}

/**
 * Assinatura do link de acompanhamento do pedido (Tela 3).
 * O cliente não tem login, então o link leva o número do pedido + uma assinatura
 * que impede alguém de ver o pedido de outra pessoa só trocando o número.
 */
export function assinaturaPedido(idPedido) {
  return crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`pedido:${idPedido}`)
    .digest('hex')
    .slice(0, 16);
}

export function conferirAssinatura(idPedido, assinatura) {
  const esperado = assinaturaPedido(idPedido);
  if (typeof assinatura !== 'string' || assinatura.length !== esperado.length) return false;
  return crypto.timingSafeEqual(Buffer.from(esperado), Buffer.from(assinatura));
}

// ---- Bloqueio após 5 tentativas de login (UC01, fluxo 3a) ----
const tentativas = new Map(); // email -> { erros, bloqueadoAte }

export function loginBloqueado(email) {
  const t = tentativas.get(email);
  if (t && t.bloqueadoAte && t.bloqueadoAte > Date.now()) {
    return Math.ceil((t.bloqueadoAte - Date.now()) / 60000);
  }
  return 0;
}

export function registrarFalhaLogin(email) {
  const t = tentativas.get(email) || { erros: 0, bloqueadoAte: 0 };
  t.erros += 1;
  if (t.erros >= 5) {
    t.bloqueadoAte = Date.now() + 15 * 60 * 1000;
    t.erros = 0;
  }
  tentativas.set(email, t);
}

export function limparFalhasLogin(email) {
  tentativas.delete(email);
}
