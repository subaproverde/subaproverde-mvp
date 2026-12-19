# Piloto de observação do WhatsApp comercial

## O que foi separado

A rota nova `/api/internal/whatsapp/observer` é para homologação. Ela não mexe
no receptor de notificações antigo, no bridge do CRM, no fluxo de respostas, no
Manychat, em anúncios ou em números comerciais. Com os eventos fictícios da
Meta, ela reconhece candidatos a compromissos com data, promessas de prazo e
pedidos de retorno. Pedido de retorno **não** é prova de lead sem resposta:
isso exigirá observar a próxima mensagem e um prazo acordado.

Por padrão a rota responde 404. Mesmo habilitada, não registra texto, nomes,
telefones ou IDs, não grava em banco e não chama IA ou serviços de envio.
A resposta, autenticada pela assinatura, contém apenas contagem, categoria,
direção e indicação de referência temporal. Os testes não usam dados reais.

## Homologação

1. Rode `node --test scripts/test-whatsapp-observer.mjs` (Node 22.18+).
2. Em ambiente isolado, configure `SPV_WA_OBSERVER_ENABLED=true`,
   `SPV_WA_OBSERVER_APP_SECRET`, `SPV_WA_OBSERVER_VERIFY_TOKEN`,
   `SPV_WA_OBSERVER_WABA_ID`, `SPV_WA_OBSERVER_PHONE_ID` e
   `SPV_WA_OBSERVER_START_UNIX`. Use valores fictícios na homologação;
   guarde segredos reais somente nas configurações privadas do ambiente.
   Nenhum valor tem fallback para os segredos do bridge ou do receptor antigo.
3. Rode o desafio de verificação e envie exemplos assinados, incluindo
   `messages` (entrada) e `smb_message_echoes` (saída pelo app Business).
   Números ou contas não configuradas, históricos, status, anexos e mensagens
   anteriores ao início do piloto são ignorados. Não efetue a inscrição real
   ou compartilhe o histórico para homologar.
4. Antes de ligar em produção, confirme que a Meta permite a segunda inscrição
   na conta atual sem substituir o Manychat. Valide o escopo de coleta, a
   retenção e um canal privado para entregar somente alertas acionáveis.
   A deduplicação atual é só no lote; a futura fila de entrega precisa
   deduplicar também reenvios da Meta. Não considerar alertas no chat ativos
   até testar a entrega de ponta a ponta.
5. Para desligar a captura, desative a flag do receptor e a inscrição apenas
   do app SPV, se criada. Não altere o parceiro que já atende o número.

A prévia interativa do classificador fica em `/preview/whatsapp-observer` em
implantação de prévia ou desenvolvimento. Não aparece na produção da Vercel.
