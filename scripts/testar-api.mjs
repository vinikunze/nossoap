// Roteiro de verificações da API contra o servidor local.
// Uso: com `npm run dev` rodando e o banco local recém-criado:
//   node scripts/testar-api.mjs
// Cria dados de teste no banco LOCAL (.wrangler/). Nunca rode contra o remoto.

import { execFileSync } from 'node:child_process';

const BASE = process.env.BASE ?? 'http://localhost:5173';
let ok = 0, falhou = 0;

async function pedir(metodo, caminho, corpo, cabecalhos = {}) {
  const r = await fetch(`${BASE}/api/${caminho}`, {
    method: metodo,
    headers: { ...(corpo === undefined ? {} : { 'content-type': 'application/json' }), ...cabecalhos },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  return { status: r.status, dados: await r.json().catch(() => null) };
}

function conferir(nome, condicao, detalhe) {
  if (condicao) { ok++; console.log(`  ok  ${nome}`); }
  else { falhou++; console.log(`FALHOU ${nome}`, detalhe ?? ''); }
}

const chave = () => crypto.randomUUID();
const { dados: inicial } = await pedir('GET', 'dados');
const cozinha = inicial.comodos.find((c) => c.nome === 'Cozinha');
conferir('seis cômodos padrão', inicial.comodos.length >= 6, inicial.comodos.length);

// Cadastro
const k = chave();
const novo = await pedir('POST', 'itens', { chave: k, comodo_id: cozinha.id, nome: '  Talheres   24 peças ', quantidade: 2, prioridade: 'essencial', estimado_centavos: 8990, link: 'amazon.com.br/dp/1', obs: 'inox' });
conferir('cria item (201)', novo.status === 201, novo);
conferir('limpa espaços do nome', novo.dados?.nome === 'Talheres 24 peças', novo.dados?.nome);
conferir('completa https no link', novo.dados?.link === 'https://amazon.com.br/dp/1', novo.dados?.link);
const id = novo.dados.id;

const repetido = await pedir('POST', 'itens', { chave: k, comodo_id: cozinha.id, nome: 'Outro nome' });
conferir('mesma chave não duplica', repetido.status === 200 && repetido.dados.id === id, repetido);

const padrao = await pedir('POST', 'itens', { chave: chave(), comodo_id: cozinha.id, nome: 'Pratos' });
conferir('padrões: quantidade 1, prioridade logo, sem preço', padrao.dados?.quantidade === 1 && padrao.dados?.prioridade === 'logo' && padrao.dados?.estimado_centavos === null, padrao.dados);

// Validação
const casos = [
  ['sem nome', { chave: chave(), comodo_id: cozinha.id, nome: '  ' }],
  ['link javascript:', { chave: chave(), comodo_id: cozinha.id, nome: 'x', link: 'javascript:alert(1)' }],
  ['quantidade zero', { chave: chave(), comodo_id: cozinha.id, nome: 'x', quantidade: 0 }],
  ['preço quebrado', { chave: chave(), comodo_id: cozinha.id, nome: 'x', estimado_centavos: 10.5 }],
  ['prioridade inventada', { chave: chave(), comodo_id: cozinha.id, nome: 'x', prioridade: 'urgente' }],
  ['cômodo inexistente', { chave: chave(), comodo_id: 9999, nome: 'x' }],
  ['chave curta', { chave: 'abc', comodo_id: cozinha.id, nome: 'x' }],
];
for (const [nome, corpo] of casos) {
  const r = await pedir('POST', 'itens', corpo);
  conferir(`recusa ${nome} (400)`, r.status === 400 && typeof r.dados?.erro === 'string', r);
}

// Comprar e desfazer
const comp = await pedir('POST', `itens/${id}/comprar`, { pago_centavos: 15000 });
conferir('marca comprado com preço', comp.dados?.comprado === 1 && comp.dados?.pago_centavos === 15000 && !!comp.dados?.comprado_em, comp);
const ed = await pedir('PUT', `itens/${id}`, { ...comp.dados, nome: 'Talheres', pago_centavos: 14000 });
conferir('edita preço pago de item comprado', ed.dados?.pago_centavos === 14000 && ed.dados?.nome === 'Talheres', ed);
const desf = await pedir('POST', `itens/${id}/desfazer`);
conferir('desfazer limpa comprado e preço pago', desf.dados?.comprado === 0 && desf.dados?.pago_centavos === null && desf.dados?.comprado_em === null, desf);
const ed2 = await pedir('PUT', `itens/${id}`, { ...desf.dados, pago_centavos: 999 });
conferir('item não comprado não guarda preço pago', ed2.dados?.pago_centavos === null, ed2);
const semPreco = await pedir('POST', `itens/${padrao.dados.id}/comprar`, { pago_centavos: null });
conferir('comprar sem informar preço', semPreco.dados?.comprado === 1 && semPreco.dados?.pago_centavos === null, semPreco);

// Segurança
const csrf = await pedir('POST', 'itens', { chave: chave(), comodo_id: cozinha.id, nome: 'x' }, { origin: 'https://site-malicioso.com' });
conferir('recusa outra origem (403)', csrf.status === 403, csrf);
const nada = await pedir('GET', 'itens/abc');
conferir('id inválido dá 404', nada.status === 404, nada);
const rota = await pedir('GET', 'nao-existe');
conferir('rota desconhecida dá 404', rota.status === 404, rota);

// Cômodos
const varanda = await pedir('POST', 'comodos', { nome: 'Varanda', icone: 'flor' });
conferir('cria cômodo', varanda.status === 201 && varanda.dados?.nome === 'Varanda', varanda);
const dup = await pedir('POST', 'comodos', { nome: 'Varanda', icone: 'flor' });
conferir('nome de cômodo repetido (409)', dup.status === 409, dup);
const iconeRuim = await pedir('POST', 'comodos', { nome: 'Garagem', icone: '<script>' });
conferir('ícone inválido (400)', iconeRuim.status === 400, iconeRuim);
const apagarCheio = await pedir('DELETE', `comodos/${cozinha.id}`);
conferir('não apaga cômodo com itens (409)', apagarCheio.status === 409, apagarCheio);
const arq = await pedir('PATCH', `comodos/${varanda.dados.id}`, { ativo: 0 });
conferir('arquiva cômodo', arq.dados?.ativo === 0, arq);
const noArquivado = await pedir('POST', 'itens', { chave: chave(), comodo_id: varanda.dados.id, nome: 'Vaso' });
conferir('não cadastra em cômodo arquivado (400)', noArquivado.status === 400, noArquivado);
const ids = [varanda.dados.id, ...inicial.comodos.map((c) => c.id)];
const ord = await pedir('POST', 'comodos/ordem', { ids });
const depois = await pedir('GET', 'dados');
conferir('reordena cômodos', ord.status === 200 && depois.dados.comodos[0].id === varanda.dados.id, depois.dados.comodos.map((c) => c.nome));
await pedir('POST', 'comodos/ordem', { ids: inicial.comodos.map((c) => c.id).concat(varanda.dados.id) });
const areaRepetida = await pedir('PATCH', `comodos/${varanda.dados.id}`, { area: 'cozinha' });
conferir('lugar da planta já usado (409)', areaRepetida.status === 409, areaRepetida);
const areaRuim = await pedir('PATCH', `comodos/${varanda.dados.id}`, { area: 'garagem' });
conferir('lugar da planta inventado (400)', areaRuim.status === 400, areaRuim);
const semArea = await pedir('PATCH', `comodos/${varanda.dados.id}`, { area: null });
conferir('cômodo sem maquete', semArea.status === 200 && semArea.dados.area === null, semArea);
const apagarVazio = await pedir('DELETE', `comodos/${varanda.dados.id}`);
conferir('apaga cômodo vazio', apagarVazio.status === 200, apagarVazio);

// Medidas, foto e posição na maquete
const medido = await pedir('PUT', `itens/${padrao.dados.id}`, { comodo_id: cozinha.id, nome: 'Pratos', quantidade: 1, prioridade: 'logo', estimado_centavos: null, link: null, obs: null, largura_cm: 27, altura_cm: 3, profundidade_cm: 27 });
conferir('grava medidas em cm', medido.dados?.largura_cm === 27 && medido.dados?.altura_cm === 3 && medido.dados?.foto === null, medido.dados);
const medidaRuim = await pedir('PUT', `itens/${padrao.dados.id}`, { comodo_id: cozinha.id, nome: 'Pratos', quantidade: 1, prioridade: 'logo', largura_cm: 0 });
conferir('medida zero (400)', medidaRuim.status === 400, medidaRuim);
// PNG de 1×1 transparente.
const png = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
const subir = (corpo, tipo) => fetch(`${BASE}/api/itens/${padrao.dados.id}/foto`, { method: 'PUT', headers: { 'content-type': tipo }, body: corpo }).then(async (r) => ({ status: r.status, dados: await r.json() }));
const comFoto = await subir(png, 'image/png');
conferir('sobe foto e o item ganha versão', comFoto.status === 200 && typeof comFoto.dados.foto === 'string', comFoto);
const foto = await fetch(`${BASE}/api/fotos/${padrao.dados.id}`);
const bytes = new Uint8Array(await foto.arrayBuffer());
conferir('devolve a mesma foto', foto.headers.get('content-type') === 'image/png' && bytes.length === png.length && bytes.every((b, i) => b === png[i]), foto.status);
conferir('foto pode ficar guardada no aparelho', /immutable/.test(foto.headers.get('cache-control') ?? ''), foto.headers.get('cache-control'));
const tipoRuim = await subir(png, 'image/gif');
conferir('recusa GIF (400)', tipoRuim.status === 400, tipoRuim);
const grande = await subir(new Uint8Array(1_100_000), 'image/png');
conferir('recusa foto acima de 1 MB (413)', grande.status === 413, grande.status);
const editadoComFoto = await pedir('POST', `itens/${padrao.dados.id}/comprar`, { pago_centavos: 100 });
conferir('comprar mantém a foto', typeof editadoComFoto.dados?.foto === 'string', editadoComFoto.dados);
const semFoto = await pedir('DELETE', `itens/${padrao.dados.id}/foto`);
conferir('tira a foto', semFoto.dados?.foto === null, semFoto);
conferir('foto tirada some (404)', (await fetch(`${BASE}/api/fotos/${padrao.dados.id}`)).status === 404);

const lugar = await pedir('PUT', 'layout', { chave: 'peca:sala:sofa', area: 'sala', x: 6.123456, z: 3.2, rot: 1 });
conferir('grava posição de móvel', lugar.status === 200 && lugar.dados.x === 6.123 && lugar.dados.rot === 1, lugar);
const deItem = await pedir('PUT', 'layout', { chave: `item:${padrao.dados.id}`, area: 'cozinha', x: 1, z: 1, rot: 0 });
conferir('grava posição de item solto', deItem.status === 200, deItem);
const comLayout = await pedir('GET', 'dados');
conferir('posições vêm junto com a lista', comLayout.dados.layout?.some((l) => l.chave === 'peca:sala:sofa' && l.rot === 1), comLayout.dados.layout);
const forma = await pedir('PUT', 'layout', { chave: 'qualquer coisa', area: 'sala', x: 1, z: 1, rot: 0 });
conferir('chave de móvel inválida (400)', forma.status === 400, forma);
const fora = await pedir('PUT', 'layout', { chave: 'peca:sala:sofa', area: 'sala', x: 99, z: 1, rot: 0 });
conferir('posição fora do apartamento (400)', fora.status === 400, fora);
const giro = await pedir('PUT', 'layout', { chave: 'peca:sala:sofa', area: 'sala', x: 6, z: 3, rot: 4 });
conferir('rotação inválida (400)', giro.status === 400, giro);
const volta = await pedir('DELETE', `layout/${encodeURIComponent('peca:sala:sofa')}`);
conferir('volta o móvel para o lugar da planta', volta.status === 200, volta);

// Provador de opções
const sofa = await pedir('POST', 'itens', { chave: chave(), comodo_id: cozinha.id, nome: 'Sofá teste', estimado_centavos: 200000 });
const op1 = await pedir('POST', `itens/${sofa.dados.id}/opcoes`, { nome: 'Sofá Lara', preco_centavos: 239990, link: 'loja.com/lara', largura_cm: 210, altura_cm: 88, profundidade_cm: 92, obs: null });
conferir('cria opção (201)', op1.status === 201 && op1.dados?.nome === 'Sofá Lara' && op1.dados?.link === 'https://loja.com/lara' && op1.dados?.foto === null, op1);
const op2 = await pedir('POST', `itens/${sofa.dados.id}/opcoes`, { nome: 'Sofá Bia', preco_centavos: null, link: null, largura_cm: null, altura_cm: null, profundidade_cm: null, obs: null });
conferir('opção só com nome', op2.status === 201, op2);
const opRuim = await pedir('POST', `itens/${sofa.dados.id}/opcoes`, { nome: 'x', largura_cm: 900 });
conferir('recusa medida absurda na opção (400)', opRuim.status === 400, opRuim);
const subirOp = await fetch(`${BASE}/api/opcoes/${op1.dados.id}/foto`, { method: 'PUT', headers: { 'content-type': 'image/png' }, body: png });
const opFoto = await subirOp.json();
conferir('foto da opção', subirOp.status === 200 && typeof opFoto.foto === 'string', opFoto);
conferir('devolve a foto da opção', (await fetch(`${BASE}/api/opcoes/${op1.dados.id}/foto`)).status === 200);
const opEd = await pedir('PUT', `opcoes/${op2.dados.id}`, { nome: 'Sofá Bia 3 lugares', preco_centavos: 189900 });
conferir('edita opção', opEd.dados?.nome === 'Sofá Bia 3 lugares' && opEd.dados?.preco_centavos === 189900, opEd);
const provou = await pedir('POST', `itens/${sofa.dados.id}/provar`, { opcao_id: op1.dados.id });
conferir('prova opção na maquete', provou.dados?.opcao_ativa === op1.dados.id, provou);
const alheia = await pedir('POST', `itens/${padrao.dados.id}/provar`, { opcao_id: op1.dados.id });
conferir('não prova opção de outro item (400)', alheia.status === 400, alheia);
const comOpcoes = await pedir('GET', 'dados');
conferir('opções vêm junto com a lista', comOpcoes.dados.opcoes?.filter((o) => o.item_id === sofa.dados.id).length === 2, comOpcoes.dados.opcoes);
const escolheu = await pedir('POST', `opcoes/${op1.dados.id}/escolher`);
conferir('“é essa” passa preço, link e medidas para o item', escolheu.dados?.estimado_centavos === 239990 && escolheu.dados?.link === 'https://loja.com/lara' && escolheu.dados?.largura_cm === 210 && escolheu.dados?.opcao_ativa === null, escolheu);
conferir('“é essa” passa a foto', typeof escolheu.dados?.foto === 'string', escolheu.dados);
conferir('“é essa” mantém o nome do item', escolheu.dados?.nome === 'Sofá teste', escolheu.dados?.nome);
const aposEscolher = await pedir('GET', 'dados');
conferir('a escolhida sai das opções', !aposEscolher.dados.opcoes.some((o) => o.id === op1.dados.id) && aposEscolher.dados.opcoes.some((o) => o.id === op2.dados.id), aposEscolher.dados.opcoes);
await pedir('POST', `itens/${sofa.dados.id}/provar`, { opcao_id: op2.dados.id });
await pedir('DELETE', `opcoes/${op2.dados.id}`);
const semAtiva = await pedir('GET', `itens/${sofa.dados.id}`);
conferir('apagar a opção provada devolve o item à maquete', semAtiva.dados?.opcao_ativa === null, semAtiva.dados);
const op3 = await pedir('POST', `itens/${sofa.dados.id}/opcoes`, { nome: 'Some junto' });
await pedir('DELETE', `itens/${sofa.dados.id}`);
conferir('apagar o item apaga as opções', (await pedir('PUT', `opcoes/${op3.dados.id}`, { nome: 'x' })).status === 404);

// Ler a página do produto (só as recusas: buscar loja de verdade depende da internet)
const semUrl = await pedir('POST', 'ler-link', { url: 'não é link' });
conferir('ler-link recusa texto (400)', semUrl.status === 400 && semUrl.dados?.codigo === 'link', semUrl);
const interno = await pedir('POST', 'ler-link', { url: 'http://localhost:8787/admin' });
conferir('ler-link recusa endereço interno (400)', interno.status === 400, interno);
// Loja que não responde (aqui, sem internet; lá, as que bloqueiam): o nome vem do link, com aviso.
const ml = await pedir('POST', 'ler-link', { url: 'https://www.mercadolivre.com.br/cooktop-de-inducao-4-bocas-dako-supreme/p/MLB19481428' });
conferir('ler-link: loja fechada devolve o nome do link (200)', ml.status === 200 && ml.dados?.nome === 'Cooktop de inducao 4 bocas dako supreme' && ml.dados?.nome_do_link === true, ml);
conferir('ler-link: e avisa que é para preencher o resto à mão', typeof ml.dados?.aviso === 'string' && /Mercado Livre/.test(ml.dados.aviso) && ml.dados.preco_centavos === null, ml);
const lojaVazia = await pedir('POST', 'ler-link', { url: 'https://www.lojinha-que-nao-existe.com.br/p/12345678' });
conferir('ler-link: sem nada para aproveitar, erro com motivo', lojaVazia.status >= 400 && lojaVazia.dados?.codigo === 'link', lojaVazia);
const imgInterna = await fetch(`${BASE}/api/link-imagem?url=${encodeURIComponent('http://127.0.0.1/a.png')}`);
conferir('link-imagem recusa endereço interno (400)', imgInterna.status === 400, imgInterna.status);

// ---------- preço na loja ----------
const sql = (q) => execFileSync('npx', ['wrangler', 'd1', 'execute', 'nosso-ap', '--local', '--command', q], { stdio: 'pipe' });
const vigiado = await pedir('POST', 'itens', { chave: chave(), comodo_id: cozinha.id, nome: 'Air fryer teste', estimado_centavos: 50000, link: 'https://loja-que-nao-existe.invalid/air' });
const conf = await pedir('POST', `itens/${vigiado.dados.id}/conferir-preco`);
// Sem internet aqui: a leitura falha, mas fica registrada (e não derruba nada).
conferir('conferir preço responde com o item', conf.status === 200 && conf.dados?.item?.id === vigiado.dados.id, conf);
conferir('falha de leitura fica anotada no item', typeof conf.dados?.item?.conferido_erro === 'string' && !!conf.dados?.item?.conferido_em, conf.dados?.item);
const semLinkP = await pedir('POST', `itens/${padrao.dados.id}/conferir-preco`);
conferir('conferir sem link (400)', semLinkP.status === 400, semLinkP);
sql(`INSERT INTO precos (item_id, preco_centavos, lido_em) VALUES (${vigiado.dados.id}, 52000, '2026-12-01T10:00:00Z'), (${vigiado.dados.id}, 45900, '2026-12-05T10:00:00Z')`);
const comPrecos = await pedir('GET', 'dados');
conferir('histórico de preço vem na lista', comPrecos.dados.precos?.filter((p) => p.item_id === vigiado.dados.id).length === 2, comPrecos.dados.precos);
await pedir('PUT', `itens/${vigiado.dados.id}`, { ...vigiado.dados, nome: 'Air fryer teste (renomeada)' });
conferir('editar sem trocar o link mantém o histórico', (await pedir('GET', 'dados')).dados.precos.filter((p) => p.item_id === vigiado.dados.id).length === 2);
const opP = await pedir('POST', `itens/${vigiado.dados.id}/opcoes`, { nome: 'Outra air fryer', link: 'https://outra.invalid/b', preco_centavos: 39900 });
sql(`INSERT INTO precos (opcao_id, preco_centavos, lido_em) VALUES (${opP.dados.id}, 41000, '2026-12-02T10:00:00Z'), (${opP.dados.id}, 39900, '2026-12-06T10:00:00Z')`);
await pedir('POST', `opcoes/${opP.dados.id}/escolher`);
const aposP = (await pedir('GET', 'dados')).dados.precos;
conferir('“é essa” leva o histórico da opção para o item', aposP.filter((p) => p.item_id === vigiado.dados.id).map((p) => p.preco_centavos).join() === '41000,39900' && !aposP.some((p) => p.opcao_id === opP.dados.id), aposP);
await pedir('PUT', `itens/${vigiado.dados.id}`, { ...vigiado.dados, link: 'https://terceira.invalid/c' });
const trocou = await pedir('GET', 'dados');
conferir('trocar o link apaga o histórico do produto antigo', !trocou.dados.precos.some((p) => p.item_id === vigiado.dados.id), trocou.dados.precos);
conferir('e zera o "conferido"', trocou.dados.itens.find((i) => i.id === vigiado.dados.id)?.conferido_em === null);

// ---------- orçamento por cômodo ----------
const orc = await pedir('PATCH', `comodos/${cozinha.id}`, { orcamento_centavos: 500000 });
conferir('define orçamento do cômodo', orc.dados?.orcamento_centavos === 500000, orc);
const mesmoNome = await pedir('PATCH', `comodos/${cozinha.id}`, { nome: cozinha.nome });
conferir('editar outra coisa não apaga o orçamento', mesmoNome.dados?.orcamento_centavos === 500000, mesmoNome);
const orcRuim = await pedir('PATCH', `comodos/${cozinha.id}`, { orcamento_centavos: -5 });
conferir('orçamento negativo (400)', orcRuim.status === 400, orcRuim);
const semOrc = await pedir('PATCH', `comodos/${cozinha.id}`, { orcamento_centavos: null });
conferir('tira o orçamento', semOrc.dados?.orcamento_centavos === null, semOrc);

// ---------- Nossas Finanças (precisa do financas-casal rodando local, ex.: porta 5174) ----------
const opcoesFin = await pedir('GET', 'financas');
if (opcoesFin.status === 200) {
  conferir('busca categorias e cartões do Finanças', Array.isArray(opcoesFin.dados.categorias) && Array.isArray(opcoesFin.dados.cartoes) && /^\d{4}-\d\d-\d\d$/.test(opcoesFin.dados.hoje), opcoesFin.dados);
  const casa = opcoesFin.dados.categorias.find((c) => c.nome === 'Casa');
  const naoComprado = await pedir('POST', `itens/${vigiado.dados.id}/financas`, { quem: 'vinicius', forma: 'pix', valor_centavos: 100, data: opcoesFin.dados.hoje });
  conferir('não lança item não comprado (400)', naoComprado.status === 400, naoComprado);
  await pedir('POST', `itens/${vigiado.dados.id}/comprar`, { pago_centavos: 45900 });
  const semCategoria = await pedir('POST', `itens/${vigiado.dados.id}/financas`, { quem: 'vinicius', forma: 'pix', valor_centavos: 45900, data: opcoesFin.dados.hoje });
  conferir('o Finanças exige categoria e a recusa chega aqui (400)', semCategoria.status === 400 && /categoria/i.test(semCategoria.dados?.erro ?? ''), semCategoria);
  const semQuem = await pedir('POST', `itens/${vigiado.dados.id}/financas`, { forma: 'pix', valor_centavos: 45900, data: opcoesFin.dados.hoje });
  conferir('exige quem pagou (400)', semQuem.status === 400, semQuem);
  const credSemCartao = await pedir('POST', `itens/${vigiado.dados.id}/financas`, { quem: 'sofia', forma: 'credito', cartao_id: 999999, valor_centavos: 45900, data: opcoesFin.dados.hoje, categoria_id: casa?.id });
  conferir('erro do Finanças chega com a mensagem dele (400)', credSemCartao.status === 400 && /cart/i.test(credSemCartao.dados?.erro ?? ''), credSemCartao);
  const lancou = await pedir('POST', `itens/${vigiado.dados.id}/financas`, { quem: 'vinicius', forma: 'pix', valor_centavos: 45900, data: opcoesFin.dados.hoje, categoria_id: casa?.id ?? null });
  conferir('lança no Finanças e guarda o id', lancou.status === 200 && Number.isInteger(lancou.dados?.financas_id), lancou);
  const deNovo = await pedir('POST', `itens/${vigiado.dados.id}/financas`, { quem: 'vinicius', forma: 'pix', valor_centavos: 45900, data: opcoesFin.dados.hoje });
  conferir('não lança duas vezes (409)', deNovo.status === 409, deNovo);
  await pedir('POST', `itens/${vigiado.dados.id}/desfazer`);
  const desfeito = await pedir('GET', `itens/${vigiado.dados.id}`);
  conferir('desfazer a compra mantém o vínculo com o lançamento', desfeito.dados?.financas_id === lancou.dados?.financas_id, desfeito.dados);
  // Do lado de lá: o lançamento existe, com quem pagou e a chave do item.
  const la = execFileSync('npx', ['wrangler', 'd1', 'execute', 'financas-casal', '--local', '--json', '--command',
    `SELECT valor_centavos, descricao, forma, categoria_id, chave FROM lancamentos WHERE id = ${lancou.dados.financas_id}`],
    { cwd: process.env.FINANCAS_DIR ?? '../assessor-do-casal/app', stdio: 'pipe' }).toString();
  const linha = JSON.parse(la)[0].results[0];
  conferir('no Finanças: valor, descrição, forma, categoria e chave certos', linha?.valor_centavos === 45900 && linha?.descricao === 'Air fryer teste'
    && linha?.forma === 'pix' && linha?.categoria_id === (casa?.id ?? null) && linha?.chave === `nossoap-item-${vigiado.dados.id}`, linha);
} else {
  conferir('sem o Finanças rodando, avisa (502/503)', opcoesFin.status === 502 || opcoesFin.status === 503, opcoesFin);
  conferir('o app sabe que a ligação está desligada (eu.financas = false)', (await pedir('GET', 'eu')).dados?.financas === false);
  console.log('  (pulando o resto do Finanças: rode o financas-casal local junto para testar)');
}

// ---------- lista de presentes ----------
const presenteA = await pedir('POST', 'itens', { chave: chave(), comodo_id: cozinha.id, nome: 'Jogo de panelas', estimado_centavos: 70000, obs: 'segredo do casal', link: 'https://loja.invalid/panelas', presente: 1 });
conferir('cria item marcado como presente', presenteA.dados?.presente === 1, presenteA.dados);
const naoPresente = padrao.dados.id;
const presenteComprado = await pedir('POST', 'itens', { chave: chave(), comodo_id: cozinha.id, nome: 'Liquidificador', presente: 1 });
await pedir('POST', `itens/${presenteComprado.dados.id}/comprar`, { pago_centavos: 10000 });
conferir('sem link criado: nenhum código', (await pedir('GET', 'presentes/link')).dados?.codigo === null);
const ruim = await pedir('GET', 'convite/um-codigo-qualquer-que-nao-existe');
conferir('código errado (404)', ruim.status === 404, ruim);
const lk = await pedir('POST', 'presentes/link');
const cod = lk.dados?.codigo;
conferir('cria o link', typeof cod === 'string' && cod.length >= 20, lk);
const lista = await pedir('GET', `convite/${cod}`);
conferir('a família vê o presente', lista.dados?.itens?.some((i) => i.id === presenteA.dados.id), lista);
conferir('não vê item que não é presente nem já comprado', !lista.dados.itens.some((i) => i.id === naoPresente || i.id === presenteComprado.dados.id), lista.dados.itens);
const vistoA = lista.dados.itens.find((i) => i.id === presenteA.dados.id);
conferir('não vê preço nem observação', !JSON.stringify(lista.dados).match(/centavos|segredo|obs|criado_por/), vistoA);
const naoPode = await pedir('POST', `convite/${cod}/reservar`, { item_id: naoPresente, nome: 'Tia' });
conferir('não reserva item fora da lista (404)', naoPode.status === 404, naoPode);
const semNome = await pedir('POST', `convite/${cod}/reservar`, { item_id: presenteA.dados.id, nome: '  ' });
conferir('reserva exige nome (400)', semNome.status === 400, semNome);
const res = await pedir('POST', `convite/${cod}/reservar`, { item_id: presenteA.dados.id, nome: 'Tia Ana', recado: 'na cor cinza' });
conferir('reserva (201) e devolve código para desfazer', res.status === 201 && typeof res.dados?.codigo === 'string', res);
const outra = await pedir('POST', `convite/${cod}/reservar`, { item_id: presenteA.dados.id, nome: 'Primo' });
conferir('o mesmo presente não é reservado duas vezes (409)', outra.status === 409, outra);
const visto2 = (await pedir('GET', `convite/${cod}`)).dados.itens.find((i) => i.id === presenteA.dados.id);
conferir('para os outros aparece reservado, sem o nome', visto2?.reservado === 1 && !JSON.stringify(visto2).includes('Ana'), visto2);
const casalVe = (await pedir('GET', 'dados')).dados.reservas?.find((r) => r.item_id === presenteA.dados.id);
conferir('o casal vê quem vai dar e o recado', casalVe?.nome === 'Tia Ana' && casalVe?.recado === 'na cor cinza', casalVe);
const desfRuim = await pedir('POST', `convite/${cod}/desfazer`, { item_id: presenteA.dados.id, codigo: 'errado' });
conferir('desfazer com código errado (404)', desfRuim.status === 404, desfRuim);
const desfReserva = await pedir('POST', `convite/${cod}/desfazer`, { item_id: presenteA.dados.id, codigo: res.dados.codigo });
conferir('desfaz com o código certo', desfReserva.status === 200, desfReserva);
await pedir('POST', `convite/${cod}/reservar`, { item_id: presenteA.dados.id, nome: 'Vó' });
await pedir('DELETE', `itens/${presenteA.dados.id}/reserva`);
conferir('o casal tira a reserva', !(await pedir('GET', 'dados')).dados.reservas.some((r) => r.item_id === presenteA.dados.id));
const foraDeOrigem = await pedir('POST', `convite/${cod}/reservar`, { item_id: presenteA.dados.id, nome: 'X' }, { origin: 'https://malicioso.example' });
conferir('reserva de outro site é recusada (403)', foraDeOrigem.status === 403, foraDeOrigem);
// ---------- presentes recebidos e agradecimentos ----------
const resV = await pedir('POST', `convite/${cod}/reservar`, { item_id: presenteA.dados.id, nome: 'Vó', recado: 'com carinho' });
const agradCedo = await pedir('POST', `itens/${presenteA.dados.id}/agradecer`, { agradecido: true });
conferir('não agradece o que ainda não chegou (404)', agradCedo.status === 404, agradCedo);
const chegou = await pedir('POST', `itens/${presenteA.dados.id}/comprar`, { pago_centavos: 70000, presente_de: 'Vó Maria' });
conferir('chegou de presente: comprado, sem valor pago', chegou.dados?.comprado === 1 && chegou.dados?.pago_centavos === null, chegou.dados);
conferir('a reserva vira recebida, com o nome corrigido e o recado', chegou.dados?.reserva?.recebido_em && chegou.dados.reserva.nome === 'Vó Maria'
  && chegou.dados.reserva.recado === 'com carinho' && chegou.dados.reserva.pelo_link === 1, chegou.dados?.reserva);
conferir('o item recebido some do link', !(await pedir('GET', `convite/${cod}`)).dados.itens.some((i) => i.id === presenteA.dados.id));
const desfDepois = await pedir('POST', `convite/${cod}/desfazer`, { item_id: presenteA.dados.id, codigo: resV.dados.codigo });
conferir('depois de chegar, a reserva não se desfaz pelo link', desfDepois.status !== 200, desfDepois);
const agr = await pedir('POST', `itens/${presenteA.dados.id}/agradecer`, { agradecido: true });
conferir('marca agradecido', !!agr.dados?.agradecido_em, agr);
const agrRuim = await pedir('POST', `itens/${presenteA.dados.id}/agradecer`, { agradecido: 'sim' });
conferir('agradecer exige verdadeiro/falso (400)', agrRuim.status === 400, agrRuim);
const desfChegou = await pedir('POST', `itens/${presenteA.dados.id}/desfazer`);
conferir('desfazer: a reserva do link fica, sem recebido nem agradecido', desfChegou.dados?.reserva?.nome === 'Vó Maria'
  && desfChegou.dados.reserva.recebido_em === null && desfChegou.dados.reserva.agradecido_em === null, desfChegou.dados?.reserva);
await pedir('DELETE', `itens/${presenteA.dados.id}/reserva`);
const avulso = await pedir('POST', `itens/${naoPresente}/comprar`, { pago_centavos: null, presente_de: 'Padrinho' });
conferir('presente que não passou pelo link fica anotado', avulso.dados?.reserva?.pelo_link === 0 && avulso.dados.reserva.nome === 'Padrinho', avulso.dados?.reserva);
const semQuem = await pedir('POST', `itens/${naoPresente}/comprar`, { presente_de: '   ' });
conferir('presente exige quem deu (400)', semQuem.status === 400, semQuem);
const desfAvulso = await pedir('POST', `itens/${naoPresente}/desfazer`);
conferir('desfazer apaga a anotação', desfAvulso.dados?.reserva === null && !(await pedir('GET', 'dados')).dados.reservas.some((r) => r.item_id === naoPresente), desfAvulso.dados);

const lk2 = await pedir('POST', 'presentes/link');
conferir('trocar o link: o antigo para de abrir', lk2.dados.codigo !== cod && (await pedir('GET', `convite/${cod}`)).status === 404);
await pedir('DELETE', 'presentes/link');
conferir('desligar o link', (await pedir('GET', `convite/${lk2.dados.codigo}`)).status === 404);
for (const i of [presenteA.dados.id, presenteComprado.dados.id, vigiado.dados.id]) await pedir('DELETE', `itens/${i}`);

// ---------- onde guardar na maquete ----------
const liq = await pedir('POST', 'itens', { chave: chave(), comodo_id: cozinha.id, nome: 'Liquidificador', guardar_em: 'diversos' });
conferir('cria item com armário escolhido', liq.status === 201 && liq.dados?.guardar_em === 'diversos', liq.dados);
const liqSem = await pedir('PUT', `itens/${liq.dados.id}`, { ...liq.dados });
conferir('editar sem mexer mantém a escolha', liqSem.dados?.guardar_em === 'diversos', liqSem.dados);
const liqAuto = await pedir('PUT', `itens/${liq.dados.id}`, { ...liq.dados, guardar_em: null });
conferir('volta ao automático', liqAuto.dados?.guardar_em === null, liqAuto.dados);
const liqRuim = await pedir('PUT', `itens/${liq.dados.id}`, { ...liq.dados, guardar_em: 'armario-que-nao-existe' });
conferir('recusa armário que não existe (400)', liqRuim.status === 400, liqRuim);
await pedir('DELETE', `itens/${liq.dados.id}`);

// ---------- medidas reais da planta ----------
const med = await pedir('PUT', 'medidas', { cozinha: { largura_cm: 250, fundo_cm: null }, sala: { fundo_cm: 440 }, quarto1: null });
conferir('guarda as medidas (só o que veio)', med.dados?.medidas?.cozinha?.largura_cm === 250 && med.dados.medidas.sala.fundo_cm === 440
  && !('quarto1' in med.dados.medidas), med);
conferir('as medidas vêm junto com a lista', JSON.stringify((await pedir('GET', 'dados')).dados.medidas) === JSON.stringify(med.dados.medidas));
for (const [nome, corpo] of [['medida quebrada', { cozinha: { largura_cm: 250.5 } }], ['medida pequena demais', { sala: { fundo_cm: 10 } }], ['texto', { bwc: { largura_cm: '2m' } }]]) {
  const r = await pedir('PUT', 'medidas', corpo);
  conferir(`recusa ${nome} (400)`, r.status === 400, r);
}
const semMed = await pedir('PUT', 'medidas', {});
conferir('sem medida nenhuma, volta ao desenho', semMed.dados?.medidas === null && (await pedir('GET', 'dados')).dados.medidas === null, semMed);
const longe = await pedir('PUT', 'layout', { chave: 'peca:sala:sofa', area: 'sala', x: 11.5, z: 2, rot: 0 });
conferir('posição além do desenho original é aceita (planta medida pode ser maior)', longe.status === 200, longe);
await pedir('DELETE', `layout/${encodeURIComponent('peca:sala:sofa')}`);

// Limpeza
for (const i of [id, padrao.dados.id]) await pedir('DELETE', `itens/${i}`);
const fim = await pedir('GET', 'dados');
conferir('apaga itens', !fim.dados.itens.some((i) => i.id === id), fim.dados.itens.length);
conferir('apagar o item apaga a posição dele', !fim.dados.layout.some((l) => l.chave === `item:${padrao.dados.id}`), fim.dados.layout);
conferir('posição do sofá apagada', !fim.dados.layout.some((l) => l.chave === 'peca:sala:sofa'), fim.dados.layout);

// ---------- planejados editados (projeto) ----------
const armario = { id: 'n1', nome: 'Armário de teste', tipo: 'porta', frente: 'z+', ret: { x: 0.5, z: 0.5, w: 0.6, d: 0.58 }, y: 0.1, h: 0.76, prateleiras: 1, tampo: true };
const salvo = await pedir('PUT', 'projeto', { cozinha: { modulos: [armario], pecas: {} } });
conferir('salva o projeto da cozinha', salvo.status === 200 && salvo.dados?.projeto?.cozinha?.modulos?.[0]?.nome === 'Armário de teste', salvo);
const lido = await pedir('GET', 'dados');
conferir('o projeto volta em /api/dados', lido.dados?.projeto?.cozinha?.modulos?.length === 1, lido.dados?.projeto);
const ruins = [
  ['cômodo inventado', { garagem: { modulos: [], pecas: {} } }],
  ['tipo inventado', { cozinha: { modulos: [{ ...armario, tipo: 'cofre' }], pecas: {} } }],
  ['altura absurda', { cozinha: { modulos: [{ ...armario, h: 9 }], pecas: {} } }],
  ['id repetido', { cozinha: { modulos: [armario, armario], pecas: {} } }],
  ['nome vazio', { cozinha: { modulos: [{ ...armario, nome: '  ' }], pecas: {} } }],
];
for (const [nome, corpo] of ruins) conferir(`projeto: recusa ${nome} (400)`, (await pedir('PUT', 'projeto', corpo)).status === 400);
conferir('projeto recusado não apaga o salvo', (await pedir('GET', 'dados')).dados?.projeto?.cozinha?.modulos?.length === 1);
const limpo = await pedir('PUT', 'projeto', {});
conferir('voltar ao original apaga o projeto', limpo.status === 200 && !(await pedir('GET', 'dados')).dados?.projeto?.cozinha, limpo);

console.log(`\n${ok} ok, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
