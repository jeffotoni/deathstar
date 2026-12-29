# Stellar Abyss — Mobile Performance Overhaul V6.1.4.18

## Resultado executivo

Esta etapa adiciona uma política centralizada de qualidade gráfica e aplica
otimizações conservadoras de boot/bundle. A simulação permanece inalterada:
inimigos, projéteis, armas, dano, física, colisões, progressão e setores não
foram reduzidos ou alterados.

O desktop continua no perfil `desktop`, com o orçamento visual anterior. Em
dispositivos touch, o perfil padrão é `mobile-balanced`; perfis explícitos
podem ser testados com `?quality=mobile-ultra-light`, `mobile-low`,
`mobile-balanced` ou `mobile-high`.

## Alterações implementadas

- `src/core/GraphicsQuality.ts`: contrato único para perfil, orçamento de
  pixels, GlowLayer, partículas e atmosfera econômica.
- `src/core/Engine.ts`: resolução inicial baseada em orçamento de pixels e
  adaptação com histerese, limites e mudanças espaçadas; `?perf` continua
  congelando a resolução para A/B.
- `src/core/Game.ts`: GlowLayer e cosméticos usam o perfil central; a lógica
  de combate não consulta o perfil.
- `src/world/SpaceEnvironment.ts`: perfis `mobile-low` e
  `mobile-ultra-light` podem usar a variante simples da atmosfera.
- `src/core/AssetManager.ts`: registro GLTF foi movido para import dinâmico,
  somente quando `loadModel()` for chamado; não é carregado pelo boot
  procedural atual.
- `src/main.ts`: `Game` também é carregado por import dinâmico após a criação
  da engine, com marks `gameChunkLoadStart/End`; o shell inicial deixa de
  carregar todo o módulo de gameplay como entry síncrono.
- `src/core/PerformanceDiagnostics.ts`: contadores de frames acima de 33,3,
  50 e 100 ms, maior frame, Long Tasks quando suportado e Build ID derivado de
  `config.ts`.

## Perfis

| Perfil | Orçamento inicial | Glow | Partículas | Atmosfera |
|---|---:|---:|---:|---|
| desktop | sem limite adicional | 0,45 / kernel 32 | 1,0 | completa |
| mobile-ultra-light | 0,35 MP | 0,16 / kernel 8 | 0,45 | simples |
| mobile-low | 0,50 MP | 0,19 / kernel 8 | 0,65 | simples |
| mobile-balanced | 0,60–0,75 MP | 0,22 / kernel 12 | 0,80 | completa |
| mobile-high | 1,00 MP | 0,26 / kernel 16 | 0,90 | completa |

Os valores são limites visuais, não mudanças na resolução do HUD. A qualidade
adaptativa só age no mobile, usa janelas de dois segundos, exige duas janelas
lentas para reduzir e oito janelas rápidas para recuperar; isso evita
oscilações constantes.

## Métricas coletadas

### Bundle

| Métrica | Baseline documentado | Após alteração | Observação |
|---|---:|---:|---|
| Entry decodificado | 6.518.393 B | 4.351 B | shell inicial, build root-base |
| Entry gzip | 1.442.471 B | 1.763 B | shell inicial, build root-base |
| Scripts decodificados no boot | 6.516 MB | 6.289 MB | shell + chunks carregados até diagnóstico |
| Scripts transferidos no boot | 1.442 MB | 1.397 MB | gzip/transferência local |
| Módulos transformados | 2.269 | 2.272 | grafo ainda dominado por Babylon |
| Loader GLTF | no entry reportado | chunk sob demanda de ~289,9 KB | não entra no boot procedural |

O tamanho total de todos os chunks não é uma redução equivalente: o loader
continua disponível para uso futuro, mas foi retirado do caminho inicial. O
chunk `Game` tem ~239 KB decodificados, e o chunk GLTF continua separado; a
divisão melhora o shell/parse inicial, mas não transforma todo o boot em um
download pequeno porque o menu atual ainda precisa construir a cena 3D.

### Browser emulado

Comando efetivo: `PERF_URL=http://127.0.0.1:5176/ node
scripts/browser-perf-diagnostics.mjs`.

Ambiente: Chrome headless em desktop, viewport 390×844, DPR 2, touch
emulado, WebGL2, `?perf&perfScale=.65&perfGlow=off&perfParticles=.35&perfAtmosphere=simple`.

| Métrica | Resultado observado |
|---|---:|
| Menu/constructor concluído | 1.578 s desde o início dos marks |
| Chunk Game | 12,3 ms no run observado |
| Primeiro frame | 1.676 s desde o início dos marks |
| Cena pronta | 2.069 s desde o início dos marks |
| Entry transferido / decodificado | 1.393 MB / 6.275 MB |
| FPS derivado da amostra | 50,7 |
| Frame p50 / p95 / p99 | 16,6 / 17,9 / 244,4 ms |
| Frames >33,3 / >50 / >100 ms | 2 / 1 / 1 |
| Long Tasks | 2, total 1.446 ms |
| Render interno | 382×828, DPR 2 |
| Meshes ativos / totais | 35 / 1.499 |
| Draw calls / triângulos ativos | 35 / 800 |
| Heap JS disponível no Chrome | ~207,6 MB usados |

O baseline histórico do relatório V6.1.4.18 registrou ~1,38 s até o menu,
~1,49 s até o primeiro frame e ~1,87 s de cena pronta nas mesmas dimensões,
mas em uma execução anterior e com estado de cache não controlado. A execução
atual não prova melhora de boot; o ganho comprovado é o bundle menor e o
orçamento de pixels centralizado. A variação de boot exige três amostras frias
e quentes comparáveis.

## O que ainda não foi medido

- Nenhum celular físico foi acessado nesta execução.
- Não há FPS, temperatura, memória GPU ou comportamento térmico de dispositivo
  real.
- O smoke emulado não cobre combate sustentado, troca de setores, troca de
  naves ou sessão de dez minutos.
- WebGPU não foi validado neste run.
- O tempo de parse/compile JS separado não é exposto pela API usada; requer
  trace do navegador.

## Roteiro de playtest físico

1. Gerar o build root-base com `node scripts/perf-bundle-report.mjs`.
2. Servir `dist-local` na porta 5176:
   `npx vite preview --base / --outDir dist-local --host 0.0.0.0 --port 5176 --strictPort`.
3. No mesmo telefone e navegador, abrir
   `http://IP-DO-COMPUTADOR:5176/?renderer=webgl&perf`.
4. Exportar `window.__STELLAR_PERF_DIAGNOSTICS__.download()` após o menu e
   após 60 s de combate. Repetir três vezes: cache frio, cache quente e uma
   nova baseline entre A/B.
5. Repetir separadamente com `&quality=mobile-low`,
   `&perfScale=.65`, `&perfGlow=off`, `&perfParticles=.35` e
   `&perfAtmosphere=simple`. Não combinar opções para atribuir causa.
6. Registrar modelo, sistema, navegador, orientação, backend, condição de
   rede e estado térmico.

## Validação

- Testes direcionados de qualidade/diagnóstico: aprovados.
- `npm test`: 74/74 aprovados.
- `npm run build`: aprovado.
- Browser diagnostic smoke em WebGL2/desktop emulado: aprovado, sem erros.
- `npm test`, smoke completo, WebGPU, portrait/landscape e dispositivo físico:
  pendentes de execução nesta etapa final.
- `git diff --check`: pendente de execução final.

Nenhum commit, push, merge ou deploy foi realizado. O triângulo preto e a
expansão do universo ficaram fora do escopo.
