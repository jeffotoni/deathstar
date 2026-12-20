# STELLAR ABYSS — Ecos do Exílio

[English](README.md)

![Captura de tela do gameplay de Stellar Abyss](deathstar.jpeg)

Stellar Abyss: Echoes of Exile é um protótipo original de combate espacial feito com Babylon.js, TypeScript e Vite. É uma única aplicação web com um fluxo jogável completo: lançamento, treinamento integrado, ondas de combate, progressão, encontro com a nave capital Obelisco, vitória, derrota, pausa, reinício, controles desktop e touch, duas naves, dois perfis visuais, interface localizada e áudio procedural.

## História

Mil anos antes dos impérios estelares conhecidos, a Ordem do Limiar apagou suas rotas e desapareceu além do espaço mapeado. Darian, seu último navegador exilado, segue um sinal até o cinturão de Náris, onde uma força militar sem nome guarda a única passagem de volta para casa. O voo de reconhecimento se torna uma batalha contra esquadrões cada vez maiores e contra o Obelisco, uma nave capital que emerge do Abismo Estelar. Darian precisa dominar a nave, desbloquear armas e desmontar o Obelisco subsistema por subsistema.

O universo, as naves, o cenário, a música e o design sonoro são originais e procedurais. Nenhuma nave, personagem, logo, música ou efeito protegido de franquias existentes é utilizado.

## Links e mídia confirmados

- Repositório: [github.com/jeffotoni/deathstar](https://github.com/jeffotoni/deathstar)
- Build publicado: [jeffotoni.github.io/deathstar](https://jeffotoni.github.io/deathstar/)
- Destinos de distribuição identificados para o projeto: [itch.io](https://itch.io/) e [PixelPunk Studio](https://pixelpunk.studio/). Nenhuma página pública específica de Stellar Abyss nesses serviços está confirmada aqui.
- Trailer: nenhum URL público de trailer está confirmado no repositório.
- Screenshot: [deathstar.jpeg](deathstar.jpeg). Capturas temporárias do smoke test ficam fora do repositório e não são screenshots de release.

## Naves e perfis visuais

| Seleção | Descrição |
| --- | --- |
| Cometa Arthur | Exploradora colorida construída em blocos, com as mesmas regras de gameplay do Raio Gael |
| Raio Gael | Nave original da missão |
| 3D Original | Apresentação espacial cinematográfica com modelos, materiais, iluminação e efeitos procedurais |
| Caneta e Papel | Perfil desenhado à mão, com line art, contraste reforçado e legibilidade preservada |

As seleções ficam salvas no navegador. Elas podem ser alteradas durante a missão sem reiniciar e sem restaurar vida, escudo, pontuação, armas, cooldowns, posição, velocidade ou progressão; a troca é visual e reutiliza o estado atual.

## Treinamento integrado

Um drone de treinamento não combativo aparece à frente do jogador na abertura da primeira missão, antes da primeira onda. O relógio e os eventos existentes controlam a janela.

- Desktop: EN “Mouse to steer · Left click to fire”; PT-BR “Mouse para pilotar · Clique esquerdo para atirar”.
- Touch: EN “Joystick to steer · Button to fire”; PT-BR “Joystick para pilotar · Botão para atirar”.
- O primeiro acerto usa projétil, indicador e áudio normais, remove o drone e mostra uma confirmação breve.
- Se for ignorado, sai quando começa a primeira onda.
- Ele não ataca, não causa dano de colisão, não dá pontos, não conta como abate e não dá recompensas.

## Controles

### Desktop

| Entrada | Ação |
| --- | --- |
| Mouse | Pilotar; a distância do centro controla a intensidade da curva |
| Teclas de seta | Virar e inclinar |
| W / S | Aumentar / reduzir a velocidade de cruzeiro |
| A / D | Rolar |
| Q / E | Deslocar lateralmente |
| Botão esquerdo do mouse | Disparo do laser duplo |
| Botão direito do mouse | Canhão de plasma após desbloqueio |
| R | Ruptura de energia após desbloqueio |
| Shift esquerdo | Segurar para boost; regras existentes de recarga |
| Espaço | Esquiva/manobra; cooldown e invulnerabilidade existentes |
| V | Ação existente do escudo |
| F | Selecionar o contato mais alinhado |
| Tab | Alternar contatos e subsistemas da nave capital |
| Esc | Pausar/retomar |
| M | Silenciar/ativar áudio |
| N | Alternar Cometa Arthur / Raio Gael durante a missão |
| T | Alternar 3D Original / Caneta e Papel durante a missão |
| F3 | Exibir/ocultar diagnóstico |

HELP e pausa também mostram os controles. N e T não reiniciam nem pausam a missão.

### Mobile e touch

| Controle | Ação |
| --- | --- |
| Joystick virtual | Pilotar nos eixos horizontal e vertical |
| Botão de disparo | Disparo contínuo enquanto pressionado |
| Botão de escudo | Ação existente do escudo |
| Botão de boost | Boost enquanto pressionado, usando as regras do desktop |
| Botão de esquiva | Mesma ação do Espaço |
| Botões do HUD | Pausa, áudio, HELP, personalização e tela cheia |
| Retrato | Aviso discreto para girar o aparelho durante a missão |
| Paisagem | Orientação preferencial |

O touch usa Pointer Events, pointerId, pointer capture, pointerup, pointercancel e lostpointercapture. Joystick, disparo e os três botões de ação suportam multitouch simultâneo. Os estados são limpos ao pausar, abrir HELP, perder foco, mudar orientação, reiniciar, cancelar ponteiros e sair da missão. A área de combate evita rolagem, seleção e gestos acidentais. Controles touch aparecem em modo touch/mobile apropriado; mouse e teclado permanecem disponíveis em aparelhos híbridos.

## Armas, ações e desbloqueios

| Sistema | Comportamento atual |
| --- | --- |
| Laser duplo | Disparo primário, disponível desde o início |
| Canhão de plasma | Disparo secundário, desbloqueado pela progressão, com dano em área |
| Ruptura de energia | Arma de alto impacto, desbloqueada depois, com cooldown existente |
| Escudo | Absorve dano e regenera após o atraso existente |
| Boost | Shift ou botão touch pressionado; liberação/recarga preservadas |
| Esquiva/manobra | Espaço ou botão touch; duração, invulnerabilidade, cooldown e recursos preservados |
| Integridade | A estrutura não regenera; aplica as regras existentes de dano e colisão |

A progressão desbloqueia armas nos estágios da missão. Asteroides e subsistemas da nave capital usam os sistemas existentes de projéteis e colisão.

## Missão e boss

A missão passa por reconhecimento, interceptação de batedores, patrulhas maiores, caças de assalto e o cerco ao Obelisco. A nave capital expõe torretas, geradores de escudo, motores iônicos e reator. Vitória, derrota, reinício, pausa e relógios permanecem sob controle do loop existente. O Voo de teste avança o tempo em 4× sem mudar movimento, dano, armas ou cooldowns.

## Pausa, HELP, personalização e tela cheia

- A pausa congela a simulação em overlay, mantendo a cena 3D e o HUD visíveis.
- O HELP abre sobre a cena congelada; H, Esc e o botão de fechar fecham o painel.
- A pausa mantém Continuar Voo como ação principal, com seletores compactos de nave/estilo, áudio, idioma, tela cheia e o link discreto vermelho Reiniciar Missão.
- O botão circular de personalização do HUD e a pausa selecionam as duas naves e os dois estilos imediatamente; Continuar retoma o mesmo estado.
- A tela cheia está no HUD e na pausa. Usa a Fullscreen API nativa quando suportada e trata fullscreenchange, fullscreenerror, saídas externas, restrições de iframe e ausência de suporte. O estado de entrada é limpo durante transições.
- O manifest usa display standalone, start_url/scope relativos, favicon existente e orientação paisagem. Não há service worker nem cache offline. No iPhone, o fallback sugere adicionar o jogo à Tela de Início quando a tela cheia real for restrita.

## Áudio e configurações

O áudio é gerado com Web Audio e usa barramentos de master, música e efeitos, além de compressor. A ativação do AudioContext é tentada a partir de gesto explícito; contextos suspended/interrupted são recuperados; mute e volumes persistidos são respeitados; uma escolha de silêncio não é desfeita automaticamente. No iOS/WebKit, o caminho implementado de ativação por sessão de mídia é usado quando disponível.

O ícone corresponde ao mute. A pausa oferece sliders de master, música e efeitos. O query ?debug informa estado do contexto/sessão, mute, níveis, tentativas de ativação e última ativação/erro.

## Idiomas

A interface suporta inglês e português brasileiro. EN / PT-BR está no menu inicial e na pausa, é acessível por toque e fica salvo no navegador. Treinamento, HELP, pausa, HUD, áudio, tela cheia e orientação têm tradução.

## Tecnologia e arquitetura

- Babylon.js 8 para cena, materiais, iluminação, câmera, efeitos e renderização.
- TypeScript com verificação estrita.
- Vite 7 para desenvolvimento e produção.
- WebGPU é tentado primeiro; WebGL2 é o fallback e pode ser forçado com ?renderer=webgl.
- Assets e efeitos procedurais; nenhum modelo 3D externo é necessário.

~~~text
src/
  audio/AudioManager.ts       boss/CapitalShip.ts
  core/                       engine, loop, assets, input
  enemies/                    IA e formações
  effects/                    efeitos de combate e visuais
  localization/               strings EN/PT-BR
  player/                     voo e integridade
  progression/                progressão e desbloqueios
  training/                   drone de treinamento inicial
  ui/                         HUD e gerenciador de tela cheia
  visual/                     perfis Original e Caneta e Papel
  weapons/                    projéteis em pool e colisão
  world/                      ambiente espacial
  config.ts                   constantes de gameplay
  main.ts                     entrada da aplicação
public/                       favicon e manifest web
scripts/                      smoke test e estudo visual opcional
tests/                        testes de combate, touch e treinamento
.github/workflows/            deploy do GitHub Pages
~~~

## Executar localmente e pela rede Wi-Fi

Requisitos: Node.js LTS atual e npm.

~~~sh
git clone https://github.com/jeffotoni/deathstar.git
cd deathstar
npm ci
npm run dev
~~~

Abra http://127.0.0.1:5173. Para um celular na mesma rede Wi-Fi:

~~~sh
npm run dev -- --host 0.0.0.0
~~~

Abra http://<ip-do-computador>:5173 no celular. Libere a porta no firewall e mantenha os aparelhos na mesma rede. Exemplo de debug: http://127.0.0.1:5173/?renderer=webgl&debug.

Prévia de produção:

~~~sh
npm run build
npm run preview
~~~

## Validação e debug

| Comando | Finalidade |
| --- | --- |
| npm test | Executar a suíte Node |
| npm run build | Verificar tipos e gerar o build Vite |
| node scripts/browser-smoke.mjs | Executar o smoke test Playwright |
| node scripts/browser-paper-study.mjs | Estudo visual opcional de Caneta e Papel |
| git diff --check | Detectar erros de whitespace |

O smoke test cobre inicialização do renderer, lançamento, aceleração, boost, combate, pausa/retomada, reinício, personalização, tela cheia e HUD mobile. O estudo de papel é opcional, não um teste de release.

Validação mais recente registrada nesta revisão: npm test passou com 19 testes; npm run build passou com o aviso existente de bundle grande do Babylon; node scripts/browser-smoke.mjs passou no navegador disponível; e git diff --check passou. Cobertura em aparelho real, Safari/Chrome/Firefox no iPhone, WebGPU completo e todos os ramos do boss/progressão não são declarados como completos.

Use ?debug para FPS, diagnóstico de frame/jogo, posição/velocidade, inimigos/projéteis/malhas ativos, tempo da missão e áudio.

## Publicação e contribuição

.github/workflows/deploy.yml executa npm ci, npm run build e o deploy do GitHub Pages em pushes para main. Publica dist/; o build gerado não precisa ser versionado. Os links de itch.io e PixelPunk Studio acima não são páginas confirmadas de lançamento de Stellar Abyss.

Faça um fork, crie uma branch focada, implemente uma mudança voltada ao jogador, rode as verificações e abra um pull request. Use Conventional Commits:

~~~text
feat(game): add capital ship encounter
fix(input): preserve firing while steering
test(combat): cover projectile splash damage
docs(readme): update local testing instructions
~~~

Inclua o resultado para o jogador, sistemas afetados, comandos de validação e screenshots/gravação em mudanças visuais. Não versione segredos, .env, dist/, dados pessoais ou refatorações sem relação. Consulte SECURITY.md para vulnerabilidades privadas.

## Licença e créditos

Este projeto está sob a Licença MIT.

Copyright (c) 2026 Jefferson Otoni Lima.

## Limitações conhecidas e roadmap

Não implementados e, portanto, não são recursos atuais:

- narração ou dublagem;
- destruição planetária;
- Canhão de Singularidade;
- viagem entre universos;
- suporte a gamepad;
- service worker/cache offline;
- tela cheia nativa garantida em todo iframe/wrapper de distribuição;
- assets artísticos finais, LODs, otimização de carregamento e matriz completa de compatibilidade em aparelhos/navegadores reais.

São trabalhos futuros. As naves atuais, áudio procedural, controles touch, armas, treinamento, personalização, pausa/HELP, fallback de tela cheia e os dois perfis visuais compõem o escopo implementado.
