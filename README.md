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

2. Crie `apps/api/.env` a partir de `apps/api/.env.example`, se precisar alterar a porta.
3. Inicie front-end e API juntos:

   ```bash
   npm run dev
   ```

4. Acesse o front-end em `http://localhost:5173`. A verificacao da API esta em `http://localhost:3000/health`.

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
- `docs/escopo-mvp.md`: escopo proposto e itens reservados para depois do MVP.
- `docs/desenvolvimento.md`: preparacao do ambiente e fluxo de trabalho.

## Status

O workspace contem a estrutura inicial e a rota de verificacao da API. O escopo do MVP esta documentado como proposta para aprovacao da equipe; as funcionalidades de produto ainda nao foram implementadas.
