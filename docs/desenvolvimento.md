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

## Git

O diretorio raiz deve ser inicializado como repositorio Git. Antes de registrar alteracoes, confira `git status` e revise os arquivos staged. Nunca adicione arquivos `.env`, dependencias instaladas ou builds gerados.
