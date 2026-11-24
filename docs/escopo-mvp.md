# Escopo proposto do MVP

**Status:** proposta para revisao e aprovacao de Guilherme Rocha e Gustavo Rocha.

## Objetivo

Permitir que um restaurante cadastre seu catalogo e suas mesas, receba pedidos feitos por clientes a partir de QR Codes e acompanhe o preparo e a entrega.

## Incluido no MVP (P0)

- Cadastro do restaurante e login da equipe.
- Categorias e produtos, com disponibilidade.
- Cadastro de mesas e QR Code vinculado a cada mesa.
- Cardapio publico acessado pelo QR Code.
- Carrinho, envio do pedido e acompanhamento pelo cliente.
- Painel administrativo com indicadores operacionais e historico basico.
- Painel da cozinha com fila e atualizacao de status dos pedidos.
- Autorizacao por funcao e isolamento dos dados entre restaurantes.
- Validacoes, testes do fluxo principal, responsividade e preparacao para publicacao HTTPS.

## Fora do MVP inicial

Os itens abaixo nao devem bloquear o fluxo P0. As primeiras melhorias da Etapa 7 ja foram implementadas:

- Ordenacao configuravel de categorias e produtos.
- Pausa de recebimento de novos pedidos.
- Comanda por mesa e fechamento manual, sem comprovacao de pagamento.
- Estimativa informativa de tempo de preparo e alertas visuais/sonoros opcionais.
- Exportacao de pedidos em CSV com filtros por data e status.
- Ajustes iniciais de foco, rotulos e layout para tablet; a validacao visual manual ainda esta pendente.

## Backlog P2 proposto

Prioridade sugerida para planejamento futuro; nao implementado nesta etapa. Estimativas abaixo sao preliminares, em pessoa-dias, e devem ser revistas apos descoberta tecnica e validacao dos requisitos:

| Prioridade | Recurso | Estimativa inicial | Dependencias/decisoes |
| --- | --- | --- | --- |
| P2.1 | Pagamentos/PIX | 10-20 dias | Escolher provedor; definir conciliacao, reembolsos, webhooks e requisitos financeiros/legais. |
| P2.2 | Delivery e retirada | 8-15 dias | Definir areas/taxas, capacidade, horarios, estados do pedido e integracao de entrega. |
| P2.3 | Estoque | 10-20 dias | Mapear ingredientes/consumo, regras de baixa, ajustes e perdas. |
| P2.4 | Adicionais e combos | 5-10 dias | Definir opcoes obrigatorias/opcionais, limites, precificacao e snapshots nos pedidos. |
| P2.5 | Cupons e fidelidade | 8-15 dias | Definir elegibilidade, limites, acumulacao e prevencao de abuso. |
| P2.6 | Integracoes externas | 5-12 dias por conector | Identificar sistemas prioritarios, contratos de API, dados e responsabilidades de suporte. |

Cada item deve ter criterios de aceite, requisitos de privacidade/seguranca e estimativa de operacao antes de entrar em desenvolvimento.

## Criterios e premissas

- O servidor valida produtos, precos, disponibilidade, mesa e restaurante ao receber um pedido.
- O pedido preserva os nomes e precos registrados no momento da compra.
- Cada operacao protegida verifica o papel do usuario e o restaurante ao qual ele pertence.
- O MenuGo nao processa pagamentos bancarios; o fechamento manual de comanda apenas registra um encerramento operacional e nao representa comprovacao de pagamento.
- A equipe deve revisar e aprovar este recorte antes de trata-lo como escopo fechado.

## Referencia

Recorte baseado nas tasks T01–T54 do documento `MenuGo_Lista_Completa_de_Tasks_Detalhada.pdf`. Os itens P2 acima sao uma proposta de planejamento, nao um compromisso de escopo.
