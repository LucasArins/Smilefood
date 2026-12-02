import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';

export const JWT_SECRET = process.env.JWT_SECRET || 'troque-este-segredo-em-producao';

export function gerarToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '12h' });
}

export function verificarToken(token) {
  return jwt.verify(token, JWT_SECRET);
}

/** Middleware: exige proprietário autenticado (RF01 / RNF08). */
export function exigeLogin(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ erro: 'Faça login para continuar.' });
  try {
    const dados = verificarToken(token);
    req.usuario = dados; // { id_proprietario, id_estabelecimento }
    next();
  } catch {
    res.status(401).json({ erro: 'Sessão expirada. Entre novamente.' });
  }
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
