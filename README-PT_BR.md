# STELLAR ABYSS — Ecos do Exílio

[English](README.md)

![Captura de tela do gameplay de Stellar Abyss](deathstar.jpeg)

Stellar Abyss: Echoes of Exile é um protótipo original de combate espacial feito com Babylon.js, TypeScript e Vite. É uma única aplicação web com um fluxo jogável completo: lançamento, treinamento integrado, ondas de combate, progressão, encontro com a nave capital Obelisco, vitória, derrota, pausa, reinício, controles desktop e touch, quatro naves, um único perfil visual 3D, interface localizada e áudio procedural.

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
| Cometa Arthur | Nave original da missão |
| Raio Gael | Nave original da missão |
| Joy | Exploradora robusta de asas largas com detalhes azuis e âmbar |
| Fran | Nave aerodinâmica alongada com detalhes ciano e verde-azulados |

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
| Botão esquerdo do mouse ou Z (segure) | Pulso laser; disparo contínuo |
| Botão direito do mouse ou X (segure) | Canhão de plasma após desbloqueio; disparo contínuo |
| R | Ruptura de energia após desbloqueio |
| Shift esquerdo | Segurar para boost; regras existentes de recarga |
| Espaço | Esquiva/manobra; cooldown e invulnerabilidade existentes |
| V | Ação existente do escudo |
| F | Selecionar o contato mais alinhado |
| Tab | Alternar contatos e subsistemas da nave capital |
| Esc | Pausar/retomar |
| M | Silenciar/ativar áudio |
| N | Alternar Cometa Arthur / Raio Gael / Joy / Fran durante a missão |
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

Para inspecionar as armas, abra o jogo com `?weaponTest=1` (por exemplo, `http://localhost:5176/?weaponTest=1`). Esse modo opcional libera Canhão de Plasma e Ruptura Energética desde o início da missão e aplica intervalos mínimos de 0,35 s e 1,0 s, respectivamente. Dano, pools de projéteis, efeitos e hardpoints não mudam. O jogo não possui munição finita; sem o parâmetro, valem os desbloqueios e intervalos normais.

## Missão e boss

A missão passa por reconhecimento, interceptação de batedores, patrulhas maiores, caças de assalto e o cerco ao Obelisco. A nave capital expõe torretas, geradores de escudo, motores iônicos e reator. Vitória, derrota, reinício, pausa e relógios permanecem sob controle do loop existente. O Voo de teste avança o tempo em 4× sem mudar movimento, dano, armas ou cooldowns.

## Universo vivo e combate cinematográfico

A V6.0.2 organiza esse espaço em três camadas lógicas: espaço profundo determinístico (estrelas, nebulosas localizadas e luz solar), espaço planetário (Náris, Khoros, Aurelia, Vesta, anéis, atmosferas e luas) e o espaço de combate inalterado. As superfícies usam campos geográficos com seed, atmosferas Fresnel controladas, anéis multicamadas, luas rochosas foscas e recursos ambientais compartilhados. O skydome profundo é contínuo e escuro por padrão, com flags de diagnóstico para isolar as camadas `deep`, `planetary` ou `combat` e alternar atmosferas. Os marcos não são alvos e não alteram colisões ou progressão.

A V6.0.3 está sendo entregue incrementalmente. O Checkpoint A substitui o fundo procedural por um panorama local original em PNG 2:1, carregado uma única vez pelo `BackgroundMaterial` do Babylon, mantendo estrelas em thin instances. O Checkpoint B usa um albedo dedicado para Náris, com oceanos e continentes separados sob a iluminação real da cena. A V6.0.4 adiciona albedos dedicados para Khoros e Vesta, metadados de rotação ultralenta determinística, uma configuração de escudo transparente que não obstrui o fundo e uma camada atmosférica contida que não escurece a superfície planetária. A V6.0.5 remove a emenda do panorama convertendo uma vez o artwork equiretangular local para `EquiRectangularCubeTexture` do Babylon, refina o escudo como uma borda Fresnel ciano de baixa opacidade e aplica deformação determinística aos vértices dos asteroides, com normais recalculadas e sem alterar colisões ou gameplay. Os Checkpoints A, B e C continuam implementados para revisão visual humana; Aurelia, o passe completo da estação e a expansão ambiental mais ampla permanecem pendentes de aprovação. Nenhuma mecânica orbital ou atmosférica foi implementada.

As classes inimigas usam silhuetas low-poly legíveis, cores por classe, motores, cockpits, espinha da classe de assalto e crista da classe elite. Os perfis de encontro da V5.3 continuam centralizados e não foram alterados pelo passe visual. Faíscas, partículas de escudo, flashes de projéteis e shockwaves de destruição em pool fornecem feedback sem mudar dano, cadência, alcance, cooldowns ou desbloqueios.

## Pausa, HELP, personalização e tela cheia

- A pausa congela a simulação em overlay, mantendo a cena 3D e o HUD visíveis.
- O HELP abre sobre a cena congelada; H, Esc e o botão de fechar fecham o painel.
- A pausa mantém Continuar Voo como ação principal, com seletores compactos de nave/estilo, áudio, idioma, tela cheia e o link discreto vermelho Reiniciar Missão.
- O botão circular de personalização do HUD e a pausa selecionam imediatamente qualquer uma das quatro naves; Continuar retoma o mesmo estado.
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
| git diff --check | Detectar erros de whitespace |

O smoke test cobre inicialização do renderer, lançamento, aceleração, boost, combate, pausa/retomada, reinício, seleção das quatro naves, tela cheia e HUD mobile.

Validação da V6.1.4.2: o runner nativo do Node passou nos 41 testes; os builds de produção e relativo para itch.io passaram com o aviso existente de bundle grande do Babylon; os dois scripts de browser foram validados sintaticamente; e `git diff --check` passou. O wrapper `npm test` continua falhando antes dos testes porque `tsx` não consegue criar seu pipe IPC (`listen EPERM`). O smoke Playwright e o voo regional foram tentados, mas o Chrome abortou na inicialização (`SIGABRT`/`EPERM`); portanto não são declarados screenshots, WebGL/WebGPU ou emulação mobile bem-sucedidos. A aprovação visual humana continua pendente.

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

### V6.1.4.10 — Consolidação do núcleo 3D

O jogo ativo utiliza exclusivamente o perfil 3D Original. Arthur Comet, Gael Ray, Joy e Fran permanecem no catálogo compartilhado, com combate, escudo, controles, universo, áudio, tela cheia e localização preservados. O código e os assets legados de Caneta e Papel foram removidos do build ativo e preservados no arquivo local validado `backups/STELLAR-ABYSS-V6.1.4.9-pre-3d-core-consolidation.tar.gz` para um futuro projeto independente. Preferências Paper persistidas antigas são tratadas como 3D ao carregar.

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
- entrada atmosférica e combate planetário; gravidade, terreno, pouso, exploração de superfície e física atmosférica continuam deliberadamente não implementados.

Marcos planejados de Living Space:

- V6.2 — reentrada atmosférica cinematográfica;
- V6.3 — combate atmosférico;
- V6.4 — retorno natural ao espaço ao elevar e acelerar a nave para sair da atmosfera.

Esses marcos futuros continuam no roadmap. A V6.1 fornece telemetria de aproximação de Náris e um limite seguro de proximidade arcade; física orbital, física atmosférica, combate planetário, pouso e exploração de superfície não estão implementados.

A V6.0.5 é o checkpoint visual incremental atual. Os Checkpoints A (fundação de renderização/espaço profundo), B (espaço profundo híbrido e Náris piloto) e C (Khoros/Vesta e rotação celeste lenta) continuam implementados para revisão visual humana. Nesta etapa, o panorama local é convertido uma vez para cubemap para remover a emenda e o escudo usa uma borda Fresnel ciano de baixa opacidade; asteroides recebem deformação determinística sem alterar colisões. O Checkpoint D (Aurelia, luas/anéis/estações completos e consolidação total do ambiente Paper) permanece deliberadamente pendente de aprovação. Não há transições orbitais, física atmosférica, combate planetário, pouso ou exploração de superfície. As naves atuais, áudio procedural, controles touch, armas, treinamento, personalização, pausa/HELP, fallback de tela cheia e os dois perfis visuais continuam compondo o escopo implementado.

A V6.0.6 é uma investigação e refinamento focados em renderização. O asset do panorama não recorta mais filamentos de nebulosa nas margens verticais internas antes da conversão para cubemap; o modo debug identifica build, caminho do panorama, variantes ativas de asteroides e malhas suspeitas por nome/material/categoria. Seis perfis orgânicos determinísticos substituem a antiga silhueta única de baixa resolução, preservando a quantidade de alvos e o modelo de colisão existente. O escudo usa uma borda energética azul-gelo/ciano com centro quase transparente. O triângulo preto não foi reproduzido nas sessões de smoke WebGL2/WebGPU disponíveis; o scanner de debug não encontrou malhas ativas suspeitas. A revisão humana continua necessária em voos prolongados em aparelho real.

A V6.0.7 foi um passe cirúrgico de asteroides e estabilidade de renderização. A V6.0.7.1 estendeu a investigação ao caminho efetivamente enviado à GPU: a auditoria isolada de explosões confirmou que o `pooled fragment` ativo de 60 vértices, um icosaedro flat (`fragment source` em `src/effects/Effects.ts`), era uma mesh válida que o scanner anterior de geometria inválida não conseguia sinalizar, mas podia apresentar uma face triangular escura próxima a uma explosão. O pool agora usa um fragmento suave de duas subdivisões, deformado deterministicamente e com material mineral azul-acinzentado, preservando tamanho do pool, duração e eventos de gameplay. Os asteroides mantêm seis famílias suaves e determinísticas, sem alterar quantidade de alvos, modelo de raio, colisões ou reciclagem. O Render Lab de debug (`?debug`, `window.__STELLAR_ABYSS_RENDER_LAB__`) expõe build, snapshots dos efeitos, isolamento por categoria, seleção/captura de frame e laboratório das seis famílias de asteroides; ele não faz parte da interface normal do jogador. Panorama, planetas, nebulosas, escudo e gameplay permanecem preservados. A aprovação visual humana continua pendente.

A V6.0.8 introduz Náris como planeta piloto monumental. Seu raio visual é centralizado em 1.300 unidades de mundo (antes 1.000), com anéis e atmosfera contida escalados proporcionalmente; colisões de gameplay, física da nave, espaço de combate, demais planetas e velocidade de cruzeiro de 42 m/s permanecem inalterados. O Render Lab exclusivo de debug agora inclui `planetLab('distant'|'intermediate'|'horizon', atmosphere, wireframe)`, controle de distância, rotação manual, isolamento da atmosfera e snapshots com diâmetro aparente, distância da superfície, vértices da geometria e estado dos anéis. O laboratório reposiciona e oculta meshes ambientais somente enquanto está ativo e restaura tudo ao sair. Este é um checkpoint de composição ambiental, não navegação orbital nem entrada atmosférica. A aprovação humana continua necessária antes de aplicar a estratégia aos demais corpos.

A V6.0.8.1 investiga os pontos remanescentes da revisão humana. A build ativa foi confirmada como V6.0.8.1 nas portas 5173, 5174 e no fallback 5176, com diagnóstico WebGL2 e a mesma API do Render Lab. Os snapshots do Render Lab incluem meshes próximas, materiais, categorias, distâncias e exportação JSON para congelar e inspecionar um artefato. Para capturar uma ocorrência real, abra `?debug`, execute `window.__STELLAR_ABYSS_RENDER_LAB__.freeze()`, salve `window.__STELLAR_ABYSS_RENDER_LAB__.capture()` e `window.__STELLAR_ABYSS_RENDER_LAB__.exportJson()`, e então isole `setCategory('fragments'|'asteroids'|'transparent', false)`. A reprodução automatizada atual não exibiu o triângulo preto reportado (`artifacts: []`); o problema permanece aberto para um frame capturado pelo desenvolvedor caso volte a ocorrer. Os corpos lunares cinza (`moon`, `Náris moonlet`, `Aurelia moon`) agora usam texturas minerais determinísticas, materiais Standard foscos, especular zero e emissão contida; posições, escalas, rotações e gameplay permanecem inalterados. A composição de Náris da V6.0.8 foi preservada e sua validação em voo normal permanece separada do Planet Lab de debug.

A V6.0.9 evolui os materiais planetários sem alterar a simulação de voo ou combate. Náris, Khoros e Vesta agora usam campos esféricos determinísticos de múltiplas escalas, gerados uma vez no carregamento, com costas orgânicas, transições minerais e variações foscas em vez dos antigos mapas chapados. Náris também possui uma camada independente de nuvens extremamente lenta; atmosfera e anéis continuam leves e inspecionáveis separadamente. O Planet Lab exclusivo de debug pode selecionar todos os planetas e luas registrados, alternar atmosfera/nuvens/anéis, inspecionar material e vértices e restaurar exatamente o estado do gameplay. A investigação do triângulo preto permanece deliberadamente suspensa; os diagnósticos do Render Lab foram preservados. A aprovação visual humana continua necessária antes da V6.0.10.

A V6.0.10 introduz uma estação de retransmissão monumental compartilhada pelo gameplay, Paper e Station Lab de debug. A antiga silhueta de pequeno satélite foi substituída por uma estrutura modular com hub de comando, espinha industrial, dois anéis habitacionais segmentados, treliças, módulos de manutenção, radiadores, torres de antena, painéis solares divididos e luzes localizadas âmbar/ciano/brancas. Somente os anéis e uma torre selecionada giram lentamente; a raiz da estação permanece estável e nenhuma regra de colisão, alvo, missão ou combate foi alterada. Em `?debug`, `stationLab` expõe controles de distância, rotação, wireframe, animação e snapshot para a mesma estação usada durante o voo. A dívida do triângulo preto permanece deliberadamente fora desta versão. A aprovação visual humana é necessária antes de expandir a arquitetura para outras megaestruturas.

A V6.1 adiciona a primeira camada real de navegação orbital para Náris sem alterar a simulação de combate. Náris continua sendo um corpo 3D persistente na posição de mundo existente; o jogo agora calcula distância até a superfície, altitude e os estados `ESPAÇO PROFUNDO` / `APROXIMAÇÃO PLANETÁRIA` / `REGIÃO ORBITAL` a partir da posição real do jogador. Um limite pequeno de segurança impede atravessar a superfície visual sem alterar velocidade, aceleração, armas, IA ou colisões do restante do jogo. O Orbital Lab exclusivo de debug reutiliza o mesmo mesh de Náris usado no gameplay e expõe distância, isolamento da atmosfera e snapshots compatíveis com JSON. O escudo preserva suas mecânicas e agora usa uma borda Fresnel mais clara, em branco/azul-gelo/azul-elétrico, com centro transparente.

A V6.1.1 está implementada como o primeiro passe de expansão do espaço profundo. A posição real do jogador resolve quatro regiões determinísticas (`Limiar`, `Pilares Cósmicos`, `Forja Estelar`, `Abismo Profundo`), cada uma com seed, paleta, campos de nebulosa, estrelas regionais, mundos, observatórios e um catálogo de cometas, remanescente de supernova, galáxia distante e sistema estelar. Ativação, fade e ordem de visita seguem o deslocamento na cena compartilhada; não há troca de céu baseada em temporizador, segundo canvas ou segunda engine. Em `?debug`, o Render Lab existente expõe `universeLabSnapshot()`, e a rota de evidências registra cada região e seus fenômenos. Streaming de setores maiores, física orbital e transições atmosféricas continuam fora deste passe. A dívida do triângulo preto permanece deliberadamente intocada.

A V6.1.2 torna essa expansão alcançável durante o voo normal. Os centros das regiões agora formam um corredor determinístico de exploração, com intervalos adjacentes de aproximadamente 3,5–4,0 km; assim, o cruzeiro ou a aceleração intencional descobrem uma nova região em uma janela prática de 30–90 segundos, sem teletransporte, temporizadores, mudança de FOV ou reinício. O HUD informa a região atual, a próxima vizinha da rota, distância aproximada e direção relativa, além de anunciar a primeira descoberta. Pilares, Forja e Abismo também possuem marcos estruturais próprios: pilares de poeira, filamentos de gás e um retransmissor abandonado. `scripts/browser-regional-flight.mjs` registra uma rota contínua com teclado por todas as quatro regiões e o retorno a Limiar usando os controles normais. A dívida do triângulo preto permanece deliberadamente intocada.

A V6.1.3 estabelece a fundação escalável do universo e o quad laser. `src/world/universe/` agora contém definições tipadas de regiões, um `RegionGraph` ramificado, descoberta determinística pelo `UniverseManager` e lifecycle de setor com preload, ativo, cooldown e unload. O catálogo passa a oito regiões: Limiar, Pilares Cósmicos, Forja Estelar, Abismo Profundo, Véu de Aurora, Mar de Gelo, Coração Rubro e Fronteira Perdida. Meshes exclusivos regionais são criados sob demanda e descartados após histerese; continua sendo uma única cena Babylon e ainda não é streaming assíncrono de larga escala. O perigo solar agora informa SAFE/WARNING/THERMAL_DAMAGE/CRITICAL pela distância até a superfície da estrela, sem dano na zona de aviso. A dívida do triângulo preto permanece deliberadamente intocada.

A V6.1.4 evolui o universo existente sem apenas acumular objetos decorativos na arena inicial. Arthur e Gael agora expõem dez hardpoints configuráveis, todos disparando no eixo frontal comum desde o início, com 10 de dano por projétil e 100 de dano nominal por salva. O pool laser é reservado em 480 slots (390 são necessários para dez hardpoints na cadência de 0,13 s e vida de 5 s), separado dos pools inimigo e pesado. As recomendações regionais do HUD priorizam vizinhas ainda não descobertas, evitando que Pilares recomende Limiar indefinidamente; o retorno continua possível pelo grafo. Pilares e Forja usam volumes de nuvem translúcidos com densidade texturizada, substituindo elipsoides sólidos e anéis artificiais. A dívida do triângulo preto permanece fora desta versão.

A V6.1.4.1 adiciona quatro hardpoints elevados aos dez aprovados, totalizando quatorze lasers reais em Arthur e Gael, todos no eixo frontal comum. O dano individual permanece 10 e a salva nominal experimental é 140; o pool reservado passa a 640 lasers, 96 inimigos e 32 pesados. O toast de descoberta agora distingue primeira descoberta de reentrada no Limiar. Cometas, Pilares, Véu de Aurora, remanescentes e galáxias distantes receberam camadas de densidade alpha no lugar de alguns cones e torus naturais uniformes. O triângulo preto continua fora do escopo e a aprovação artística depende do playtest real.

A V6.1.4.2 refina o sistema aprovado de quatorze lasers separando mais os quatro hardpoints superiores no espaço 3D e reduzindo somente a seção visual dos lasers para evitar sobreposição de bloom. O escudo agora possui centro mais transparente, borda Fresnel contida e feedback localizado de impacto sem alterar sua mecânica. O novo Sistema de Reparação Estrutural adiciona Células de Reparo (+10), Núcleos de Reparo (+25) e Núcleos de Nanites (+50), liberados por tabelas determinísticas por classe de inimigo, coletados por proximidade swept e limitados a 24 recursos ativos. O triângulo preto permanece fora do escopo.

A V6.1.4.3 centraliza a semântica de voo para teclado, mouse/trackpad e joystick touch. Esquerda/direita agora compartilham a direção visível horizontal, cima/baixo compartilham a direção vertical, e a preferência persistida de inversão Y é aplicada uma única vez a todas as fontes. Os quatro emissores superiores foram elevados e afastados no espaço local real das naves, preservando os dez principais, a direção frontal, o dano e os pools. A leitura do escudo foi reforçada com centro azul-gelo de baixa opacidade e borda Fresnel mais perceptível. Os reparos passam a ser +15/+35/+60, continuam limitados a 24 recursos, duram 120 segundos de gameplay ativo, usam oportunidades de drop mutuamente exclusivas aproximadamente dobradas e exibem um localizador para o recurso válido mais próximo. A dívida do triângulo preto permanece explicitamente fora do escopo; a aprovação visual em navegador/aparelho continua pendente.

A V6.1.4.4 é exclusivamente um passe visual do escudo. A mancha cinza foi atribuída à casca difusa clara combinada com `ALPHA_COMBINE`; o escudo agora usa difuso preto, blending aditivo e Fresnel separado para opacidade/emissão, preservando centro transparente e impactos localizados. Os 14 lasers, controles de voo, preferência invert-Y, sistema de reparação e universo foram congelados e não foram alterados. Os 404 de shaders dinâmicos do Babylon continuam registrados como problema separado do servidor/navegador, não como causa do escudo cinza.

A V6.1.4.5 mantém congelados os sistemas de gameplay aprovados e refina a visibilidade do escudo e a localização. O escudo agora usa alpha global neutro com opacidade/emissão Fresnel independentes, mantendo o centro transparente e uma borda azul-gelo legível sem mancha cinza. Em `?debug`, o Render Lab expõe presets e snapshots do escudo. EN-US/PT-BR compartilham a fonte existente `veu-locale`; os seletores do menu, pausa e HELP durante a partida ficam sincronizados, e teclas hardcoded como `ESPAÇO` passam a ser localizadas. A aprovação visual no navegador continua pendente porque o Chrome encerrou com SIGABRT/EPERM neste ambiente; nenhuma captura é declarada. A dívida do triângulo preto e os 404 conhecidos de shaders Babylon/Vite continuam fora da correção do escudo/localização.

A V6.1.4.6 recupera o pipeline do escudo 3D Original ativando explicitamente o alpha blending Babylon no mesh real, mantendo opacidade/emissão Fresnel independentes e preservando o contorno Paper como apresentação separada. O Render Lab agora oferece um modo de isolamento com material sólido somente em debug. O seletor EN/PT-BR é compacto, horizontal e sem quebra de linha, compartilhado pelo menu, HELP e pausa; os nomes das regiões na navegação passam a ser resolvidos pelos IDs do i18n. Os sistemas aprovados de combate, controles, reparação e universo permanecem congelados. Capturas reais ainda são necessárias para a aprovação visual.

A V6.1.4.7 é um passe local de regressão visual. O controle de idioma agora usa dois botões independentes `EN` / `PT-BR`, com espaçamento explícito, labels sem quebra e cabeçalho responsivo no HELP; o modo Paper usa assets ilustrados transparentes dedicados para as naves e um botão âmbar desenhado à mão para iniciar a missão. O escudo 3D Original recebeu uma concha visível de baixa opacidade junto da borda Fresnel, para que `ESCUDO VISÍVEL` tenha um campo 3D legível sem mudar as mecânicas de proteção. `npm test` (47 testes), build de produção, build relativo `dist-itch-v6147` e `git diff --check` passaram. As capturas reais continuam pendentes: o smoke alcançou a V6.1.4.7, mas falhou nos 404 conhecidos de shaders dinâmicos Babylon/Vite, e uma segunda inicialização do Chrome terminou em SIGABRT/EPERM. Nenhuma aprovação visual é declarada; a dívida do triângulo preto permanece fora do escopo.

A V6.1.4.8 adiciona as naves jogáveis Joy e Fran por meio de um catálogo compartilhado de quatro entradas, com modelos 3D procedurais, quatorze hardpoints específicos e troca preservando estado. A cascata Paper/UI agora reserva uma grade responsiva 2×2 para a frota e um cabeçalho HELP com quatro controles; o escudo Paper exclui a concha auxiliar da conversão para desenho. O Build ID é `V6.1.4.8`. Capturas de browser e validação de thumbnails diretamente dos meshes vivos continuam pendentes quando o Chrome não está disponível; nenhuma aprovação visual é declarada.
