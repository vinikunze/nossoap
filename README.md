# nosso ap.

Lista do que falta comprar para montar o apartamento do Vini e da Sophia, com
a maquete 3D do apartamento. App privado, só para os dois.

Especificação e decisões: [`ESPEC.md`](ESPEC.md).

Tudo na Cloudflare, plano gratuito, no mesmo desenho do app de finanças
(`assessor-do-casal/app`): um **Worker** serve o site (Svelte) e a API
(`worker/index.ts`), o banco é **D1** e o login é o **Access** na frente de
tudo.

## Pastas

| Pasta | O que tem |
|---|---|
| `shared/` | Lógica pura, usada pela tela e pela API: dinheiro em centavos, resumo (falta/gasto/progresso), busca, sugestões por cômodo e **a planta** (`planta.ts`: paredes, cômodos, lugar de cada móvel) |
| `worker/` | API. Confere o login, valida tudo, grava no D1 |
| `src/` | Telas (Svelte 5). A maquete 3D é `src/lib/planta3d.ts` (Three.js, carregado só quando aparece) |
| `migrations/` | Estrutura do banco |
| `tests/` | Testes da lógica (`npm test`) |
| `scripts/testar-api.mjs` | 128 verificações da API contra o servidor local |
| `ROTEIRO-DE-TESTE.md` | O que só dá para testar no celular, com loja e Finanças de verdade |

## Rodar no computador

```bash
npm install
npm run db:local        # cria o banco de teste em .wrangler/
npm run dev             # http://localhost:5173 — já "logado" como o Vini
node scripts/testar-api.mjs   # com o dev rodando
npm test                # lógica pura
npm run check           # tipos
```

O login é simulado pelo bloco `access.dev` do `wrangler.jsonc`, que só vale
no computador.

**Para testar o lançamento no Nossas Finanças**, rode o `financas-casal`
(`assessor-do-casal/app`) junto, em outra porta (`npx vite --port 5174`).
Os dois servidores locais se acham sozinhos e a porta interna funciona de
verdade. Sem ele, o botão avisa que o Finanças não respondeu e o
`testar-api.mjs` pula essa parte. O roteiro procura a pasta do Finanças em
`../assessor-do-casal/app` (ou `FINANCAS_DIR`).

## Publicar

Banco D1 `nosso-ap` (`1ca5a1b0-485d-4974-88da-6b53d484d5d3`) já criado, com a
migração `0001` aplicada. Endereço previsto:
**https://nossoap.vinihkunze.workers.dev**.

**Pelo painel (é o que está ligado):** Workers Builds no Worker `nossoap`,
branch `claude/stoic-galileo-l3n991`, raiz `/`, build `npm run build`, deploy
`npx wrangler deploy`. Cada push publica. O login é o Access do próprio Worker
(aba **Access**), com os dois e-mails.

**O site vai embutido dentro do Worker** (`scripts/embutir.mjs`, que roda no
fim do `npm run build`). Servido como "arquivos estáticos", a Cloudflare põe um
Worker roteador na frente e ele não repassa o login (`ctx.access`) para a API:
o app ficava em "Sessão expirada". O `embutir.mjs` também aponta o
`wrangler deploy` para `.publicar/wrangler.json`. No computador, `npm run dev`
continua normal.

**De outro lugar:** `node scripts/publicar.mjs` com `CLOUDFLARE_API_TOKEN` e
`CLOUDFLARE_ACCOUNT_ID`.

**Ordem com o Finanças:** o `wrangler.jsonc` liga o Worker `financas-casal`
(entrada `NossoAp`). Publique o Finanças com essa classe **antes**; senão o
botão de lançar responde que o Finanças não respondeu (o resto do app
funciona).

**Mudança no banco** não é aplicada pelo deploy. Crie `migrations/000N_nome.sql`
e aplique no remoto (MCP da Cloudflare ou `npm run db:remote`). Ao aplicar pelo
MCP, registre também em `d1_migrations`.

## Decisões que não são óbvias

- **Dinheiro em centavos inteiros**, sempre. Preço estimado é **por unidade**;
  preço pago é o **total**.
- **`itens.chave`** é gerada no aparelho: se a rede cair e o app reenviar, o
  banco devolve o item já criado em vez de duplicar.
- **Resumo calculado no aparelho**: a lista inteira vem numa chamada só
  (`/api/dados`). Para algumas centenas de itens é instantâneo e não gasta cota.
- **"Falta gastar" não conta item sem preço**; a tela diz quantos estão sem preço.
- **Progresso arredonda para baixo**: 100% só quando tudo foi comprado.
- **Móvel na maquete pelo nome**: vale a palavra que aparece primeiro no nome
  ("Luminária de mesa" é luminária). Coisas de cama, mesa e banho nunca viram
  móvel ("Jogo de cama" não é cama). Ver `shared/planta.ts`.
- **A API confere o e-mail de novo** (`EMAILS_PERMITIDOS`), além do Access.
- **Link da loja só http/https**: `javascript:` num link clicável seria porta
  para código malicioso.
- **Sem service worker**, pelo mesmo motivo do app de finanças: o Access
  redireciona para o login e um cache offline no meio disso dá tela em branco.
- **A maquete não briga com a página.** No celular, deslizar para cima ou para
  baixo em cima dela rola a página (`touch-action: pan-y`); arrastar para os
  lados gira; dois dedos dão zoom. Com zoom, os gestos mudam (ver "Com zoom,
  um dedo anda"). No computador, a rodinha rola a página e o
  zoom é Ctrl + rodinha (ou a pinça do trackpad) ou os botões − e +. O botão ↺
  volta à vista inicial.
- **O canvas do 3D tem `width/height: 100%`.** O desenho é feito em 2× nas
  telas de alta densidade; sem esse CSS a maquete saía com o dobro do tamanho
  e cortada (aconteceu no iPhone e num notebook com zoom de 125%).
- **`vercel.json` desliga a Vercel neste repositório.** O projeto `lua-de-mel`
  da Vercel (o app de viagem antigo, em Next.js) continua ligado a ele e
  falhava em todo push, porque aqui não há mais Next.js. Quem publica este app
  é a Cloudflare (Workers Builds).
- **Login com usuário e senha, além do Access** (06/12/2026). Para outras
  pessoas entrarem, a API aceita também uma sessão aberta pela tela de login
  (`worker/acesso.ts`). A senha nunca fica no código: só o hash PBKDF2-SHA256
  (100 mil iterações, o máximo da Cloudflare) com sal, na tabela `acessos`.
  O cookie é HttpOnly e Secure, e o banco guarda só o SHA-256 do token. Mais
  de 8 senhas erradas do mesmo IP em 15 minutos bloqueiam o login por 15 minutos.
  Criar outro acesso ou trocar a senha:
  `node scripts/criar-acesso.mjs <usuario> <senha>` e rodar o SQL que ele
  imprime no D1 (trocar a senha derruba as sessões abertas).

- **Arrumar a maquete** (07/12/2026). No modo "Arrumar", o toque num móvel é
  pego em captura, antes dos controles da câmera; no vazio, ele passa e o
  arrasto gira a maquete como sempre. Por isso, só nesse modo, a maquete usa
  `touch-action: none` no celular (a página não rola com o dedo em cima dela;
  "Pronto" devolve). A posição vai para a tabela `layout`; móvel sem posição
  gravada fica no lugar desenhado em `shared/planta.ts`.
- **Foto do produto sem fundo, feita no aparelho** (`src/lib/imagem.ts`): a
  mediana da borda é a cor do fundo, e um "balde de tinta" a partir da borda
  apaga o que é parecido. Se a borda não é lisa, não mexe. A foto sai em WebP
  (PNG no Safari antigo), com no máximo 768 px e 900 KB, e fica no D1 em
  base64 (`/api/fotos/:id?v=versão`, guardada no aparelho para sempre porque a
  versão muda a cada troca). Na maquete, vira um sólido: `src/lib/contorno.ts`
  acha o contorno do produto (marching squares numa grade de 72 px, com os
  buracos, como o vão entre pernas) e o Three.js o estende na profundidade do
  item (`ExtrudeGeometry`). A textura das laterais é a foto com a cor da beirada
  "vazada" para o fundo, senão elas pegariam o transparente.
- **Uma conta só para "onde fica cada móvel"** (07/12/2026): `montar()` em
  `shared/planta.ts` decide lugar e tamanho real de cada peça e item no chão;
  a maquete desenha a partir dela e o "não cabe" (`conflitos()`) confere a
  partir dela. Se fossem duas contas, o aviso apontaria para um móvel que
  não está onde aparece. O teste "a planta como foi desenhada não dá aviso"
  pega peça nova desenhada em cima de outra.
- **Ler a página da loja pela API, não pelo aparelho** (`worker/link.ts`): o
  navegador não deixa um site ler outro (CORS), e a foto baixada direto da
  loja "suja" o canvas e impede tirar o fundo. A API só busca http/https
  público (nada de localhost, IP direto ou porta estranha), com 8 s e 3 MB
  de limite (6 MB na foto). No servidor local (`npm run dev`) a busca não
  sai para a internet neste ambiente; o leitor é testado em
  `tests/link.test.ts` com HTML no formato das lojas.
- **Câmera da maquete** (07/12/2026, pedido do Vini): o zoom vai na direção
  do dedo ou do mouse (`zoomToCursor`), não sempre no centro, e dá para
  passear com dois dedos (no mouse, botão direito ou Shift + arrastar), no
  plano do chão. O passeio tem limite para ninguém se perder no vazio;
  "Recentrar" volta ao começo. Com dois dedos na maquete, um `touchmove` não
  passivo impede a página de rolar; um dedo na vertical continua rolando a
  página, como antes.
- **Com zoom, um dedo anda** (08/12/2026, Vini: "depois que eu dou zoom, não
  consigo mexer pros lados, como se ele centralizasse"). O dedo de lado
  girava em volta do centro da câmera, e isso parecia voltar ao meio. Agora,
  mais perto que 80% da distância inicial, `ajustarToque` troca os gestos:
  um dedo anda (`TOUCH.PAN`), dois dedos giram e dão zoom (`DOLLY_ROTATE`), e
  a maquete toma o toque inteiro (`touch-action: none`). Afastando, volta ao
  de antes. A dica embaixo da maquete muda junto.
- **No mouse, o mesmo** (08/12/2026, Vini: "a câmera fica sempre
  centralizada e eu não consigo mudar"): com zoom, `ajustarToque` também
  troca `mouseButtons`: o botão esquerdo anda (`MOUSE.PAN`) e o direito gira.
  De longe, esquerdo gira e direito anda, e a dica diz isso.
- **Armário de quina** (`shared/projeto.ts`, `formarQuina`): o módulo
  guarda `quina: {cx, cz, tx, tz}`, com a pegada sendo a caixa em volta do
  L. Tudo que conta chão (`pegadas`, em `shared/planta.ts`) usa os dois
  braços, não a caixa: o aviso de sobreposição e o encaixe enxergam o vão
  livre no canto de dentro. Na maquete, o grupo da quina **não gira**
  (desenha no eixo da planta, `armarioDeQuina`); o corpo em L ou de cinco
  lados é um `ExtrudeGeometry` deitado. Quina não se arrasta: separa.
- **Encaixar com obstáculos** (`encaixar`, `vaoLivre`): os outros armários
  e os eletros (passados pela maquete, sem o que está dentro da própria
  coluna) viram intervalos na parede; o armário vai para o vão livre mais
  perto, ou encolhe até 20 cm. A conta é 1D, ao longo da parede, porque o
  armário encostado só anda nela.
- **Nada invade nada** (`semInvadir`, `blocosDe`, `assentar`): `blocosDe`
  junta o chão ocupado (pegadas dos armários e peças, menos o rodapé e o
  que tem menos de 5 cm de altura, mais os eletros de `planta.obstaculos`,
  menos o que está dentro da coluna). `semInvadir` resolve: na parede, com
  `vaoLivre` (com `longe`, o quanto pode pular); solto, empurrão mínimo,
  depois anéis de 5 cm, depois ímã de 8 cm no vizinho (`imas: false` em
  andar e largura, para o ímã não desfazer o que pediram). `andar`,
  `editar` (largura/profundidade), `girar`, `duplicar` e `adicionar`
  passam por ele. `encaixarTudo` arruma o cômodo inteiro e forma as
  quinas; os da obra não se mexem. O botão "Encaixar tudo" fica no quadro
  dos avisos (`Planta3D.svelte`), com Desfazer depois.
- **Quina padronizada** (`formarQuina`): folga `PERTO_QUINA` de 6 cm; a
  quina e as sobras pegam `y`, `h`, `tampo` e `rodape` do vizinho parado;
  braço menor que a profundidade do outro não forma L. Folha com menos de
  12 cm vira painel fixo em `armarioDeQuina`.
- **Paredes da frente no Início** (`esconderParedesDaFrente`): cada parede
  guarda `fora` (o lado de fora do apartamento, achado testando 30 cm para
  cada lado nas `AREAS` e na `CIRCULACAO`). Na vista geral, parede de fora
  virada para a câmera desce para 15 cm (`scale.y`), para não tampar a
  metade de baixo dos cômodos de longe.
- **Móveis no Arrumar** (`ajeitarMovel`, em `shared/planta.ts`): ímã de
  25 cm, giro para ficar de costas para a parede (só para quem tem costas)
  e saída de sobreposição: primeiro ao longo da parede das costas, depois
  em anéis de 5 cm até 1,5 m. Durante o arrasto a maquete gira o grupo do
  móvel a partir do giro em que começou (`giro0`), e grava o `rot` novo.
- **Caminho do passeio** (`caminho` em `planta3d.ts`): grade de 10 cm do
  apartamento, A* com diagonais (sem cortar quina de parede) e corte de
  cantos por linha de visão. Os obstáculos vêm de `caixasDe` de cada
  cômodo, os mesmos do "não cabe", guardados por `geracao`. No dev, o
  `elemento.__andar(x, z)` anda pelo caminho, para os testes.
- **Barra por cima da maquete não esconde nada** (`reservarTopo`): nos modos
  Medir, Planejados e Arrumar, a barra de cima cobria o alto dos armários. A
  câmera ganha um `setViewOffset` que desce a imagem metade da altura da
  barra, e `distanciaIdeal` enquadra na faixa de baixo dela. O raio do
  clique usa a mesma projeção, então clicar continua acertando.
- **Limite do passeio é um retângulo** (`prenderCentro`), o do cômodo com
  30 cm de folga (ou o apartamento). Era o círculo dos controles
  (`maxTargetRadius`), que deixava pouco caminho perto da borda depois do
  zoom. Passou da borda: câmera e centro andam juntos só o que passou.
- **No celular, o nome do cômodo não pega o toque** (`pointer-events: none`
  com `pointer: coarse`): um dedo da pinça que caía num nome não chegava na
  maquete, e a pinça virava giro. Tocar no cômodo continua entrando nele,
  pelo chão. No computador o nome segue clicável.
- **Servidor de desenvolvimento**: o estilo do `Planta3D.svelte` chega cru
  (sem o escopo do Svelte) no `npm run dev`, então as regras com `:global`
  dele somem lá. O build está certo. Para testar a maquete no navegador,
  injete o CSS de `dist/client/assets/` (as classes batem). No dev, a
  câmera fica em `elemento.__camera` para os testes; não vai para o build.
- **Ler o link** (`/api/ler-link`, 07/12/2026): página da loja (JSON-LD, og:,
  texto); se o endereço é `/<nome>/p`, também o catálogo público da VTEX
  (ficha técnica com as medidas); se a loja bloqueia, o nome sai do próprio
  link e a resposta traz `aviso`. Até 3 buscas por leitura, dentro das 50 do
  plano gratuito. Tela anti-robô se reconhece pelo endereço final
  (`ehTelaDeBloqueio`), senão o "nome" do produto viraria "Mercado Libre".
- **Preço sem agendamento** (07/12/2026): o plano gratuito dá 5 crons por
  conta, e passar disso derruba a publicação. A abertura do app (`/api/dados`)
  confere 2 links velhos (mais de 20 h) com `ctx.waitUntil`, depois de
  responder. Antes de ler, um `UPDATE ... RETURNING` "reserva" o link: duas
  aberturas ao mesmo tempo não leem o mesmo. O limite de 10 ms de CPU por
  requisição do plano gratuito é o risco aqui (página grande); por isso o
  acompanhamento usa `lerPreco`, que só olha JSON-LD e `meta`, e não o texto
  inteiro como o "Preencher".
- **A ligação com o Nossas Finanças está desligada** (07/12/2026, pedido do
  Vini): o bloco `services` do `wrangler.jsonc` está comentado. O app lê
  `financas` em `/api/eu` e esconde os botões; a API responde 503. Para
  religar, descomente e publique (o `financas-casal` já exporta a porta).
- **Nossas Finanças por porta interna** (*service binding* com
  `WorkerEntrypoint`): chamada direta entre os dois Workers da mesma conta,
  sem URL pública, sem token e sem passar pelo Access de lá. O lado de lá
  (`NossoAp` em `assessor-do-casal/app/worker/index.ts`) reaproveita o
  `criarLancamento` do Finanças, então parcelas e fatura são calculadas por
  ele. Erros dele voltam como texto (`{ ok: false, erro }`): classe de erro
  não atravessa a porta.
- **Medidas reais esticam a planta no lugar** (`aplicarMedidas` em
  `shared/planta.ts`): mexe nos objetos exportados (`AREAS`, `PAREDES`,
  `PORTAS`...) a partir de uma cópia do desenho original, e `LARGURA`/`FUNDO`
  são `let` (o import do ES vê o valor novo). Foi a forma de não reescrever as
  dezenas de usos na maquete. Quem chama é `estado.trocarMedidas`, e a
  maquete é remontada por `{#key estado.versaoPlanta}`. O servidor não
  estica nada; só aceita posição de móvel até 1,5× o desenho original.
- **Planejados que se ajustam** (`planejar` em `shared/planta.ts`,
  08/12/2026): a área com `linha` lista as colunas da parede em ordem, cada
  uma achada por um módulo ou peça (`marca`), para seguir `aplicarMedidas`
  sem número duplicado. As fronteiras entre colunas são o meio do vão entre
  elas; colunas `fixa` (pia) não andam, e em cada trecho entre fixas a
  coluna `flex` (gaveteiro) absorve a diferença até `min`. O resto anda por
  um mapa linear por partes no eixo; eletro só é centralizado na coluna que
  mudou (senão uma geladeira que já cabia andaria 1 cm). A `torre` faz o
  mesmo na altura. Devolve uma cópia da área, nunca mexe em `AREAS`; a
  maquete chama a cada montagem e o formulário chama com o item que está
  sendo digitado. Sem `linha` nem `torre`, devolve a área como está.
- **Planejados editados são uma foto** (`shared/projeto.ts`, migração
  0008, 08/12/2026): a tabela `projeto` tem uma linha por cômodo com os
  módulos e as peças como ficaram depois de `planejar`. `comProjeto` troca a
  área por essa foto e tira `linha`/`torre`, então o ajuste automático aos
  eletros para naquele cômodo. Foi de propósito: misturar o que o casal
  desenhou com um ajuste automático por cima faria armários andarem sozinhos.
  "Voltar ao projeto original" apaga a linha. Quem lê é sempre
  `estado.areaDe(id)`, nunca `area(id)` direto. O servidor valida tudo
  (`validarProjeto`) e grava o projeto inteiro de uma vez (DELETE + INSERT
  num batch). Armários com a mesma pegada (gavetas empilhadas, torre) andam
  juntos: é a `pilha`.
- **Peças fixas no editor, vestidas de armário** (`pecasComoModulos`,
  08/12/2026): cada peça `fixa` vira um `Modulo` com id `peca:<id>` para o
  editor e a maquete (que registra o grupo dela em `gruposModulo`). Assim
  medidas, arrasto, `pilha` (a estrutura da torre tem a mesma pegada dos
  armários dela) e `encaixar` servem sem código novo. O que muda é a
  gravação: `gravarPeca` escreve em `projeto.pecas[id]` (`ret`, `h`, `y`,
  `frente`), e "tirar" é `fora: true`, que `comProjeto` filtra. `levarJunto`
  carrega o que está dentro da coluna (pegada contida, altura dentro da
  coluna com 5 cm de folga em cima) com uma rotação de verdade (`EIXOS`),
  para girar a torre girar o forno.
- **Passeio é um modo do mesmo motor** (`modo: 'passeio'` em
  `src/lib/planta3d.ts`, tela em `Passeio.svelte`, 08/12/2026): em vez de
  uma cena nova, a maquete monta com teto, paredes inteiras, sem
  OrbitControls e com a câmera nos olhos. Assim armários, eletros, móveis,
  medidas reais e planejados editados aparecem iguais nos dois jeitos de
  ver, sem duplicar nada. Colisão só com `PAREDES` (corpo de 22 cm) e com a
  regra de estar dentro de uma `AREA` ou da `CIRCULACAO`; móveis não
  seguram. Os ouvintes de toque e teclado só são ligados no passeio, e os
  da maquete normal saem cedo quando `passeio` é verdadeiro.
- **Presente recebido mora em `reservas`** (migração 0006): `recebido_em`,
  `agradecido_em` e `pelo_link` (0 = anotado pelo casal, com um código de
  desfazer que ninguém tem). Comprar com `presente_de` e desfazer devolvem o
  item com a `reserva` junto, para a tela não precisar recarregar tudo.
- **Link de presentes** (`/api/convite/:código`): fica antes da checagem de
  login, de propósito; o código (18 bytes aleatórios) é a chave, comparado
  sem atalho. A reserva guarda só o hash do código de desfazer. A rota
  pública devolve uma lista fechada de colunas (sem preço, observação ou
  quem cadastrou), e o teste da API confere isso.
