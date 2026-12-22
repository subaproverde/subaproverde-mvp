# Estado do projeto

## Buscador de leads do CRM

Piloto administrativo em `/admin/crm/buscador-leads`. Disponível no menu do CRM e na navegação móvel. Apenas consulta, sem gravar leads, enriquecer perfis ou iniciar contatos.

- A rota exige administrador. Configure no servidor `ML_PROSPECTING_SELLER_ID` com o identificador interno usado em `ml_tokens.seller_id` da conta autorizada da Suba. O identificador tem precedência sobre `ML_PROSPECTING_NICKNAME`, que exige correspondência exata sem distinguir maiúsculas e um único seller. Não usar contas de clientes.
- Antes de ativar, verificar a autorização de uso e o acesso a `/sites/MLB/search` e `/users/{id}` para vendedores externos. A integração real permanece pendente de validação.
- Até dez páginas de vinte anúncios, quatro perfis em paralelo. Contagens de consulta por lote, lojas exibidas sem duplicação por ID do Mercado Livre. Falhas de autorização, limite e indisponibilidade total geram erro. Um novo clique pode repetir o lote sem perder as páginas anteriores.
- Testes com respostas simuladas em Node 24 via `node --test lib/crm/prospecting.test.mjs`.
