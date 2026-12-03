# 🍱 SmileFood

Sistema web de pedidos para **marmitarias**. A marmitaria publica o cardápio do dia, manda o link no WhatsApp e o cliente faz o pedido pelo celular, sem instalar aplicativo e sem criar conta. O pedido chega na hora no painel da cozinha, com aviso sonoro, e o cliente acompanha o status pelo mesmo link.

Projeto de **Sistemas de Informação · UNIVILLE · 2026**, Prof. Dr. Paulo Bousfield.
Equipe: Lucas Arins, Kaue Gomes, Gabriel Fernandes, Nikolas Eduardo e Mateus.

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Banco de dados | **PostgreSQL 16**, script em [`database/smilefood.sql`](database/smilefood.sql) |
| Back-end | Node.js + Express (API REST), `pg`, `bcryptjs`, `jsonwebtoken` |
| Tempo real | WebSocket com Socket.IO |
| Front-end | React 19 + Vite + React Router (mobile-first) |

O banco segue o documento [`docs/SmileFood_Projeto_Banco_de_Dados.pdf`](docs/SmileFood_Projeto_Banco_de_Dados.pdf): 13 tabelas, as regras de negócio RN01 a RN05 em triggers e as views do painel e do relatório. A administração da plataforma fica em [`database/admin.sql`](database/admin.sql), uma extensão que roda depois do script principal sem apagar dados: tabela `administrador`, plano da marmitaria (`GRATIS`/`MENSAL`) e a regra RN15 (plano grátis com até 150 pedidos por mês). A API não duplica as regras: ela deixa o banco barrar e transforma a mensagem do trigger em um aviso amigável na tela.

## Como rodar

Pré-requisitos: **Node.js 20+** e **PostgreSQL 16** instalados.

```bash
# 1. Instalar as dependências (raiz, server e client)
npm run instalar

# 2. Configurar a conexão com o banco
cp .env.example server/.env        # edite DATABASE_URL com seu usuário e senha

# 3. Criar o banco (roda o smilefood.sql e prepara a demonstração)
npm run db:setup

# 4. Subir API + site em modo desenvolvimento
npm run dev
```

Abra **http://localhost:5173**.

| Acesso | Onde |
| --- | --- |
| Painel da marmitaria | `/entrar` com **rosana@email.com** e senha **123456** |
| Administrador da plataforma | `/entrar` com **admin@smilefood.com** e senha **admin123** |
| Cardápio do cliente | `/loja/1` (link fixo que abre sempre o cardápio do dia) |

> **Troque a senha do administrador** logo no primeiro acesso (Admins → Nova senha), principalmente no site publicado. Para criar o primeiro admin com outra senha, defina `ADMIN_EMAIL` e `ADMIN_SENHA` antes do `npm run db:setup`.

> **Horário de funcionamento (RN01).** Nos dados de exemplo a Marmitaria da Rosana aceita pedidos das 09:00 às 13:30. Fora desse horário o cardápio aparece como "Fechado" e o banco recusa o pedido. Para testar a qualquer hora, mude o horário em **Ajustes**.

Para rodar só o script do trabalho, sem a senha de demonstração nem o cardápio de hoje: `npm run db:setup -- --puro` (ou direto no psql: `createdb smilefood && psql -d smilefood -f database/smilefood.sql`).

### Produção

```bash
npm run build   # gera client/dist
npm start       # a API serve o site e a API na mesma porta (padrão 3000)
```

O arquivo [`render.yaml`](render.yaml) faz o deploy gratuito no [Render](https://render.com) com banco PostgreSQL: **New → Blueprint → escolha este repositório**. Na primeira subida ele cria o banco; nas próximas mantém os dados.

## Telas

**Cliente (celular, sem login)**
- **Cardápio do dia**: categorias, preços, itens esgotados esmaecidos, aviso de aberto/fechado.
- **Finalizar pedido**: entrega ou retirada, bairro com taxa, pagamento (Pix, dinheiro com troco, cartão na entrega), aviso do pedido mínimo, aceite da LGPD. Pelo telefone, o sistema reconhece quem já pediu e preenche nome e endereço.
- **Acompanhar pedido**: linha do tempo com os horários de cada status, atualizada em tempo real; cancelar enquanto estiver "Recebido"; botão para falar no WhatsApp.

**Administrador da plataforma (login de admin)**
- **Visão geral**: vendas de hoje e do mês em todas as marmitarias, marmitarias ativas por plano, receita de assinaturas e ranking.
- **Marmitarias**: criar, editar tudo (dados, horário, pedido mínimo, dono e e-mail de acesso), trocar o plano, bloquear e desbloquear, definir nova senha do dono, excluir e **entrar no painel de qualquer marmitaria** para fazer o que o dono faz.
- **Pedidos**: todos os pedidos de todas as marmitarias, com filtro por dia, marmitaria, status e cliente; avançar e cancelar.
- **Clientes**: quem já pediu e o aceite da LGPD; apagar os dados pessoais de um cliente quando ele pedir.
- **Admins**: criar, desativar e excluir administradores e trocar senhas.

**Marmitaria (login)**
- **Pedidos**: quadro Recebidos / Em preparo / Saiu ou pronto, alerta sonoro a cada pedido novo, pedido parado há mais de 10 min fica vermelho, imprimir comanda, cancelar com motivo, registrar pedido de telefone ou balcão.
- **Cardápio do dia**: liga e desliga os pratos de hoje, marca esgotado, mostra quanto o prato costuma vender naquele dia da semana, publica e copia o link ou manda direto no WhatsApp.
- **Itens**: cadastro de pratos e categorias. Item que já tem pedidos é só desativado, para manter o histórico.
- **Relatórios**: faturamento, pedidos, ticket médio, cancelados, vendas por dia, mais vendidos e vendas por forma de pagamento. Exporta planilha (CSV) e PDF.
- **Ajustes**: nome, WhatsApp, horário, pedido mínimo, tempo de entrega e bairros atendidos com a taxa.

## Regras de negócio

| Regra | Onde é garantida |
| --- | --- |
| RN01 Pedido só no horário de funcionamento | Trigger `trg_pedido_validar_insert` + tela mostra "Fechado" |
| RN02 Pedido com pelo menos um item | Constraint trigger adiado `trg_pedido_exige_item` |
| RN03 Entrega com valor mínimo | Trigger `trg_pedido_validar_insert` + aviso no carrinho |
| RN04 Item esgotado não pode ser pedido | Trigger `trg_item_pedido_validar` + botão desabilitado |
| RN05 Cancelar só em "Recebido" | Trigger `trg_pedido_validar_status` |
| RN15 Plano grátis: até 150 pedidos por mês | Trigger `trg_pedido_limite_plano` (admin.sql) |
| RN06 Cancelados fora do relatório | Views `vw_vendas_diarias`, `vw_itens_mais_vendidos`, `vw_vendas_por_pagamento` |
| Status só avança na ordem | API (`PATCH /api/pedidos/:id/status`) |
| Senha com hash | bcrypt (`bcryptjs`, custo 12) |
| Bloqueio após 5 tentativas de login | 15 minutos (UC01, fluxo 3a) |

## Estrutura

```
smilefood/
├── database/smilefood.sql      script do banco (PostgreSQL 16)
├── docs/                       documento de requisitos e projeto do banco
├── server/                     API REST + WebSocket
│   ├── scripts/setup-db.js     cria o banco e a demonstração
│   └── src/
│       ├── index.js            servidor Express
│       ├── db.js               conexão e tradução dos erros do banco
│       ├── auth.js             JWT, bcrypt, link assinado do pedido
│       ├── tempoReal.js        Socket.IO (painel e cliente)
│       ├── servicos/pedidos.js criação e consulta de pedidos
│       └── routes/             auth, cardapio, cardapioDia, publico, pedidos, relatorios, estabelecimento
└── client/                     site em React
    └── src/pages/              telas do cliente e da marmitaria
```

## API

| Método | Rota | Uso |
| --- | --- | --- |
| POST | `/api/auth/login` · `/api/auth/cadastro` | Entrar / criar conta |
| GET | `/api/publico/cardapio/:token` | Cardápio do dia (cliente) |
| POST | `/api/publico/cardapio/:token/pedidos` | Fazer pedido |
| GET | `/api/publico/pedidos/:id/:assinatura` | Acompanhar pedido |
| POST | `/api/publico/pedidos/:id/:assinatura/cancelar` | Cliente cancela |
| GET/POST | `/api/pedidos` | Painel do dia / pedido manual |
| PATCH | `/api/pedidos/:id/status` | `{ "acao": "avancar" }` ou `{ "acao": "cancelar", "motivo": "…" }` |
| GET/PUT | `/api/cardapio-dia/hoje` | Montar e publicar o cardápio do dia |
| CRUD | `/api/cardapio/itens` · `/api/cardapio/categorias` | Itens e categorias |
| GET | `/api/relatorios/vendas?inicio=&fim=` | Relatório |
| GET/PUT | `/api/estabelecimento` · CRUD `/api/estabelecimento/bairros` | Ajustes |
| GET | `/api/admin/resumo` | Visão geral da plataforma (admin) |
| CRUD | `/api/admin/marmitarias` · `POST …/:id/entrar` · `POST …/:id/senha` | Marmitarias (admin) |
| GET/PATCH | `/api/admin/pedidos` · `/api/admin/pedidos/:id/status` | Pedidos de todas as marmitarias (admin) |
| GET/DELETE | `/api/admin/clientes` | Clientes e exclusão LGPD (admin) |
| CRUD | `/api/admin/administradores` | Administradores (admin) |

O link de acompanhamento leva o número do pedido e uma assinatura (HMAC), para ninguém ver o pedido de outra pessoa trocando o número na URL.
