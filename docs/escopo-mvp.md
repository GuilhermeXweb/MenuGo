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

Os itens abaixo nao devem bloquear o fluxo P0. Podem ser avaliados depois que o MVP estiver validado:

- Ordenacao configuravel de categorias e produtos.
- Pausa de recebimento de novos pedidos.
- Comanda por mesa e fechamento manual.
- Estimativa de tempo de preparo e alertas sonoros.
- Exportacao de pedidos em CSV e refinamentos adicionais de acessibilidade.
- Pagamentos/PIX, delivery/retirada, adicionais, combos, estoque, cupons/fidelidade e integracoes.

## Criterios e premissas

- O servidor valida produtos, precos, disponibilidade, mesa e restaurante ao receber um pedido.
- O pedido preserva os nomes e precos registrados no momento da compra.
- Cada operacao protegida verifica o papel do usuario e o restaurante ao qual ele pertence.
- O MVP nao processa pagamentos bancarios; qualquer fechamento manual futuro nao representa comprovacao de pagamento.
- A equipe deve revisar e aprovar este recorte antes de trata-lo como escopo fechado.

## Referencia

Recorte baseado nas tasks T01–T46 do documento `MenuGo_Lista_Completa_de_Tasks_Detalhada.pdf`. As melhorias T47–T54 ficam para depois do MVP, conforme aprovacao da equipe.
