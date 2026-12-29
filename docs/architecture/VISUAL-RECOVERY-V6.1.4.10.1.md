# V6.1.4.10.1 — Recuperação da interface 3D

A remoção anterior utilizou um parser manual e uma expressão regular de comentários capaz de atravessar regras CSS. Também descartou seletores 3D com a condição negativa `:not(.draft-visual)`. Isso removeu regras compartilhadas e alterou a cascata do menu, HUD, HELP e pausa.

O CSS foi recuperado do backup V6.1.4.9 e filtrado com PostCSS (já disponível nas dependências de Vite). O script `scripts/recover-3d-css.mjs` registra a operação reproduzível. Foram removidas 391 regras exclusivas dos componentes descontinuados. Seletores negativos históricos permanecem para preservar especificidade; nenhuma classe Paper é ativada, nem renderer, asset ou seletor de estilo foi reintroduzido.

Comparação: `src/main.ts` e `src/style.css` são idênticos aos do backup. As classes DOM retiradas da HUD pertencem somente aos seletores de estilo. A ordem e as declarações das regras 3D são recuperadas do arquivo original, inclusive proporções do logo, cards, alertas e breakpoints. Gameplay, modelos, escudo e planetas não foram alterados nesta recuperação.

Validação: 48 testes passaram pelo runner nativo `node --import tsx --test tests/*.test.ts`. `npm test` apresentou o bloqueio IPC `listen EPERM`. Build de produção passou com o aviso existente de tamanho do bundle. O browser smoke abortou ao iniciar Chrome com SIGABRT/EPERM. Portanto, a recuperação visual integral permanece PENDENTE DE PLAYTEST, sem screenshots novas ou aprovação artística.

Roteiro: executar `npm run dev`, abrir a origem indicada pelo Vite, confirmar V6.1.4.10.1 em `?debug`. Inspecionar menu e quatro cards em 1920×1080, 1440×900, portrait e landscape; abrir HELP em EN/PT-BR, verificar suas duas colunas nos breakpoints correspondentes; iniciar missão e verificar alertas/HUD, pausa e miniaturas. Comparar com capturas aprovadas da V6.1.4.9. Não houve commit, push, merge ou deploy.
