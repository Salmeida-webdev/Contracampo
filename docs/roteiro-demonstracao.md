# Roteiro de demonstração — Contracampo

## Entrar

Acesse o preview privado e escolha um dos quatro perfis na tela inicial. A senha compartilhada para o ambiente fictício é `Segundo@12`.

## 1. Pedido padronizado com aprovação

1. Entre como Paula, colaboradora (`paula@contracampo.demo`).
2. Abra **Catálogo → Acesso e contas**.
3. Solicite perfil **Administrador** para o sistema fictício de conciliação, justifique a necessidade e envie.
4. Veja o estado **Aguardando aprovação** no chamado e confirme que os detalhes informados permanecem no histórico.
5. Saia e entre como Rebeca, gestora (`rebeca@contracampo.demo`).
6. Abra a fila, entre no chamado, revise a justificativa e aprove ou rejeite com uma nota.
7. Volte ao perfil de Paula para consultar a decisão e o histórico.

## 2. Incidente ligado a um ativo e recorrência

1. Entre como Paula.
2. Abra **Incidentes e pedidos → Novo chamado → Manutenção de equipamento**.
3. Selecione **AT-NT-014 · ThinkPad T14 Gen 4**, descreva a falha de VPN e indique impacto alto e urgência alta.
4. Envie. A solicitação deve aparecer como P1, com prazo visível e vínculo ao ativo.
5. Abra o chamado e, pelo cartão **Ativo relacionado**, acesse o cadastro do equipamento.
6. Confira incidentes anteriores e movimentações de AT-NT-014.
7. Entre como Davi, técnico (`davi@contracampo.demo`), atribua o chamado, registre o motivo, inicie o atendimento, faça um comentário, escale se necessário e registre resolução.
8. Retorne a Paula para confirmar a resolução ou reabrir o chamado. A linha do tempo mostra os responsáveis e horários.

## 3. Mudança técnica de alto risco

1. Entre como Davi e abra **Mudanças → Solicitar mudança**.
2. Cadastre uma alteração com justificativa, risco alto, impacto, sistemas, plano de reversão e janela futura.
3. Entre como Rebeca e registre a primeira aprovação justificada.
4. Entre como Luiz, administrador (`luiz@contracampo.demo`), e registre a segunda aprovação independente.
5. Confirme que a mudança deixa **Aguardando aprovação** e passa para **Aprovada e programada** apenas após as duas decisões.
6. Registre execução e resultado; consulte a trilha na aba de auditoria.

## 4. Indicadores e permissões

- Como gestora, abra **Indicadores**, altere datas e setor, e observe totais, SLA, tendência, categorias e ativos recorrentes.
- Como administradora, abra **Administração** para conferir usuários, editar uma regra de SLA e examinar auditoria.
- Como colaboradora, confirme que não aparecem mudanças, indicadores ou administração e que a lista mostra apenas seus chamados e ativos autorizados.
- Como técnico, confirme que a fila e a operação são disponíveis, mas as configurações administrativas e indicadores gerenciais não aparecem.
