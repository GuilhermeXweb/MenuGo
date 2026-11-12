# MenuGo

Sistema web para apoiar a operacao de restaurantes, do cardapio por mesa ao acompanhamento de pedidos.

## Requisitos

- Node.js 22.18 ou superior
- npm 10 ou superior
- Git

## Executar localmente

1. Instale as dependencias na raiz:

   ```bash
   npm install
   ```

2. Instale e inicie o MongoDB Community localmente na porta `27017`.
3. Copie `apps/api/.env.example` para `apps/api/.env` e ajuste `MONGODB_URI` e `SESSION_SECRET`.
4. Crie/verifique os indices das colecoes:

   ```bash
   npm run db:setup
   ```

5. Inicie front-end e API juntos:

   ```bash
   npm run dev
   ```

6. Acesse o front-end em `http://localhost:5173`. A verificacao da API esta em `http://localhost:3000/health`; a prontidao do MongoDB pode ser conferida em `/ready`.

Para criar dados ficticios, configure `SEED_RESTAURANT_SLUG`, `SEED_EMAIL` e `SEED_PASSWORD` no ambiente e execute `npm run db:seed`. O script nao usa credenciais predefinidas.

Para executar somente uma parte:

```bash
npm run dev:web
npm run dev:api
```

## Validacao

```bash
npm run typecheck
npm run build
```

## Estrutura

- `apps/web`: aplicacao React, TypeScript, Vite e Tailwind CSS.
- `apps/api`: servidor Node.js, Express e TypeScript.
- `apps/api/src/models.ts`: modelos Mongoose, validacoes e indices MongoDB.
- `docs/escopo-mvp.md`: escopo proposto e itens reservados para depois do MVP.
- `docs/desenvolvimento.md`: preparacao do ambiente e fluxo de trabalho.

## API inicial

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET|POST /api/categories`, `PATCH /api/categories/:id`
- `GET|POST /api/products`, `PATCH /api/products/:id`
- `GET|POST /api/tables`, `PATCH /api/tables/:id`
- `POST /api/public/orders` (requer chave `Idempotency-Key`)

As rotas administrativas exigem sessao e papel OWNER ou MANAGER. Valores monetarios sao armazenados em centavos inteiros. Consulte `docs/desenvolvimento.md` para detalhes da validacao.

## Status

A Etapa 1 e a implementacao da Etapa 2 estao concluidas usando MongoDB. Configure o MongoDB local e `MONGODB_URI` para executar os fluxos persistidos. Os dados do PostgreSQL local anterior nao sao migrados automaticamente. O escopo do MVP continua como proposta para aprovacao da equipe.
