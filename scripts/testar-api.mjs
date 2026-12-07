// Roteiro de verificações da API contra o servidor local.
// Uso: com `npm run dev` rodando e o banco local recém-criado:
//   node scripts/testar-api.mjs
// Cria dados de teste no banco LOCAL (.wrangler/). Nunca rode contra o remoto.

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
const imgInterna = await fetch(`${BASE}/api/link-imagem?url=${encodeURIComponent('http://127.0.0.1/a.png')}`);
conferir('link-imagem recusa endereço interno (400)', imgInterna.status === 400, imgInterna.status);

// Limpeza
for (const i of [id, padrao.dados.id]) await pedir('DELETE', `itens/${i}`);
const fim = await pedir('GET', 'dados');
conferir('apaga itens', !fim.dados.itens.some((i) => i.id === id), fim.dados.itens.length);
conferir('apagar o item apaga a posição dele', !fim.dados.layout.some((l) => l.chave === `item:${padrao.dados.id}`), fim.dados.layout);
conferir('posição do sofá apagada', !fim.dados.layout.some((l) => l.chave === 'peca:sala:sofa'), fim.dados.layout);

console.log(`\n${ok} ok, ${falhou} falharam`);
process.exit(falhou ? 1 : 0);
