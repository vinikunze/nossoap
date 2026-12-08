# nosso ap. — lista de compras do apartamento (especificação)

Decidido com o Vini em 08/11/2026. Reconstrução **do zero**: o app de viagem
que existia neste repositório foi apagado (continua no histórico do git).
Este arquivo é a referência; o que não está aqui ainda não foi decidido.

## Em uma frase

Um app só do Vini e da Sophia para listar **o que falta comprar para montar o
apartamento**, organizado por cômodo, com quanto vai custar e quanto já foi.

## Quem usa

- Só os dois. Não é produto, não é para vender.
- Cada um tem o **próprio login**, os dois veem **a mesma lista**.
- Quem cadastrou e quem marcou como comprado ficam gravados no banco, mas não
  aparecem na tela.

## Organização: por cômodo

Cada item mora em **um cômodo**. Cômodos prontos (lista do Vini, 08/11/2026),
editáveis (renomear, criar, reordenar, arquivar):

Cozinha · Lavanderia · Sala de estar · Quarto · Banheiro ·
Quarto de visita / Escritório

Cada cômodo mostra uma **barra de progresso**: itens comprados ÷ itens da lista.

## Item

| Campo | Obrigatório | Observação |
|---|---|---|
| Nome | sim | "Jogo de talheres 24 peças" |
| Cômodo | sim | |
| Quantidade | sim (padrão 1) | |
| Prioridade | sim (padrão "logo") | **Essencial** (antes de mudar) · **Logo** (primeiro mês) · **Um dia** |
| Preço estimado | não | por unidade, em centavos |
| Preço pago | não | total pago, preenchido ao marcar comprado |
| Link da loja | não | um link; abre em nova aba |
| Observação | não | cor, medida, modelo |
| Comprado | sim (padrão não) | com a data em que foi marcado |

## Telas

Barra inferior no celular, barra lateral no computador.

1. **Início**
   - Quanto falta gastar (soma dos estimados dos itens não comprados).
   - Quanto já gastaram (soma dos pagos).
   - Progresso geral e por cômodo.
   - Essenciais que ainda faltam.
2. **Lista**
   - Agrupada por cômodo, com filtro por prioridade e "mostrar comprados".
   - Busca por nome.
   - Marcar comprado com um toque; ao marcar, pergunta o preço pago (pode pular).
3. **Cômodo** (ao tocar num cômodo): só os itens dele, bom para usar dentro
   da loja.
4. **Ajustes**: cômodos, sair.

Um botão **+** sempre visível para cadastrar item em segundos. O detalhe do
item abre numa **gaveta que sobe de baixo** no celular e num painel lateral no
computador, igual ao app de finanças.

## Visual

**Branco, dourado e azul-marinho** (Vini, 08/11/2026). Tema claro único.

- Marinho é a cor de ação (botões, item ativo) e do destaque da tela inicial.
- Dourado é a marca: barras de progresso, ícones dos cômodos, o ponto do logo.
- O dourado claro não tem contraste para texto no branco; texto dourado usa um
  tom mais escuro. Todos os textos passam de 4,5:1.
- Ícone de linha para cada cômodo. Valores sempre com centavos.

## Maquete 3D (pedido do Vini, 08/11/2026)

A planta do apartamento (Apartamento Padrão, 48,29 m², pé-direito 2,80 m) foi
redesenhada em metros em `shared/planta.ts`.

- **Início**: o apartamento inteiro em 3D, cortado a 1,1 m de altura como uma
  planta de arquiteto, com o nome e o % de cada cômodo. Tocar num cômodo entra
  nele. No celular a vista gira 90° para a planta ocupar a tela em pé.
  As paredes de fora que ficam entre a câmera e o apartamento descem para
  15 cm (08/12/2026, Vini: "tá cortando pela metade a planta, parece que tá
  cortado o apartamento"): de longe, a parede de 1,1 m da frente tampava a
  metade de baixo dos cômodos.
- **Cômodo**: só ele, com paredes inteiras; as que ficam na frente da câmera
  ficam transparentes. A câmera escolhe sozinha o ângulo em que o cômodo
  aparece maior. Arrastar gira.
- **Os itens da lista aparecem na maquete**: o nome do item decide o lugar
  ("Geladeira Brastemp" vai para o lugar da geladeira). Comprado = sólido, com
  cor; falta comprar = fantasma azul com contorno dourado. Item que não é móvel
  (talheres, pratos, toalhas) vira um pacotinho no apoio do cômodo (na
  cozinha, sobre a bancada). Tocar num móvel abre o item.
- Pia, vaso, box, tanque e bancadas vêm com o apartamento: aparecem sempre.
- Cada cômodo da lista é ligado a um lugar da planta (Ajustes → editar cômodo
  → "Na planta 3D"). Cômodo criado por vocês pode ficar sem maquete.
- **Correções da planta com o Vini (08/11/2026)**: não existe mureta no alto
  entre a cozinha e a sala nem bancada (ilha) entre as duas; existe a parede
  entre a lavanderia e a sala, ao lado do sofá. A porta de entrada fica no
  alto, ao lado da mesa de jantar. Portas desenhadas abertas, com o arco no
  chão (entrada, banheiro, quarto de casal, quarto de visita); janelas em azul
  na lavanderia, sala, banheiro e nos dois quartos. Tudo em `PORTAS` e
  `JANELAS` em `shared/planta.ts`.
- **Apartamento mobiliado (pedido do Vini, 09/11/2026)**: cozinha planejada
  na parede da esquerda (geladeira, torre com forno e micro-ondas, cooktop com
  armário de panelas, gaveteiro, pia e armários aéreos), guarda-roupa
  planejado no quarto, gabinete no banheiro, armários de produtos e de
  limpeza na lavanderia.
  - **Armários e gavetas abrem com um toque**: a câmera chega perto, a porta
    gira ou a gaveta corre, e as coisas da lista aparecem lá dentro em
    miniatura (pratos empilhados, copos, talheres, panos dobrados…). Embaixo
    da maquete aparece a lista do que vai ali; tocar abre o item.
  - **Onde cada coisa vai** sai do nome: "Talheres" na gaveta de talheres,
    "Pano de prato" na de panos, "Escorredor de louça" ao lado da pia. O que
    não combina com nada vai para o módulo padrão do cômodo (na cozinha, o
    armário de diversos). Regras e testes em `shared/planta.ts`.
  - **Móvel fora da lista** aparece como decoração, em branco de maquete, para
    o apartamento não ficar vazio.
- **Maquete personalizável (pedido do Vini, 07/12/2026)**:
  - **Arrumar**: dentro de um cômodo, o botão "Arrumar" deixa arrastar os
    móveis soltos (sofá, mesa, cama, geladeira…) e girar de 90 em 90 graus.
    O que é planejado, fixo ou preso na parede (armários, pia, TV, quadro)
    não se mexe. O móvel nunca sai do cômodo. A posição fica no banco
    (tabela `layout`), igual para os dois; "Lugar original" volta ao da
    planta. Arrastar o chão continua girando a câmera.
  - **Sair da gaveta**: com um armário ou gaveta aberto, aparece um botão
    "Fechar …" em cima da maquete; tocar no chão ou apertar Esc também
    fecha, e a câmera volta para onde estava antes de abrir.
  - **Foto do produto**: no cadastro do item dá para escolher uma foto. O
    aparelho diminui a foto e tira o fundo liso (foto de loja, fundo branco)
    antes de enviar; foto com fundo de ambiente fica como está, e o app avisa.
    Na maquete, a foto vira um **sólido no tamanho real** (largura, altura e
    profundidade em cm, opcionais): o contorno do produto ganha a
    profundidade dele, como biscoito cortado com forminha. A foto fica na
    frente, as laterais esticam a cor da beirada e as costas têm a cor média
    do produto. Na lista, aparece em miniatura.
  - Primeiro (07/12) era um recorte chapado que girava para a câmera; o Vini
    achou que parecia um print, e virou sólido no mesmo dia.
  - Por que não um modelo 3D completo: as costas e os lados de verdade só
    um serviço de IA pago adivinha. O sólido é grátis e é feito no aparelho.
  - Onde a foto aparece: no lugar da peça (o sofá da foto substitui o
    desenhado), dentro do armário ou gaveta, no apoio do cômodo ou, se o item
    for grande (40 cm de altura ou 60 de largura) e não tiver lugar na
    planta, de pé no chão, e aí também dá para arrastar.
  - Foto fica no D1 (até 1 MB, em base64), sem precisar do R2.
- O Three.js só é baixado quando a maquete aparece (145 KB comprimido); a
  lista sozinha tem 40 KB.

## Provador, "não cabe" e preencher pelo link (pedido do Vini, 07/12/2026)

- **Provador de opções.** No item já salvo, "Opções para comparar" guarda até
  10 candidatos (o sofá A, o B…), cada um com nome, preço, link, medidas,
  observação e foto (tabelas `opcoes` e `fotos_opcoes`). Embaixo da maquete do
  cômodo, a faixa "Provador" mostra "Atual" e cada opção com o preço: tocar
  numa põe ela na maquete, no lugar do item (foto e tamanho dela), para os
  dois (`itens.opcao_ativa`). "É essa" passa o preço, o link, as medidas e a
  foto da opção para o item (o nome do item fica) e tira a opção da lista.
  Apagar a opção que está na maquete devolve o item (ON DELETE SET NULL).
- **"Não cabe".** A maquete confere o que está no chão de cada cômodo: o que
  é maior que o cômodo, o que bate em outro móvel (mais de 1 cm, para as
  medidas arredondadas da planta não darem alarme falso) e o que entra no
  arco de uma porta abrindo. Aparece em vermelho no chão, numa lista embaixo
  da maquete e, no modo Arrumar, na faixa do móvel escolhido, ao vivo
  enquanto arrasta. Ficam de fora: tapete, coisas no alto e pares que se
  encostam de propósito (cadeira e mesa, cama e cabeceira). Com medida, o
  móvel desenhado também passa a ter o tamanho real, com ou sem foto. No
  cadastro, abaixo das medidas, o app mostra o espaço desenhado para aquele
  móvel e avisa quando a medida passa dele.
  - A planta é aproximada (arredondada da imagem do Vini). O aviso é para
    olhar com atenção, não uma garantia: meçam o vão antes de comprar.
  - Ajuste feito: o vaso de planta da sala estava desenhado em cima do rack
    (25 cm). Rack ficou com 1,30 m e a planta foi para o canto.
- **Preencher pelo link.** Ao lado do link da loja (no item e na opção), o
  botão "Preencher" pede à API para ler a página do produto
  (`worker/link.ts`): nome, preço e foto vêm dos dados que as lojas põem para
  o Google (JSON-LD "Product") ou das etiquetas de compartilhamento (og:);
  medidas, do texto ("Largura: 210 cm", "L x A x P: 210 x 88 x 92 cm"). A
  foto passa pela API (`/api/link-imagem`) para o aparelho poder tirar o
  fundo, como numa foto escolhida. Só completa: o nome que vocês deram não é
  trocado, e o app diz o que achou e o que faltou.
  - **Nem toda loja deixa.** Ver "Começar pelo link" abaixo: medido em
    07/12/2026, a maioria das lojas grandes recusa leitura vinda de servidor.

## Começar pelo link (pedido do Vini, 07/12/2026)

> "Quando eu coloco o link do produto, ele não tá puxando valores, dimensão,
> nada. Eu queria que subisse o link e ele já puxasse automaticamente, e já
> colocasse na lista de casamento."

- **Lê sozinho.** Colou (ou digitou) um link novo: meio segundo depois a API
  lê a página, sem botão. O botão vira "Ler de novo". Abrir um item que já
  tinha link **não** relê (só um link diferente).
- **Item novo começa pelo link.** O campo vem no topo do "Novo item", com o
  cursor nele no computador. Lido o link:
  - **nome, preço, foto e medidas** entram (o nome só se estiver vazio);
  - **o cômodo é adivinhado pelo nome** (`areaProvavel` em `shared/planta.ts`:
    o móvel ou armário que combina mais cedo no nome; geladeira → Cozinha,
    sofá → Sala, toalha → Banheiro). Empate entre cômodos ou nada combinou:
    não chuta. Se vocês já tocaram num cômodo, ou abriram o item de dentro
    dele, o link não troca;
  - **entra na lista de presentes** ("Pode ser presente" marcado). Dá para
    desmarcar antes de salvar. Item que já existia não é marcado sozinho.
- **Compartilhar da loja (Android).** O app instalado aparece no
  "Compartilhar" do celular (`share_target` no `manifest.webmanifest`). O
  sistema abre `/?link=…&texto=…`; o app guarda o link (sobrevive ao login),
  limpa o endereço e abre o Novo item já lendo. **No iPhone não existe**: o
  Safari não deixa site instalado receber compartilhamento. Lá é copiar e colar.
- **O que cada loja deixa ler** (testado com as lojas de verdade em
  07/12/2026, pedindo a página do mesmo jeito que o app pede):

  | Loja | Resultado |
  |---|---|
  | Brastemp, Consul, Electrolux (VTEX) | nome, preço, foto e **medidas pela ficha técnica** |
  | Americanas (VTEX) | nome, preço e foto; medidas quando estão no texto |
  | Mercado Livre | manda para "verificação de conta": **só o nome, pelo link** |
  | Magalu, Casas Bahia, Tok&Stok, Mobly, Leroy Merlin | recusam (403): **só o nome, pelo link** |
  | Amazon | recusa (503): **só o nome, pelo link** |
  | Camicado | desafio anti-robô: **só o nome, pelo link** |

  O teste foi feito de dentro do ambiente do Claude, não da Cloudflare: as
  respostas podem mudar um pouco lá (outro endereço de saída). O que vale é
  o que acontecer no app.
- **Não furamos bloqueio.** Fingir ser o robô do WhatsApp ou do Google
  costuma abrir essas páginas, mas é contornar uma proteção da loja; não
  fazemos. O caminho honesto para o Mercado Livre seria a API oficial deles,
  que pede uma conta de desenvolvedor (grátis) com chave: fica para se
  quiserem.
- **Lojas VTEX** (`/nome-do-produto/p`): além da página, a API consulta o
  catálogo público da loja (`/api/catalog_system/pub/products/search/<nome>/p`),
  que traz a ficha técnica. As medidas saem dela (`medidasDaFicha`): vale
  "sem embalagem" e "do produto"; nunca a caixa, o nicho de embutir, o cabo
  nem as faixas de filtro ("55 - 69 cm"). O SKU do link (`?idsku=`) escolhe a
  voltagem certa.
- **Loja que bloqueia** (403/429, tela de verificação, outro domínio no fim
  do redirecionamento): o nome vem do próprio link (`nomeDoEndereco`, sem
  acento, "confiram") e o app diz, em dourado, qual loja não deixa e o que
  preencher à mão. Nada para aproveitar: erro, como antes.

## Preço, orçamento, Nossas Finanças e presentes (pedido do Vini, 07/12/2026)

- **Acompanhar o preço.** Cada item não comprado (e cada opção dele) com link
  tem o preço da loja lido de tempos em tempos. Só se guarda quando muda
  (tabela `precos`). Na lista aparece o selo **"baixou R$ X"** (contra o preço
  anterior), o Início ganha a seção **"Baixou na loja"**, e no item a caixa
  **"Preço na loja"** mostra o último preço, as mudanças, "Conferir agora" e
  "Usar como preço estimado". Trocar o link apaga o histórico (é outro
  produto); "É essa" leva o histórico da opção para o item.
  - **Sem agendamento.** O plano gratuito tem 5 agendamentos (cron) por
    conta, e passar disso faz a publicação falhar. Em vez disso, cada vez
    que o app abre, o servidor confere **2 links** que não são lidos há mais
    de 20 horas, depois de responder (não atrasa a tela). Com o app aberto
    algumas vezes por dia, uma lista de dezenas de links gira em um ou dois
    dias. Cada link é "reservado" antes de ler, para duas aberturas
    simultâneas não lerem o mesmo.
  - Lê só o preço dos dados para o Google (JSON-LD) ou da etiqueta
    `product:price`. **Não** chuta preço solto no texto: "De R$ 3.000 por
    R$ 2.500" daria alarme falso.
  - Loja que bloqueia leitura automática fica com o erro anotado ("Última
    tentativa: …") e o app segue tentando no próximo ciclo.
- **Orçamento por cômodo.** Na tela do cômodo, "Definir orçamento". O
  previsto é o **pago** dos comprados + o **estimado × quantidade** do que
  falta; itens sem preço ficam de fora (e o app diz quantos). Barra verde ou
  vermelha, "Cabe: sobram R$ X" ou "R$ X acima do orçamento". O cartão do
  cômodo no Início diz o mesmo. No provador (maquete e formulário), cada
  opção mostra quanto muda o total do cômodo ("+R$ 1.000,00 no cômodo") e a
  opção provada diz "Escolhendo “Mesa Tora”, Sala fica R$ 400 acima do
  orçamento" (ou quanto ainda sobra).
- **Ligado ao Nossas Finanças** — **desligado desde 07/12/2026**, a pedido do
  Vini ("por enquanto"). O código continua; só a porta (`services` no
  `wrangler.jsonc`) está comentada. Sem ela, `/api/eu` diz `financas: false`
  e o app esconde "Lançar no Nossas Finanças" (na compra e no item). Para
  religar, é descomentar a porta e publicar. Ao marcar comprado, "Lançar também no Nossas
  Finanças": quem pagou (Vinícius ou Sophia), Pix/crédito/débito/dinheiro/
  boleto, cartão e parcelas no crédito, categoria (padrão "Casa") e data. O
  app lembra se vocês costumam lançar. Item já comprado tem o botão no
  formulário. Vai como **saída paga** no Finanças, com as regras dele (no
  crédito, as parcelas caem nas faturas certas: a conta é a do Finanças, não
  copiada aqui).
  - **Como os dois conversam:** uma porta interna da Cloudflare (*service
    binding*), a classe `NossoAp` exportada pelo `financas-casal`. Não tem
    endereço público e não passa pelo login de lá.
  - **Sem lançamento duplo:** a chave do lançamento é `nossoap-item-<id>`, e
    o item guarda o id do lançamento (`itens.financas_id`).
  - **Desfazer a compra não apaga o lançamento.** Dinheiro só se mexe no
    Finanças; o app avisa. Mudar o valor pago depois também não muda lá.
- **Lista de presentes.** No item, "Pode ser presente". Em Ajustes, "Criar
  link da lista de presentes": `/presentes/<código>`. Quem abre vê só os
  itens marcados e ainda não comprados, por cômodo: nome, quantidade, foto e
  link da loja. **Sem preço, sem observação, sem o resto da lista.** Toca em
  "Eu dou esse", põe o nome (e um recado, se quiser) e o item fica separado:
  para os outros aparece "Alguém já vai dar", sem o nome. O código para
  desfazer fica no aparelho de quem reservou. O casal vê quem vai dar o quê
  (selo na lista, no formulário e em Ajustes) e pode tirar uma reserva.
  "Trocar o link" invalida o antigo na hora; "Desligar" fecha a lista.
  - Se o **Access** voltar a ser ligado no Worker, precisa de uma regra de
    exceção (*bypass*) para `/presentes/*` e `/api/convite/*`, senão a
    família cai no login.

## Onde guardar na maquete (pedido do Vini, 07/12/2026)

- **Eletros dentro do armário.** Liquidificador, air fryer, sanduicheira,
  batedeira, cafeteira, chaleira, panela elétrica e afins não ficam mais em
  cima da bancada: vão para o armário de baixo da torre do forno, que passou a
  se chamar **"Armário de eletros e formas"**. Na bancada ficam só coisas de
  ficar à mão (porta-papel, garrafa térmica, coador, fruteira).
- **"Onde guardar na maquete"** no formulário do item: "Automático: <onde o
  nome manda>" ou qualquer armário, gaveta ou bancada do cômodo. A escolha
  vale mais que o nome (até de uma peça: um micro-ondas pode ir para a
  bancada). Guardado em `itens.guardar_em` (migração 0007), pelo id do
  módulo; mudar o item de cômodo volta para o automático.

## Medidas reais, fita métrica e agradecimentos (pedido do Vini, 07/12/2026)

- **Medidas reais da planta.** Em Ajustes, para cada cômodo, a largura (←→)
  e o fundo (↑↓) medidos com a trena, de parede a parede, por dentro. O
  número clarinho no campo é o que a planta desenhada tem. A planta inteira
  estica **por faixas**: a largura da cozinha muda a faixa de x onde estão a
  cozinha e a lavanderia, e tudo nela anda junto (paredes, portas, janelas,
  móveis planejados, a sala é empurrada). Assim as paredes continuam se
  encontrando.
  - Dois cômodos na mesma faixa (cozinha e lavanderia têm a mesma largura na
    planta) ou uma medida que é a soma de outras (o fundo da sala é o da
    cozinha mais o da lavanderia) podem não bater. Vale a que cobre menos
    faixas; a outra fica com aviso vermelho dizendo o que a maquete usou.
  - O "não cabe" passa a comparar com o cômodo **por dentro** (a linha da
    planta passa no meio da parede de 12 cm), também sem medidas.
  - Guardado em `ajustes` (chave `medidas`, JSON). Quem estica é o
    navegador (`aplicarMedidas` em `shared/planta.ts`). Posições de móveis
    arrastados antes das medidas ficam onde estavam, presas no cômodo.
- **Fita métrica.** Botão "Medir" na maquete (geral e cômodo): toca num
  ponto e noutro, e aparece a distância na horizontal. O ponto fica onde o
  dedo bate de verdade: face da parede, tampo do móvel ou chão. Parede da
  frente (quase invisível) e móvel fantasma deixam o dedo passar. Um
  terceiro toque começa outra medida.
- **Presentes recebidos e agradecimentos.** Ao marcar comprado, "Ganhamos de
  presente" (já ligado se alguém reservou pelo link, com o nome) pede quem
  deu, não pede valor e não lança no Finanças. O item sai do link. Em Ajustes,
  **"Presentes recebidos"**: quem deu o quê, quando chegou, o recado, e a
  caixinha "agradeci" (os que faltam vêm primeiro). Presente que não passou
  pelo link também entra (anotado na hora). Desfazer a compra tira da lista
  de recebidos; a reserva feita pelo link volta a ser só reserva, a anotada
  na hora some. Depois de chegar, quem reservou não consegue mais desfazer
  pelo link.

## Planejados que se ajustam aos eletros (pedido do Vini, 08/12/2026)

"Conforme eu for colocando eletrodomésticos, móveis, vá alterando para que as
coisas caibam nos móveis planejados, mas sem ferir o projeto."

- **O que o projeto garante e não muda**: paredes, portas, janelas, a ordem
  dos móveis na parede e o **armário da pia** (o ponto de água e esgoto está
  na obra; mexer nele é mexer em encanamento).
- **O que pode mudar**: a largura dos vãos e armários em volta dos eletros.
  Na cozinha, a linha da parede tem, nesta ordem: vão da geladeira, torre do
  forno, armário do cooktop, **gaveteiro** e armário da pia. Quando um eletro
  com largura anotada não cabe no vão (ou sobra muito), o vão vira a largura
  do eletro **mais a folga de ventilação**, e quem cede ou ganha a diferença é
  o **gaveteiro**, até um mínimo de 30 cm. As portas e o vão do lado de lá da
  pia não andam.
- **Torre do forno, na altura**: com as alturas do forno e do micro-ondas, o
  micro sobe o que for preciso e o armário de cima encolhe, até 20 cm.
- **Quando nem ajustando cabe**, o projeto fica como está e aparece o aviso
  vermelho dizendo quanto falta ("faltam 2 cm"). O app nunca empurra a pia
  nem atravessa parede para fazer caber.
- Onde aparece: na maquete do cômodo, um quadro dourado "Planejados
  ajustados aos eletros de vocês" com cada mudança (de → para, em cm), para
  levar ao marceneiro; e no formulário do item, ao digitar a largura ou a
  altura de um eletro da linha: "Cabe: os planejados se ajustam (vão da
  geladeira 71 → 85 cm, gaveteiro 62 → 48 cm)" ou "Não cabe nos planejados
  nem ajustando: faltam X cm".
- Eletro que vocês arrastaram para outro lugar no "Arrumar" não mexe nos
  planejados.
- **Por enquanto só a cozinha.** Lavanderia (máquina entre o tanque e a
  parede) e guarda-roupa do quarto ainda não se ajustam: continuam com o
  "não cabe" de sempre.
- As folgas (5 cm na geladeira, 5,6 no forno, 10 no cooktop) são estimativas.
  Cada fabricante pede uma no manual de instalação; o marceneiro confere.

## Editar os planejados (pedido do Vini, 08/12/2026)

"Quero mudar a cozinha, os móveis planejados, como se fosse um reviti: mudar
armário, adicionar alguma coisinha, um armário novo, de um jeito simples."

- **Onde**: na maquete de um cômodo, botão **Planejados** na barra. A
  maquete fica em modo de edição e aparece um painel embaixo.
- **Mudar um armário**: tocar nele (fica com contorno dourado). No painel:
  nome; tipo (porta, gaveta ou aberto); largura, profundidade, altura e
  altura do chão até a base, em cm; prateleiras; lado da dobradiça; tampo de
  pedra. Botões: **← 5 cm / 5 cm →** (lados de quem olha o armário de
  frente), **Girar**, **Duplicar** e **Apagar**.
- **Mudar de lugar**: arrastar o armário na maquete. Perto de uma parede
  (35 cm), ele encosta, vira de frente para o cômodo e emenda no vizinho se
  estiver a até 4 cm. Longe de parede, fica solto (vira ilha), sempre dentro
  do cômodo.
- **Armário novo**: com nada selecionado, o painel lista seis modelos:
  armário de baixo, gaveteiro, aéreo, alto (despensa), nicho aberto e
  bancada. Ele nasce no meio do cômodo, para arrastar até a parede certa.
- **Desfazer** (até 30 passos) e **Voltar ao projeto original**, que apaga
  tudo o que foi mudado naquele cômodo.
- **Sobreposição**: quando um armário entra em outro, ou num eletro fixo,
  aparece um aviso vermelho dizendo quais. O app não impede, porque às vezes
  o desenho está no meio do caminho.
- **Fica salvo para os dois** no servidor, por cômodo.
- **Regra importante**: no primeiro toque, o cômodo é "congelado" como está
  na tela, já com os ajustes aos eletros. A partir daí, **o ajuste
  automático aos eletros para naquele cômodo**: quem desenha são vocês. O
  formulário do item passa a conferir se o eletro cabe nos planejados que
  vocês desenharam. "Voltar ao projeto original" liga o ajuste de novo.
- **Peças da obra também** (pedido do Vini em 08/12/2026, com foto:
  "algumas partes eu não consigo mexer nem nada"): o tampo de pedra, a
  estrutura da torre do forno, o rodapé e a cuba (e, nos outros cômodos,
  tanque, vaso, box e pia) se escolhem do mesmo jeito. Têm medidas, ← 5 cm /
  5 cm →, girar e arrastar, mas não tipo, porta nem nome. Em vez de apagar,
  **saem**, e a tela sem nada escolhido lista o que saiu com **Pôr de volta**.
- **O que está dentro vai junto**: arrastar ou girar a torre leva o forno e o
  micro; o tampo leva o cooktop e a cuba. "Dentro" é caber na pegada e na
  altura: o cooktop fica na pedra quando o armário de baixo dele anda.
- **Limite**: armário novo não tem divisões nomeadas como os originais: para
  guardar coisas nele, usem o "Onde guardar" do item.

## Armários, móveis e eletros que se ajeitam sozinhos (pedido do Vini, 08/12/2026)

"Conforme eu for colocando os armários, eu queria que eles se ajustassem
automaticamente. Na quina da cozinha, em vez de um entrar para dentro do
outro, eles se ajustam e formam um armário de quina."

- **Armário não entra em armário**: arrastando nos Planejados, o armário
  que bate em outro na mesma parede (ou num eletro: geladeira, fogão,
  máquina) escorrega para o vão livre mais perto. Se o vão é menor que ele,
  mas tem pelo menos 20 cm, ele encolhe para caber. Sem vão nenhum, fica
  onde foi solto e o aviso vermelho aparece. O que está dentro da coluna
  (forno na torre, cooktop no tampo) não conta como obstáculo: vai junto.
- **Armário de quina**: soltar um armário encostado no da outra parede, na
  quina, junta os dois num **armário de quina**. Vale para os de baixo e
  para os aéreos, quando os dois têm porta ou são abertos (gaveteiro não
  vira quina) e estão na mesma altura.
  - **Embaixo**: corpo em L, tampo de pedra em L e **duas portas**, uma em
    cada braço, presas na ponta de fora e abrindo para o cômodo, com o vão
    no canto (como o armário de quina de verdade).
  - **Em cima (aéreo)**: corpo de cinco lados e **uma porta na diagonal**,
    com prateleira de cinco lados.
  - Cada braço vai até 30 cm além da profundidade do outro armário. O que
    sobra de cada um continua como armário reto ao lado; sobra de menos de
    20 cm entra na quina. Nada cresce além do que os dois já ocupavam.
  - No painel: nome, altura, altura do chão, prateleiras e tampo. Largura,
    profundidade, girar, andar 5 cm e arrastar **não** valem para a quina;
    o botão **Separar a quina** volta a dois armários retos, um em cada
    parede, para mexer neles.
- **Móveis e eletros no Arrumar**: arrastado a menos de 25 cm de uma
  parede, o móvel encosta nela. Sofá, cama, criado, cômoda, rack,
  escrivaninha, geladeira, máquina e os itens com foto que ficam de pé no
  chão também **viram de costas para a parede** sozinhos. Mesa, cadeiras,
  mesa de centro e tapete não procuram parede. Nenhum móvel entra em outro:
  escorrega ao longo da parede até o vão livre mais perto (ou, sem parede,
  para o lugar livre mais perto). Tapete passa por baixo de tudo; cadeiras
  e mesa, cama e criado, cadeira e escrivaninha podem se juntar. O botão
  **Girar** continua para quem quiser outra posição.
- **Limites**: a quina só se forma entre dois armários de uma coluna só
  (sem nada empilhado) e no canto de duas paredes do cômodo; não há quina
  em ilha. O móvel não desvia da porta (só avisa, como antes).

### Nada invade nada, e a quina já sai no tamanho certo (pedido do Vini, 08/12/2026)

"Esse em vermelho, aviso de espaço: eu queria que isso não invadisse, que
fosse encaixando. Se eu colocar um bem terminando a quina e o outro já
entrando na quina, ele tinha que fazer uma quina de móvel, já com o tamanho
certinho, padronizado com o resto da cozinha. Ou de qualquer outro cômodo."

- **Vale para toda mexida**, não só para o arrasto: **andar 5 cm** para
  encostado no vizinho (e avisa quando não dá mais); **mudar a largura** para
  mais do que o vão escorrega até o quanto cresceu e, se nem assim cabe,
  fica com a largura do vão; **girar**, **duplicar** e **criar** um armário
  novo (que nasce no meio do cômodo) saem de cima do que já está lá.
- **Solto (ilha, península)**: sai de cima do outro pelo menor caminho e
  encosta no vizinho a menos de 8 cm, alinhando a ponta com a dele.
- **Quina**: até **6 cm** de folga ainda conta como "na quina" (o do canto
  terminando um pouco antes, o da outra parede um pouco longe da frente
  dele); a quina fecha o vão. Ela sai com a **altura, o chão, o tampo e o
  rodapé de quem já estava lá** (o vizinho parado), e o que sobra de cada
  braço também, para a fileira ficar igual. Armário que cabe inteiro no
  quadrado do canto (mais estreito que a profundidade do outro) não faz L.
  Braço que só cobre a frente do outro (folha de menos de 12 cm) vira um
  painel fixo, sem puxador, como o "canto cego" das cozinhas de verdade.
- **Encaixar tudo**: projeto salvo antes desta regra pode ter armário
  entrando em outro. No quadro vermelho dos avisos de espaço, logo embaixo
  da maquete do cômodo (sem precisar abrir os Planejados), aparece quantos
  e o botão **Encaixar tudo** (no começo ficava só dentro dos Planejados,
  embaixo da lista de avisos, e o Vini não achou): os da obra (e o que vocês mudaram de lugar
  neles) ficam onde estão; dos criados por vocês, primeiro o que está no
  canto, depois os outros, do mais antigo ao mais novo, cada um vai para o
  vão livre ao lado (andando no máximo 30 cm, para não pular para o outro
  lado da torre) ou encolhe para o vão em que está. Depois forma as quinas.
  Depois do toque, o quadro "Armários encaixados" tem o **Desfazer**.
- Na cozinha de vocês (cópia testada em 08/12/2026): os 6 avisos sumiram;
  o "Armário de baixo 3" e o "4" viraram um armário de quina em L que vai
  da parede até a torre (95 cm por 60 cm); os aéreos "2" e "3" viraram um
  aéreo de quina; o "Armário de baixo 2" ficou com 28 cm (não cabia mais
  inteiro entre a quina e o "Armário de baixo"), e o "Armário aéreo 3"
  ficou com 30 cm ao lado da quina de cima.

## Passeio em 1ª pessoa (pedido do Vini, 08/12/2026)

"Um modo de visualização em 1ª pessoa, como o Google Street View, para
andar dentro do ap."

- **Onde**: botão **Passear por dentro**, na maquete geral e na de cada
  cômodo. Abre em tela cheia, com a altura dos olhos a 1,60 m, teto e
  paredes inteiras (2,80 m de pé-direito).
- **Onde começa**: na sala, no banheiro e nos quartos, na porta, olhando
  para dentro. Na cozinha e na lavanderia, 1,5 m na frente da parede dos
  armários, de frente para eles. Na maquete geral, começa na entrada.
- **Andar**: tocar no chão anda até lá, devagar, como no Street View.
  Tocar numa parede anda até perto dela. Ninguém atravessa parede nem
  móvel (armário de baixo, torre, sofá, mesa, cama, eletro, vaso, tanque;
  tapete, aéreo e cortina não barram). Se o caminho reto está fechado, ou o
  lugar tocado fica em outro cômodo, ele **acha o caminho pelas portas e
  contorna os móveis**, virando o rosto para onde anda (grade de 10 cm e
  A*, cortando os cantos). Tocou num lugar ocupado: vai até o ponto livre
  mais perto. No computador, setas ou WASD também andam, deslizando pela
  parede ou pelo móvel quando batem nele.
- **Olhar**: arrastar para os lados e para cima ou para baixo. Dois dedos
  (ou a rodinha) aproximam e afastam.
- **Abrir**: tocar num armário mostra o que vai dentro dele, como na
  maquete. Tocar num móvel abre o item.
- **Pular de cômodo**: a fileira de botões embaixo (Cozinha, Lavanderia,
  Sala...) leva direto para a porta de cada um. Em cima, o nome do cômodo
  onde vocês estão.
- No celular em pé, o ângulo de visão é mais aberto (85° na vertical),
  senão só caberiam dois armários na tela.
- **Limites**: sem portas de verdade: o vão da porta é aberto. Tocar num
  móvel abre o item em vez de andar até ele (para ir até lá, toquem no chão
  do lado).

## Conta e instalação

- Login pelo **Cloudflare Access**, com **código por e-mail** (zero
  configuração; Google exigiria credencial OAuth).
- **Instalável** na tela do celular (ícone, abre sem barra do navegador).
- **Nenhuma notificação.**

## Login para outras pessoas (06/12/2026)

O Vini pediu um login com usuário e senha para outras pessoas acessarem.
Tela própria no visual do app (planta do apartamento desenhada em dourado
sobre o azul-marinho). Acesso criado: usuário `viniesophia` (a senha foi
combinada com o Vini e não fica escrita no repositório).

Para as outras pessoas chegarem até o login, o Cloudflare Access precisa estar
desligado no Worker. Com o Access ligado, quem entra pelo código do e-mail
continua entrando direto, sem ver o login.

## Infraestrutura: tudo na Cloudflare, plano gratuito

Mesmo desenho do `assessor-do-casal/app`.

| Peça | Produto Cloudflare |
|---|---|
| Site e app instalável | Workers (arquivos estáticos) |
| API | Worker (`worker/index.ts`) |
| Banco | D1 (SQLite) |
| Login | Access (Zero Trust Free), só os dois e-mails |
| Backup | D1 Time Travel (qualquer minuto dos últimos 7 dias) |

**Limites do plano gratuito** (os mesmos conferidos para o app de finanças em
05/11/2026): 100 mil requisições/dia no Worker (arquivos estáticos não
contam); D1 com 5 milhões de linhas lidas e 100 mil escritas por dia, 500 MB
por banco. Uma lista de algumas centenas de itens fica milhares de vezes
abaixo. Os limites são **por conta**: o app de finanças e o `crmsmartmold`
dividem a mesma cota, e ainda sobra muito.

**Segunda trava**: a API confere o e-mail de novo (`EMAILS_PERMITIDOS`), além
do Access. Se o Access for mal configurado, a API continua fechada.

**Construção**: Svelte 5 + Vite + `@cloudflare/vite-plugin`, TypeScript,
dinheiro em centavos inteiros, ícones `@lucide/svelte`. Publicação pelo
Workers Builds (push no GitHub publica) ou pelo `scripts/publicar.mjs`, como
no app de finanças.

## Ordem de entrega

1. Feito em 08/11/2026: banco, API, Lista, cadastrar/editar/marcar comprado,
   Início, filtros, busca, sugestões por cômodo, Ajustes de cômodos, ícone
   instalável e maquete 3D.
2. Falta: publicar (passos do Vini no painel da Cloudflare, ver Pendências).

## Fora do escopo (por enquanto)

- Inspirações / itens "em dúvida".
- IA, WhatsApp, notificações.

## Pendências

- **Vini, na Cloudflare** (o banco D1 `nosso-ap` já foi criado e preparado):
  1. Workers & Pages → Create → Import a repository → `vinikunze/nossoap`.
     Build: `npm run build`. Deploy: `npx wrangler deploy`. Raiz: `/`.
     Branch de produção: a que tiver este código.
  2. Zero Trust → Access → Applications → Add → Self-hosted: domínio
     `nossoap.vinihkunze.workers.dev`, política "Allow" com os dois e-mails,
     login por código no e-mail (One-time PIN).
  3. Abrir o endereço no celular e "Adicionar à tela de início".
- Sem o passo 2 o site abre, mas a API recusa tudo (não há login), então
  nenhum dado fica exposto.
