import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { query, transacao } from '../db.js';
import {
  gerarToken,
  exigeLogin,
  loginBloqueado,
  registrarFalhaLogin,
  limparFalhasLogin,
} from '../auth.js';
import { ErroValidacao, formatarTelefone, soDigitos } from '../servicos/pedidos.js';

const r = Router();

async function sessao(idProprietario) {
  const { rows } = await query(
    `SELECT p.id_proprietario, p.nome, p.email, p.telefone,
            e.id_estabelecimento, e.nome AS nome_estabelecimento
       FROM proprietario p
       LEFT JOIN estabelecimento e ON e.id_proprietario = p.id_proprietario AND e.ativo
      WHERE p.id_proprietario = $1
      ORDER BY e.id_estabelecimento LIMIT 1`,
    [idProprietario]
  );
  return rows[0];
}

// UC01 - Autenticar no sistema (e-mail ou telefone + senha)
r.post('/login', async (req, res) => {
  const login = String(req.body.login || req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');
  if (!login || !senha) throw new ErroValidacao('Informe e-mail ou telefone e a senha.');

  const minutos = loginBloqueado(login);
  if (minutos) {
    return res
      .status(429)
      .json({ erro: `Muitas tentativas. Tente de novo em ${minutos} minuto(s).` });
  }

  // Administrador da plataforma entra pela mesma tela
  const { rows: adm } = await query(
    'SELECT id_admin, nome, email, senha_hash, ativo FROM administrador WHERE LOWER(email) = $1',
    [login]
  );
  if (adm[0] && adm[0].ativo && (await bcrypt.compare(senha, adm[0].senha_hash).catch(() => false))) {
    limparFalhasLogin(login);
    const { senha_hash, ativo, ...admin } = adm[0];
    return res.json({ tipo: 'admin', token: gerarToken({ tipo: 'admin', id_admin: admin.id_admin }), admin });
  }

  const digitos = soDigitos(login);
  const { rows } = await query(
    `SELECT id_proprietario, senha_hash FROM proprietario
      WHERE LOWER(email) = $1
         OR ($2 <> '' AND regexp_replace(COALESCE(telefone, ''), '\\D', '', 'g') = $2)
      LIMIT 1`,
    [login, digitos.length >= 10 ? digitos : '']
  );
  const ok = rows[0] && (await bcrypt.compare(senha, rows[0].senha_hash).catch(() => false));
  if (!ok) {
    registrarFalhaLogin(login);
    return res.status(401).json({ erro: 'E-mail/telefone ou senha incorretos.' });
  }
  limparFalhasLogin(login);

  const s = await sessao(rows[0].id_proprietario);
  if (!s.id_estabelecimento)
    return res.status(403).json({ erro: 'Esta marmitaria está bloqueada. Fale com o SmileFood.' });
  const token = gerarToken({
    id_proprietario: s.id_proprietario,
    id_estabelecimento: s.id_estabelecimento,
  });
  res.json({ tipo: 'proprietario', token, usuario: s });
});

// "Criar conta grátis" (Tela 4)
r.post('/cadastro', async (req, res) => {
  const nome = String(req.body.nome || '').trim();
  const email = String(req.body.email || '').trim().toLowerCase();
  const senha = String(req.body.senha || '');
  const telefone = formatarTelefone(req.body.telefone);
  const nomeMarmitaria = String(req.body.nome_estabelecimento || '').trim();
  const whatsapp = formatarTelefone(req.body.telefone_whatsapp || req.body.telefone);

  if (!nome || !nomeMarmitaria) throw new ErroValidacao('Preencha seu nome e o nome da marmitaria.');
  if (!/^\S+@\S+\.\S+$/.test(email)) throw new ErroValidacao('Informe um e-mail válido.');
  if (senha.length < 6) throw new ErroValidacao('A senha precisa ter pelo menos 6 caracteres.');
  if (soDigitos(whatsapp).length < 10) throw new ErroValidacao('Informe o WhatsApp com DDD.');

  const hash = await bcrypt.hash(senha, 12); // RNF04 / RNF07: senha com hash bcrypt
  const ids = await transacao(async (c) => {
    const { rows: p } = await c.query(
      `INSERT INTO proprietario (nome, email, senha_hash, telefone)
       VALUES ($1, $2, $3, $4) RETURNING id_proprietario`,
      [nome, email, hash, telefone || null]
    );
    const { rows: e } = await c.query(
      `INSERT INTO estabelecimento (id_proprietario, nome, telefone_whatsapp,
                                    hora_abertura, hora_limite_pedidos, tempo_entrega_min, tempo_entrega_max)
       VALUES ($1, $2, $3, '10:00', '14:00', 30, 45) RETURNING id_estabelecimento`,
      [p[0].id_proprietario, nomeMarmitaria, whatsapp]
    );
    await c.query(
      `INSERT INTO categoria (id_estabelecimento, nome)
       VALUES ($1, 'Marmitas'), ($1, 'Bebidas'), ($1, 'Sobremesas')`,
      [e[0].id_estabelecimento]
    );
    return { id_proprietario: p[0].id_proprietario, id_estabelecimento: e[0].id_estabelecimento };
  });
  const s = await sessao(ids.id_proprietario);
  res.status(201).json({ token: gerarToken(ids), usuario: s });
});

r.get('/eu', exigeLogin, async (req, res) => {
  res.json({ usuario: await sessao(req.usuario.id_proprietario) });
});

export default r;
