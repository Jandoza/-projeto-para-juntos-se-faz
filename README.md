[README.md](https://github.com/user-attachments/files/35518836/README.md)
# Projeto Luiz Jandoza

Plataforma de venda de ingressos para eventos (shows, teatro, esporte, tecnologia) com pagamento via **PIX** integrado ao gateway **Pagsmile**, em ambiente sandbox.

O usuário cria uma conta, escolhe um evento, informa quantidade e dados do comprador e recebe na hora o QR Code PIX. A tela de pagamento acompanha o status em tempo real e o backend é atualizado tanto pela consulta ativa à Pagsmile quanto pelo webhook assinado que ela envia.

> Link da aplicação hospedada: https://projeto-para-juntos-se-faz.onrender.com
>
> Conta de demonstração: e-mail `demo@projetoluizjandoza.com` e senha `demo1234` (ou o botão "Entrar com a conta de demonstração" na tela de login). Também é possível criar uma conta nova em "Sou novo aqui".

> **Sobre as credenciais da Pagsmile:** o acesso ao painel da Pagsmile exige a verificação KYB (dados de empresa com CNPJ, contrato social e representantes legais), que não consegui concluir como pessoa física dentro do prazo. Por isso o projeto é entregue rodando no modo simulado (`PAYMENT_GATEWAY=mock`), que reproduz o formato das respostas e a assinatura HMAC do webhook da Pagsmile. A integração real (`/trade/pay`, `/trade/query` e webhook) está implementada e coberta por testes que seguem a documentação oficial. Para ativá-la, basta preencher `PAGSMILE_APP_ID` e `PAGSMILE_SECURITY_KEY` e definir `PAYMENT_GATEWAY=pagsmile` ([detalhes](#testando-com-o-sandbox-real)).

---

## Sumário

- [Objetivo](#objetivo)
- [Funcionalidades](#funcionalidades)
- [Tecnologias](#tecnologias)
- [Arquitetura](#arquitetura)
- [Gateway escolhido e integração](#gateway-escolhido-e-integração)
- [Como rodar localmente](#como-rodar-localmente)
- [Variáveis de ambiente](#variáveis-de-ambiente)
- [Deploy](#deploy)
- [API](#api)
- [Testes](#testes)
- [Segurança](#segurança)
- [Decisões e limitações](#decisões-e-limitações)
- [Uso de inteligência artificial](#uso-de-inteligência-artificial)

---

## Objetivo

Demonstrar uma aplicação Full Stack simples e bem estruturada com um fluxo de pagamento completo: criação da cobrança no gateway, exibição do PIX, confirmação assíncrona (webhook + consulta), persistência e histórico, com validação, tratamento de erros e cuidado com segurança.

## Funcionalidades

**Usuário**
- Cadastro e login com JWT
- Catálogo de eventos com filtro por categoria e disponibilidade em tempo real
- Checkout com validação de nome, e-mail e CPF (dígitos verificadores) no front e no back
- Tela de pagamento com QR Code, PIX copia e cola, contagem regressiva e atualização automática do status
- Histórico de pedidos com resumo, filtro por status e paginação
- Linha do tempo de cada transação (criação, consultas e webhooks recebidos)

**Backend**
- Criação de cobrança PIX na Pagsmile (`/trade/pay`)
- Consulta de status na Pagsmile (`/trade/query`) quando o pedido ainda está pendente
- Webhook com validação da assinatura `Pagsmile-Signature` (HMAC-SHA256)
- Máquina de estados do pagamento: impede regressão de status (ex.: webhook atrasado de `EXPIRED` depois de `PAID`) e torna o webhook idempotente
- Conferência do valor recebido no webhook contra o valor do pedido
- Reserva de ingressos enquanto o PIX está pendente, para não vender acima da capacidade
- Valor do pedido sempre calculado no servidor (o cliente não envia preço)
- Modo `mock` do gateway para avaliar o projeto sem credenciais, inclusive simulando o webhook assinado
- Documentação OpenAPI/Swagger em `/api/docs`

## Tecnologias

| Camada | Stack |
| --- | --- |
| Backend | Node.js 22, TypeScript, Express 5, Zod, better-sqlite3 (SQLite), JWT, bcrypt, Helmet, express-rate-limit, Pino |
| Frontend | React 19, TypeScript, Vite, React Router, CSS puro (responsivo) |
| Testes | Vitest, Supertest, Testing Library |
| Infra | Docker, Docker Compose, Nginx, GitHub Actions |

SQLite foi escolhido para simplificar a execução local (nenhum serviço extra) sem abrir mão de transações, chaves estrangeiras e migrações versionadas. O acesso ao banco fica isolado em repositórios, então trocar por PostgreSQL afetaria apenas essa camada.

## Arquitetura

```
projeto-luiz-jandoza/
├── backend/
│   ├── src/
│   │   ├── config/env.ts            validação das variáveis de ambiente (falha ao subir se algo estiver errado)
│   │   ├── db/                      conexão, migrações e seed dos eventos
│   │   ├── gateways/
│   │   │   ├── types.ts             contrato PaymentGateway
│   │   │   ├── pagsmile/            cliente HTTP, assinatura do webhook e mapa de status
│   │   │   └── mock/                gateway simulado com o mesmo formato da Pagsmile
│   │   ├── middlewares/             auth JWT, validação, tratamento de erros
│   │   ├── modules/
│   │   │   ├── auth/                cadastro, login, /me
│   │   │   ├── events/              catálogo e disponibilidade
│   │   │   ├── payments/            regras de pagamento, repositório, rotas
│   │   │   └── webhooks/            endpoint de notificação da Pagsmile
│   │   ├── docs/openapi.yaml
│   │   ├── app.ts                   montagem do Express (injeção de dependências)
│   │   └── server.ts
│   └── tests/
├── frontend/
│   └── src/
│       ├── api/                     cliente HTTP tipado
│       ├── auth/                    contexto de autenticação
│       ├── components/
│       ├── hooks/                   polling do pagamento, contagem regressiva
│       └── pages/
└── docker-compose.yml
```

As regras de negócio (`PaymentsService`) dependem apenas da interface `PaymentGateway`. A implementação concreta é escolhida pela variável `PAYMENT_GATEWAY`, o que permite adicionar outro gateway (por exemplo, Juntos Se Faz) criando uma nova classe, sem alterar regras de pagamento.

### Status do pagamento

| Status interno | Status Pagsmile |
| --- | --- |
| `PENDING` | `INITIAL`, `PROCESSING`, `AUTHORIZED`, `RISK_CONTROLLING` |
| `PAID` | `SUCCESS` (e estados de reembolso em andamento) |
| `FAILED` | `REFUSED`, `REFUSE_FAILED` |
| `EXPIRED` | `EXPIRED` |
| `CANCELED` | `CANCEL` |
| `REFUNDED` | `REFUNDED`, `CHARGEBACK` |

Transições permitidas: `PENDING` vai para qualquer estado final; `FAILED`, `EXPIRED` e `CANCELED` só podem virar `PAID` (confirmação tardia do banco); `PAID` só pode virar `REFUNDED`. Qualquer outra notificação é registrada na linha do tempo como `IGNORED_*` e não altera o pedido.

## Gateway escolhido e integração

**Gateway: [Pagsmile](https://www.pagsmile.com/)**, produto Payin, método PIX (Brasil), ambiente sandbox `https://gateway-test.pagsmile.com`.

A escolha foi pela documentação pública e detalhada (endpoints, payloads, status e assinatura de webhook).

### Fluxo

```
Frontend            API do projeto                   Pagsmile
   |  POST /payments    |                                |
   |------------------->| valida dados, calcula valor,   |
   |                    | reserva ingressos (PENDING)    |
   |                    |  POST /trade/pay (PIX)         |
   |                    |------------------------------->|
   |                    |<-------------------------------|
   |                    |  trade_no, qr_code, qr_code_img|
   |<-------------------|                                |
   |  exibe QR Code     |                                |
   |                    |                                |
   |  GET /payments/:id (a cada 4s enquanto PENDING)     |
   |------------------->|  POST /trade/query             |
   |                    |------------------------------->|
   |                    |                                |
   |                    |  POST /api/webhooks/pagsmile   |
   |                    |<-------------------------------| pagador concluiu o PIX
   |                    | valida HMAC, confere valor,    |
   |                    | atualiza status -> "success"   |
   |  status PAID       |                                |
```

### Detalhes da implementação (`backend/src/gateways/pagsmile`)

- **Autenticação:** header `Authorization: Basic base64(app_id:security_key)`.
- **Criação (`POST /trade/pay`):** envia `app_id`, `method: "PIX"`, `out_trade_no` único gerado pela aplicação, `order_amount` em string decimal (`"198.00"`), `order_currency: "BRL"`, `timestamp` no formato `yyyy-MM-dd HH:mm:ss` (fuso de São Paulo), `notify_url`, `buyer_id` e `customer` com `identify.type = CPF`. Da resposta são usados `trade_no`, `trade_status`, `qr_code` (copia e cola), `qr_code_img`/`qr_code_url` e `pay_url`.
- **Consulta (`POST /trade/query`):** usada sempre que o front consulta um pedido ainda pendente. Garante a atualização mesmo que o webhook não chegue (por exemplo, rodando localmente sem URL pública).
- **Erros:** respostas com `code` diferente de `10000` (ex.: `40002 / duplicate-out_trade_no`) viram `GatewayError` (HTTP 502 para o cliente, com a mensagem do gateway). Timeout e falha de rede são tratados separadamente. Se a criação falhar, o pedido é marcado como `FAILED` e os ingressos voltam para a venda.
- **Webhook (`POST /api/webhooks/pagsmile`):** o corpo é lido **bruto**, sem re-serializar, e o HMAC-SHA256 é comparado ao `v2` do header `Pagsmile-Signature` com `timingSafeEqual`. O `t` precisa estar dentro de 5 minutos. Depois disso o valor é conferido com o pedido e a resposta é `200 success`, como a documentação exige.

### Testando com o sandbox real

1. Crie uma conta de testes na Pagsmile e copie `App ID` e `Security Key` do painel.
2. No `backend/.env`, defina `PAYMENT_GATEWAY=pagsmile`, `PAGSMILE_APP_ID` e `PAGSMILE_SECURITY_KEY`.
3. Para receber webhooks localmente, exponha a API (ex.: `ngrok http 3333`) e coloque a URL em `PUBLIC_API_URL`.
4. Dados de teste da documentação: CPF `110.323.418-82`, nome `Test User Name`.

Sem a URL pública o fluxo continua funcionando: o status é atualizado pela consulta ativa ao `/trade/query`.

### Modo simulado (`PAYMENT_GATEWAY=mock`)

Padrão no `.env.example`, para que qualquer pessoa consiga avaliar o projeto sem credenciais. O `MockGateway` gera um QR Code ilustrativo e, na tela de pagamento, aparecem os botões **Pagou / Recusado / Expirou**. Eles geram um webhook com o mesmo formato e a mesma assinatura HMAC da Pagsmile, que passa pelo mesmo caminho de código do webhook real. A rota de simulação retorna erro quando o gateway configurado é a Pagsmile.

## Como rodar localmente

Pré-requisitos: Node.js 20+ e npm. Para Docker, Docker 24+.

O código fica na pasta `projeto-luiz-jandoza/projeto-luiz-jandoza`. Os comandos abaixo são executados a partir dela:

```bash
cd projeto-luiz-jandoza/projeto-luiz-jandoza
```

### Opção 1: Docker Compose

```bash
cp backend/.env.example backend/.env
# edite JWT_SECRET (e as credenciais da Pagsmile, se for usar o sandbox real)
docker compose up --build
```

- Aplicação: http://localhost:8080
- API: http://localhost:3333/api
- Swagger: http://localhost:3333/api/docs

O banco SQLite fica no volume `projeto-data`.

### Opção 2: Node

```bash
# API
cd backend
cp .env.example .env
npm install
npm run dev          # http://localhost:3333

# Frontend (outro terminal)
cd frontend
npm install
npm run dev          # http://localhost:5173 (proxy de /api para a porta 3333)
```

Os eventos são inseridos automaticamente na primeira execução. Crie uma conta pela tela de cadastro.

### Opção 3: imagem única (usada no deploy)

O `Dockerfile` da pasta do projeto gera uma imagem só com a API e o frontend já compilado. A API serve a interface e as rotas `/api` no mesmo endereço, sem precisar configurar CORS.

```bash
cd projeto-luiz-jandoza/projeto-luiz-jandoza
docker build -t projeto-luiz-jandoza .
docker run -p 3333:3333 -e JWT_SECRET=um-segredo-com-pelo-menos-32-caracteres projeto-luiz-jandoza
```

## Deploy

A aplicação está configurada para o [Render](https://render.com) pelo arquivo `render.yaml` (Blueprint), na raiz do repositório:

1. No Render, clique em **New > Blueprint** e selecione este repositório.
2. O Render lê o `render.yaml`, cria o serviço com o `Dockerfile` do projeto e gera o `JWT_SECRET` automaticamente.
3. Ao final do build, a aplicação fica disponível em `https://<nome-do-serviço>.onrender.com`.

O endereço público é usado automaticamente como `notify_url` do webhook e como origem permitida no CORS. Para usar o sandbox real, basta preencher `PAGSMILE_APP_ID` e `PAGSMILE_SECURITY_KEY` no painel do serviço e mudar `PAYMENT_GATEWAY` para `pagsmile`.

Limitações do plano gratuito: o serviço hiberna após um período sem acesso (o primeiro acesso seguinte leva cerca de 30 segundos) e o disco não é persistente, então o banco SQLite volta ao estado inicial quando o serviço reinicia. Para produção, o próximo passo seria um banco gerenciado, como PostgreSQL.

### Scripts

| Pasta | Comando | Descrição |
| --- | --- | --- |
| backend | `npm run dev` | API em modo watch |
| backend | `npm run build && npm start` | build e execução de produção |
| backend | `npm test` | testes |
| backend | `npm run typecheck` | checagem de tipos |
| frontend | `npm run dev` | Vite dev server |
| frontend | `npm run build` | build de produção |
| frontend | `npm test` | testes |

## Variáveis de ambiente

Arquivo `backend/.env` (modelo em `backend/.env.example`):

| Variável | Obrigatória | Padrão | Descrição |
| --- | --- | --- | --- |
| `NODE_ENV` | não | `development` | `development`, `production` ou `test` |
| `PORT` | não | `3333` | porta da API |
| `LOG_LEVEL` | não | `info` | nível de log do Pino |
| `DATABASE_PATH` | não | `./data/projeto.db` | arquivo SQLite |
| `JWT_SECRET` | **sim** | | segredo do JWT, mínimo 32 caracteres |
| `JWT_EXPIRES_IN` | não | `8h` | validade do token |
| `CORS_ORIGIN` | não | `http://localhost:5173` | origens permitidas, separadas por vírgula |
| `PUBLIC_API_URL` | não | `http://localhost:3333` | base do `notify_url` enviado à Pagsmile (no Render usa `RENDER_EXTERNAL_URL` automaticamente) |
| `STATIC_DIR` | não | | pasta com o build do frontend; quando definida, a API também serve a interface |
| `DEMO_ACCOUNT` | não | `true` | cria a conta de demonstração ao iniciar a API |
| `PAYMENT_GATEWAY` | não | `mock` | `mock` ou `pagsmile` |
| `PAGSMILE_BASE_URL` | não | `https://gateway-test.pagsmile.com` | URL do sandbox |
| `PAGSMILE_APP_ID` | com `pagsmile` | | App ID do painel |
| `PAGSMILE_SECURITY_KEY` | com `pagsmile` | | Security Key do painel |
| `PAGSMILE_WEBHOOK_SECRET` | não | security key | chave para validar a assinatura do webhook |
| `PAGSMILE_TIMEOUT_MS` | não | `15000` | timeout das chamadas ao gateway |

Frontend (`frontend/.env`, opcional): `VITE_API_URL` para apontar para uma API em outro domínio. Em branco, usa o mesmo domínio (`/api`).

A API valida todas as variáveis ao iniciar e não sobe se algo obrigatório faltar.

## API

Documentação interativa em **`/api/docs`** (Swagger UI) e especificação em `/api/openapi.json`.

| Método | Rota | Auth | Descrição |
| --- | --- | --- | --- |
| GET | `/api/health` | | status e gateway ativo |
| POST | `/api/auth/register` | | cadastro |
| POST | `/api/auth/login` | | login |
| GET | `/api/auth/me` | JWT | usuário logado |
| GET | `/api/events` | | lista de eventos |
| GET | `/api/events/:idOuSlug` | | detalhe do evento |
| POST | `/api/payments` | JWT | cria pagamento PIX |
| GET | `/api/payments` | JWT | histórico (`status`, `page`, `pageSize`) |
| GET | `/api/payments/:id` | JWT | consulta pagamento (sincroniza com o gateway se pendente) |
| POST | `/api/payments/:id/simulate` | JWT | simula resultado (apenas modo `mock`) |
| POST | `/api/webhooks/pagsmile` | assinatura | notificação da Pagsmile |

Exemplo:

```bash
curl -X POST http://localhost:3333/api/payments \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"eventId":"evt_cinema_gramado","quantity":2,"customer":{"name":"Test User Name","email":"test@pagsmile.com","cpf":"110.323.418-82"}}'
```

Erros seguem sempre o mesmo formato:

```json
{
  "error": {
    "code": "BAD_REQUEST",
    "message": "Dados inválidos",
    "details": [{ "field": "customer.cpf", "message": "CPF inválido" }]
  }
}
```

## Testes

```bash
cd backend && npm test    # 33 testes
cd frontend && npm test   # 5 testes
```

Cobrem:
- validação de CPF e mascaramento
- assinatura do webhook (corpo alterado, segredo errado, timestamp antigo)
- cliente da Pagsmile com `fetch` simulado: URL, header Basic, payload, erros de negócio, falha de rede, consulta e mapa de status
- fluxo HTTP completo: criação, validação, estoque e reserva, webhook, idempotência, valor divergente, regressão de status, isolamento entre usuários, histórico, falha do gateway e sincronização por consulta
- autenticação: cadastro, login, e-mail duplicado, senha fraca, token inválido, JSON malformado
- frontend: utilitários e validação/erros da tela de login

O GitHub Actions (`.github/workflows/ci.yml`) roda typecheck, testes e build a cada push.

## Segurança

- Credenciais apenas em variáveis de ambiente; `.env` no `.gitignore`, com `.env.example` de modelo
- Validação de todas as entradas com Zod (body, params e query)
- Valor do pedido calculado no servidor
- Webhook autenticado por HMAC-SHA256 com comparação em tempo constante e janela de tempo
- Conferência do valor do webhook antes de confirmar o pagamento
- Senhas com bcrypt; login com mensagem genérica e tempo equalizado para não revelar e-mails cadastrados
- JWT com algoritmo fixo (`HS256`) e expiração
- Pedidos isolados por usuário (acesso a pedido de outro usuário retorna 404)
- CPF armazenado mascarado (`***.323.418-**`); o número completo só vai para o gateway
- Helmet, CORS restrito, limite de tamanho de body e rate limit (geral, login e criação de pagamento)
- Erros internos nunca expõem stack trace ao cliente; header `Authorization` é omitido dos logs
- Container da API roda com usuário sem privilégios

## Decisões e limitações

- **PIX via `/trade/pay` (integração direta)** em vez do checkout hospedado: o QR Code aparece dentro da própria aplicação. O `pay_url` retornado também é exibido como alternativa.
- **Expiração:** o pedido expira localmente em 30 minutos e os ingressos voltam para a venda. Se o banco confirmar depois disso, o webhook ainda move o pedido para `PAID`, porque o dinheiro foi recebido.
- **Webhook síncrono:** o processamento é rápido (SQLite local), então é feito antes de responder. Em produção com volume, o ideal seria enfileirar e responder `success` imediatamente.
- **Credenciais do sandbox:** não foram obtidas porque o painel da Pagsmile exige a verificação KYB de empresa. O desenvolvimento foi validado com o modo `mock` e com testes que reproduzem os contratos da documentação da Pagsmile, mas a integração ainda não foi executada contra o sandbox real. Com as credenciais em mãos, basta configurar o `.env` (ver [Testando com o sandbox real](#testando-com-o-sandbox-real)).
- **Catálogo de eventos:** os nomes são de festivais reais (Lollapalooza Brasil, The Town, Festival de Parintins, Festival de Cinema de Gramado, Oktoberfest Blumenau e Tomorrowland Brasil), usados apenas como exemplo. Datas, preços e capacidade são fictícios, e o projeto não tem relação com os organizadores. O aviso também aparece no rodapé da aplicação.
- **Juntos Se Faz:** não integrado. A interface `PaymentGateway` já permite adicioná-lo como segunda implementação.

## Uso de inteligência artificial

**Ferramenta utilizada:** Claude (Anthropic), em modo agente com acesso a terminal.

### Onde a IA teve mais liberdade: design e interface

A identidade visual e a experiência do usuário foram a área em que mais deleguei à IA. Usei componentes do [21st.dev](https://21st.dev) como referência (Ticket Card, Admit One Ticket, Boarding Pass, Receipt e Ticket Confirmation Card), e a IA recriou essas ideias em CSS próprio, sem adicionar Tailwind ou bibliotecas de UI:

- cards de evento em formato de ingresso, com canhoto que rasga ao clicar e inclinação 3D com brilho
- tela de login dividida, com ingresso interativo
- tela de pagamento em estilo recibo térmico, com carimbo de "PAGO" e ingresso que vira para mostrar o verso
- layout responsivo, estados de carregamento, erro e vazio


### Minha postura com banco de dados e segurança

Não gosto de usar IA nas partes de banco de dados, autenticação, credenciais e integração de pagamento, porque um erro pequeno nessas áreas vira uma brecha de segurança. Por isso essa parte foi na mão mesmo

- **Banco de dados:** todas as consultas usam parâmetros (`prepare` com `?` ou `@campo`), sem concatenar entrada do usuário em SQL; migrações versionadas e transações nas operações que mexem em pedido e estoque
- **Autenticação:** senha com bcrypt, JWT com algoritmo fixo e expiração, mensagem de login genérica
- **Pagamento:** valor calculado no servidor, assinatura HMAC do webhook validada no corpo bruto com comparação em tempo constante, conferência do valor recebido e bloqueio de regressão de status
- **Dados sensíveis:** credenciais apenas em `.env`, CPF armazenado mascarado, header de autorização fora dos logs

### Como validei

- Conferência dos endpoints e campos da Pagsmile contra a documentação oficial
- 38 testes automatizados (backend e frontend), incluindo cenários de ataque: webhook com assinatura falsa, valor adulterado, acesso a pedido de outro usuário, JSON malformado
- Typecheck e build sem erros
- Fluxo completo testado manualmente em desktop e celular: cadastro, compra, QR Code, confirmação e histórico
