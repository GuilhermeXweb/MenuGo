# MenuGo

Sistema web para operação de restaurantes: administração, cardápio digital por mesa, pedidos via QR Code e acompanhamento da cozinha.

## Arquitetura

O projeto contém uma aplicação Next.js na raiz, que serve a interface e encaminha as rotas de API para os handlers Express em `apps/api`. A persistência usa MongoDB/Mongoose e a validação de dados de entrada usa Zod. `apps/web` é a aplicação Vite legada/alternativa e não faz parte dos comandos de build e execução da aplicação Next.js.

## Requisitos

- Node.js 22.18 ou superior
- npm 10 ou superior
- MongoDB local ou MongoDB Atlas

## Configuração local

Instale as dependências:

```bash
npm install
```

Crie `.env.local` na raiz a partir de `.env.example` e configure:

```dotenv
MONGODB_URI=mongodb://localhost:27017/menugo
SESSION_SECRET=use-uma-chave-aleatoria-com-pelo-menos-32-caracteres
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Use uma URI apropriada ao seu ambiente. `NEXT_PUBLIC_APP_URL` deve ser a URL pública acessível pelos dispositivos que escaneiam os QR Codes. Não reutilize credenciais de exemplo em produção.

Inicie o modo de desenvolvimento:

```bash
npm run dev
```

A aplicação fica em `http://localhost:3000`. Para produção:

```bash
npm run build
npm start
```

## Funcionalidades

### Acesso e proteção

- Cadastro de restaurante e responsável, login, logout e sessão por cookie.
- Perfis `OWNER`, `MANAGER`, `KITCHEN` e `SERVER`, com permissões por operação.
- Isolamento dos registros por restaurante.
- Limitação de tentativas em rotas sensíveis, cabeçalhos de segurança, limite de corpo JSON e erros HTTP padronizados.

### Administração e operação

- Dashboard e exportação CSV por data/status.
- Gestão de categorias e produtos, disponibilidade, ordenação e imagens.
- Gestão de mesas, contas/comandas e configurações do restaurante.
- Fila da cozinha, atualização de status, cancelamento com motivo e histórico de pedidos.

### Cardápio e pedidos

- Cardápio público identificado por restaurante e mesa/QR Code.
- Carrinho, notas por item, criação idempotente do pedido e acompanhamento por token.
- Atualização periódica da fila e do acompanhamento do pedido.

## Validações de entrada

Os schemas Zod estão em `apps/api/src/validation.ts` e são exportados também por `src/validations/index.ts`. Incluem validação/normalização de e-mail; limites de tamanho e formato de nomes, senha, telefone e slug; ObjectIds MongoDB; URL de imagens/logo; valores booleanos e inteiros; limites de itens e quantidades; identificadores únicos nas operações de ordenação/mescla; enums de status; motivo obrigatório apenas no cancelamento; datas ISO no formato `AAAA-MM-DD`; e UUID do token de acompanhamento.

Os limites exatos são definidos nos schemas. Datas de consulta validam o formato, não a existência de uma data no calendário. O preço do pedido pode incluir `expectedPriceCents`, mas a regra de preço efetivamente aplicado deve ser conferida na criação do pedido no servidor; o valor enviado pelo cliente não deve ser considerado confiável.

## Verificações

**Status informado: 100% concluídas** (conforme confirmação da equipe do projeto).
Este ambiente não reexecutou os comandos; para reproduzir a conferência, use os
comandos abaixo. Os testes de integração exigem `TEST_MONGODB_URI` ou
`MONGODB_URI` apontando para uma base de teste descartável. Não use banco de
produção.

Comandos disponíveis na raiz:

```bash
npm run typecheck
npm run build
npm run test:api
```

`test:api` compila a API e executa os testes de validação, fluxo de pedidos e integração. `npm test` é um alias para `npm run test:api`.

## Rotas principais

- Autenticação: `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`.
- Administração: `/api/categories`, `/api/products`, `/api/tables`, `/api/restaurant`.
- Operação: `/api/dashboard`, `/api/kitchen/orders`.
- Público: `/api/public/menu/:slug/:tableId`, `/api/public/orders` e `/api/public/orders/:trackingToken`.
- Saúde: `/health` e `/ready`.

## Estrutura relevante

- `src/app`: páginas e rotas Next.js, incluindo o adaptador da API.
- `src/server`: aplicação Express, autenticação, banco e serviços usados pelo adaptador.
- `apps/api/src`: implementação da API, schemas Zod, rotas e regras de fluxo.
- `apps/api/test`: testes automatizados da API.
- `apps/web`: interface Vite legada/alternativa, não utilizada pelos scripts da raiz.
- `docs/escopo-mvp.md` e `docs/desenvolvimento.md`: escopo e notas de desenvolvimento.
