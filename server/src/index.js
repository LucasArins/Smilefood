import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { mensagemErroBanco } from './db.js';
import { exigeLogin, exigeAdmin } from './auth.js';
import { iniciarTempoReal } from './tempoReal.js';
import rotasAuth from './routes/auth.js';
import rotasCardapio from './routes/cardapio.js';
import rotasCardapioDia from './routes/cardapioDia.js';
import rotasPublico from './routes/publico.js';
import rotasPedidos from './routes/pedidos.js';
import rotasRelatorios from './routes/relatorios.js';
import rotasEstabelecimento from './routes/estabelecimento.js';
import rotasAdmin from './routes/admin.js';

const app = express();
app.use(cors());
app.use(express.json({ limit: '200kb' }));

// ---------- API ----------
app.get('/api/saude', (req, res) => res.json({ ok: true, app: 'SmileFood' }));
app.use('/api/auth', rotasAuth);
app.use('/api/publico', rotasPublico);
app.use('/api/cardapio', exigeLogin, rotasCardapio);
app.use('/api/cardapio-dia', exigeLogin, rotasCardapioDia);
app.use('/api/pedidos', exigeLogin, rotasPedidos);
app.use('/api/relatorios', exigeLogin, rotasRelatorios);
app.use('/api/estabelecimento', exigeLogin, rotasEstabelecimento);
app.use('/api/admin', exigeAdmin, rotasAdmin);
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// ---------- Front-end React (build) ----------
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pastaCliente = path.resolve(__dirname, '../../client/dist');
if (fs.existsSync(pastaCliente)) {
  app.use(express.static(pastaCliente));
  app.get('/{*rota}', (req, res) => res.sendFile(path.join(pastaCliente, 'index.html')));
}

// ---------- Erros ----------
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.status === 400) return res.status(400).json({ erro: err.message });
  const amigavel = mensagemErroBanco(err);
  if (amigavel) return res.status(400).json({ erro: amigavel });
  console.error(err);
  res.status(500).json({ erro: 'Algo deu errado. Tente novamente.' });
});

const servidor = http.createServer(app);
iniciarTempoReal(servidor);

const PORTA = process.env.PORT || 3000;
servidor.listen(PORTA, () => {
  console.log(`🍱 SmileFood rodando em http://localhost:${PORTA}`);
});

// No plano grátis do Render o site "dorme" após 15 min sem acessos e demora
// para religar. O próprio site acessa o endereço público a cada 10 min para
// continuar acordado. (O Render define RENDER_EXTERNAL_URL automaticamente.)
const enderecoPublico = process.env.RENDER_EXTERNAL_URL;
if (enderecoPublico) {
  setInterval(() => {
    fetch(`${enderecoPublico}/api/saude`).catch(() => {});
  }, 10 * 60 * 1000);
}
