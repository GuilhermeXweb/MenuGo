# Ambiente e fluxo de desenvolvimento

## Ferramentas

- Node.js 22.18 ou superior e npm 10 ou superior.
- Git para versionamento.
- VS Code ou editor equivalente.
- Navegador atualizado para validar a aplicacao web.

## Primeira execucao

Na pasta raiz do projeto:

```bash
npm install
npm run dev
```

O comando `npm run dev` inicia o Vite em `http://localhost:5173` e a API Express na porta `3000`. A rota `GET http://localhost:3000/health` deve responder com status HTTP 200 e JSON indicando que o servico esta ativo.

Para configurar a API, copie `apps/api/.env.example` para `apps/api/.env`. Arquivos `.env` sao locais e nao devem ser versionados.

## Comandos

| Comando | Uso |
| --- | --- |
| `npm run dev` | Inicia front-end e API em paralelo |
| `npm run dev:web` | Inicia somente o front-end |
| `npm run dev:api` | Inicia somente a API |
| `npm run typecheck` | Verifica os tipos TypeScript dos workspaces |
| `npm run build` | Gera os builds de producao dos workspaces |

## Convencoes iniciais

- Manter o front-end em `apps/web` e a API em `apps/api`.
- Usar TypeScript estrito e nomes descritivos.
- Guardar configuracao local em variaveis de ambiente; nao incluir segredos no codigo ou no Git.
- Fazer commits pequenos, com mensagens que descrevam a mudanca, e revisar alteracoes antes de integrar.

## Banco de dados e API (Etapa 2)

- Configure MongoDB e `MONGODB_URI` em `apps/api/.env`; o exemplo local escuta apenas em `127.0.0.1`; nao versione o arquivo `.env`.
- `SESSION_SECRET` deve ser aleatorio e ter pelo menos 32 caracteres. Em producao, o cookie de sessao usa `Secure` e `HttpOnly`.
- `npm run db:setup` conecta ao MongoDB e cria/verifica os indices dos modelos.
- `npm run db:seed` exige `SEED_RESTAURANT_SLUG`, `SEED_EMAIL` e `SEED_PASSWORD`; os dados inseridos sao ficticios.

As colecoes MongoDB armazenam restaurantes, usuarios, sessoes, categorias, produtos, mesas, pedidos e sequencias. Itens e historico de status ficam embutidos no documento do pedido para persistencia atomica do snapshot; indices unicos protegem slugs, e-mails de usuarios, nomes por restaurante e chaves de idempotencia. O slug publico e gerado automaticamente a partir do nome do restaurante; nomes repetidos recebem um sufixo numerico. O login usa e-mail e senha, portanto cada e-mail deve pertencer a uma unica conta, mesmo entre restaurantes. Antes de aplicar o indice em uma base existente, resolva eventuais e-mails repetidos entre restaurantes; o setup do banco nao remove nem altera contas automaticamente. Precos sao inteiros em centavos. O servidor deriva o restaurante da sessao autenticada nas rotas administrativas; para criar pedido publico, deriva-o da mesa e valida produtos, categorias e precos no banco. A chave `Idempotency-Key` evita gravacao duplicada e a reutilizacao com conteudo diferente e rejeitada.

O status `/health` indica que o processo esta ativo; `/ready` consulta o banco e indica se a API esta pronta para atender operacoes.

## Git

O diretorio raiz deve ser inicializado como repositorio Git. Antes de registrar alteracoes, confira `git status` e revise os arquivos staged. Nunca adicione arquivos `.env`, dependencias instaladas ou builds gerados.
