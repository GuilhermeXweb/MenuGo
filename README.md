# MenuGo

## Arquitetura full-stack

O MenuGo roda como uma única aplicação Next.js com App Router. A interface
existente foi reaproveitada em `apps/web/src/App.tsx` durante a migração
incremental, enquanto os endpoints são atendidos pelo próprio processo Next
em `src/app/api/[...path]`. A camada de dados continua usando MongoDB Atlas,
Mongoose, Zod e os modelos existentes; o `apps/api` não precisa ser iniciado
como servidor independente.

Para iniciar o projeto:

```bash
npm install
npm run dev
```

O build de produção é único:

```bash
npm run build
npm start
```

Configure `MONGODB_URI` e `SESSION_SECRET` no `.env.local` a partir de
`.env.example`. Na Vercel, use as mesmas variáveis no ambiente do projeto.
Defina também `NEXT_PUBLIC_APP_URL` com o domínio público para que os QR Codes
gerados apontem para a URL correta.

Sistema web para operação de restaurantes, com painel administrativo, cardápio digital por mesa, pedidos pelo QR Code e acompanhamento do preparo pelo cliente.

## Visão geral

O MenuGo conecta três fluxos principais:

- Administração do restaurante: catálogo, categorias, mesas, QR Codes, configurações e indicadores.
- Operação da cozinha: fila de pedidos, detalhes, transições de status, cancelamento e entrega.
- Cliente: acesso ao cardápio pelo QR Code, filtro opcional por categoria, carrinho, envio do pedido e acompanhamento.

## Funcionalidades implementadas

### Acesso e segurança

- Cadastro de restaurante e usuário responsável; o identificador público do cardápio é gerado automaticamente a partir do nome, com sufixo em caso de repetição.
- Login por e-mail e senha, logout, sessão persistida e redirecionamento entre área pública e administrativa. Cada e-mail identifica uma única conta no sistema.
- Controle de acesso por papel: `OWNER`, `MANAGER`, `KITCHEN` e `SERVER`.
- Isolamento dos dados por restaurante.
- Validação de payloads, cookies de sessão, proteção HTTP e tratamento padronizado de erros.

### Painel administrativo

- Dashboard com pedidos do dia, pedidos em andamento, pedidos prontos e valor movimentado.
- Filtro por data e status para exportação CSV.
- Dropdowns personalizados com navegação por teclado.
- Cadastro, edição, ordenação, disponibilidade e exclusão de produtos.
- Cadastro, edição, ordenação, ativação/desativação e exclusão de categorias.
- Cadastro, edição, ativação/desativação e exclusão de mesas.
- Confirmações visuais padronizadas para apagar, desativar e indisponibilizar itens.
- Configurações do restaurante, mensagem do cardápio, logo, recebimento de pedidos e estimativa de preparo.
- Gestão de comandas e fechamento operacional por mesa.

### Cardápio e cliente

- Cardápio público acessível pelo QR Code individual de cada mesa.
- URL pública configurável para uso em rede local ou publicação online.
- Layout responsivo para computador e celular.
- Banner visual do restaurante, produtos com imagens e placeholders quando não houver imagem.
- Filtro opcional por categoria em menu suspenso.
- Visualização de detalhes, observação para a cozinha e controle de quantidade.
- Carrinho persistente durante a navegação.
- Confirmação do pedido com chave de idempotência.
- Tela de sucesso com retorno ao cardápio e botão para acompanhar o pedido.
- Tela de acompanhamento com histórico de status, atualização automática e retorno ao cardápio do cliente.
- Remoção automática do pedido ativo quando ele é entregue ou cancelado, exibindo “Você não tem pedido no momento.”

### Cozinha e pedidos

- Fila de pedidos com filtros de status.
- Detalhes do pedido e histórico de alterações.
- Fluxo controlado: recebido, em preparo, pronto, entregue ou cancelado.
- Atualização periódica da fila e alertas para novos pedidos.
- Cancelamento com motivo obrigatório.
- Preservação dos dados históricos dos pedidos mesmo após alterações no catálogo.

### Interface e instalação

- Identidade visual MenuGo aplicada às áreas pública e administrativa.
- Navegação pública com botão voltar contextual.
- Ilustração temática de cozinha na página inicial.
- Layout adaptado para telas menores e tablets.
- Manifesto, ícones e shell básico de PWA.

## Login de teste

- E-mail: `admin-64342b8afb@example.test`
- Senha: `MGo-THahiT16A6sorKOrUOLvpLr2`

Use essas credenciais somente em ambiente de desenvolvimento/teste.

## Requisitos

- Node.js 22.18 ou superior
- npm 10 ou superior
- Git
- MongoDB local ou MongoDB Atlas

## Configuração

Instale as dependências na raiz:

```bash
npm install
```

Copie os arquivos de exemplo e configure as variáveis:

```bash
copy apps\api\.env.example apps\api\.env
copy apps\web\.env.example apps\web\.env
```

Em `apps/api/.env`, defina principalmente `MONGODB_URI`, `SESSION_SECRET` e `PORT`.

Em `apps/web/.env`, defina `VITE_PUBLIC_APP_URL` quando os QR Codes precisarem apontar para outro computador, celular ou domínio. Em desenvolvimento local, o padrão é `http://localhost:5173`.

## Executar localmente

Prepare os índices do banco:

```bash
npm run db:setup
```

Inicie front-end e API juntos:

```bash
npm run dev
```

Ou inicie cada parte separadamente:

```bash
npm run dev:web
npm run dev:api
```

Acesse o front-end em `http://localhost:5173`, a API em `http://localhost:3000`, a saúde em `/health` e a prontidão do banco em `/ready`.

Para criar dados fictícios, configure `SEED_RESTAURANT_SLUG`, `SEED_EMAIL` e `SEED_PASSWORD` no ambiente e execute `npm run db:seed`. O script de seed não usa credenciais predefinidas.

## Validação

```bash
npm run typecheck
npm run build
npm run test:api
```

Os testes da API cobrem autenticação, permissões, isolamento por restaurante, validações, catálogo, mesas, pedidos, transições de status e cozinha. Os testes de integração precisam de `TEST_MONGODB_URI` ou `MONGODB_URI` e devem usar uma base de teste.

## Estrutura

- `apps/web`: aplicação React, TypeScript, Vite e Tailwind CSS.
- `apps/web/src/App.tsx`: rotas, páginas e fluxos principais da interface.
- `apps/web/src/styles.css`: identidade visual, responsividade, dropdowns e modais.
- `apps/web/src/api.ts`: tipos e cliente HTTP do front-end.
- `apps/api`: API Node.js, Express, TypeScript e Mongoose.
- `apps/api/src/models.ts`: modelos, enums e índices MongoDB.
- `apps/api/src/routes`: rotas de autenticação, catálogo, restaurante, mesas, pedidos, cozinha, dashboard e cardápio público.
- `apps/api/src/order-workflow.ts`: regras de transição e autorização dos status.
- `apps/api/test`: testes unitários, de validação, fluxo de pedidos e integração.
- `docs/escopo-mvp.md`: escopo e backlog do produto.
- `docs/desenvolvimento.md`: preparação do ambiente e fluxo de trabalho.
- `MenuGo_Lista_Completa_de_Tasks_Detalhada.pdf`: planejamento original do projeto.

## Principais rotas da API

- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- `GET|POST /api/categories`, `PATCH /api/categories/:id`, `DELETE /api/categories/:id`, `PATCH /api/categories/order`
- `GET|POST /api/products`, `PATCH|DELETE /api/products/:id`, `PATCH /api/products/order`
- `GET|POST /api/tables`, `PATCH|DELETE /api/tables/:id`, `GET /api/tables/accounts`, `POST /api/tables/:id/close-account`
- `GET /api/dashboard/orders.csv`
- `GET /api/kitchen/orders`, `PATCH /api/kitchen/orders/:id/status`
- `GET /api/public/menu/:slug/:tableId`, `POST /api/public/orders`, `GET /api/public/orders/:trackingToken`

## Estado do projeto

O MVP funcional está implementado e validado em desenvolvimento. As principais etapas do planejamento foram atendidas:

- Estrutura, front-end, API, estilos e versionamento: concluídos.
- Persistência MongoDB/Mongoose, autenticação, autorização e isolamento: concluídos.
- Administração, dashboard, catálogo, mesas, QR Codes e configurações: implementados.
- Cardápio público, carrinho, pedido, confirmação e acompanhamento: implementados.
- Cozinha, status, cancelamento, entrega, sincronização e histórico: implementados.
- Testes automatizados da API, validações e fluxo de pedidos: implementados.
- PWA, responsividade, acessibilidade visual, imagens e confirmações estilizadas: implementados em desenvolvimento.

## Próximas validações antes da publicação

- Validar o fluxo completo cliente-cozinha em dispositivos distintos.
- Testar instalação e reconexão do PWA em celulares reais.
- Revisar responsividade e acessibilidade em diferentes tamanhos de tela.
- Publicar front-end e API em HTTPS com domínio acessível pelos QR Codes.
- Configurar produção, backup, observabilidade e credenciais fora do repositório.
