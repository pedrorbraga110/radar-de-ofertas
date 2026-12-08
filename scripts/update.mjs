// Atualiza o Radar de Ofertas: consulta o SRE da CVM, monta os dados e gera index.html a partir de template.html.
// Uso: node scripts/update.mjs   (variáveis opcionais: ANO, CONCORRENCIA)
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
vm.runInThisContext(fs.readFileSync(path.join(ROOT, 'scripts/lib.js'), 'utf8'));
const { mkList, mkAgg } = globalThis.RADAR;

const BASE = 'https://web.cvm.gov.br/sre-publico-cvm/rest/sitePublico/pesquisar';
const agora = new Date();
const brt = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(agora).reduce((o, p) => (o[p.type] = p.value, o), {});
const ANO = process.env.ANO || brt.year;
const CONC = +(process.env.CONCORRENCIA || 3);
const CACHE = path.join(ROOT, 'data/cache.json');
const FINAIS = new Set(['Oferta Encerrada', 'Oferta Revogada', 'Registro Caducado']);
const HDR = { 'Accept': 'application/json, text/plain, */*', 'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (radar-de-ofertas; atualizacao diaria)', 'Referer': 'https://web.cvm.gov.br/sre-publico-cvm/' };
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function req(url, opts = {}, tent = 5) {
  for (let i = 0; i < tent; i++) {
    try {
      const r = await fetch(url, { ...opts, headers: HDR, signal: AbortSignal.timeout(60000) });
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
      if (i === tent - 1) throw new Error(`HTTP ${r.status} em ${url}`);
    } catch (e) { if (i === tent - 1) throw e; }
    await sleep(1500 * 2 ** i);
  }
}
const firstArray = (o, test) => { if (Array.isArray(o) && (!test || o.some(test))) return o; if (o && typeof o === 'object') for (const v of Object.values(o)) { const a = firstArray(v, test); if (a) return a; } return null; };

// Guarda só o que a montagem usa, para o cache ficar pequeno.
const RE_CAMPOS = /remuneração|benefício fiscal|Infraestrutura ou PD|Data de vencimento/i;
const slimLote = l => l && { valorMobiliario: l.valorMobiliario, valorTotalLote: l.valorTotalLote, taxaRemuneracao: l.taxaRemuneracao, camposCadastrados: (l.camposCadastrados || []).filter(c => RE_CAMPOS.test(c.campoNome || '')).map(c => ({ campoNome: c.campoNome, campoValor: c.campoValor })) };
const slimRq = rq => rq && { grupos: (rq.grupos || []).map(g => ({ series: (g.series || []).map(s => ({ loteFinal: slimLote(s.loteFinal), loteInicial: slimLote(s.loteInicial) })) })), dadosColocacao: rq.dadosColocacao || null };
const slimInf = inf => { const a = firstArray(inf, f => f && f.campoNome) || []; return a.filter(f => /^(público alvo|regime de distribui)/i.test(f.campoNome || '')).map(f => ({ campoNome: f.campoNome, valor: f.valor })); };

async function main() {
  console.log(`Ano ${ANO}. Buscando lista de ofertas...`);
  const lista = await req(BASE + '/detalhado', { method: 'POST', body: JSON.stringify({ tipoOferta: 'OFERTA_REGULAR', opa: false, modalidade: 'TODAS', pagina: 1, tamanhoPagina: 9000, direcaoOrdenacao: 'DESC', colunaOrdenacao: 'data' }) });
  const todas = firstArray(lista, x => x && x.idRequerimento) || [];
  const Y = todas.filter(x => String(x.data || '').endsWith('/' + ANO));
  console.log(`${todas.length} ofertas na consulta, ${Y.length} de ${ANO}.`);
  if (Y.length < 50) throw new Error('Lista veio vazia ou incompleta; página não atualizada.');

  let cache = {}; try { cache = JSON.parse(fs.readFileSync(CACHE, 'utf8')); } catch { }
  const fila = Y.filter(x => { const c = cache[x.idRequerimento]; return !c || c.st !== x.statusDaOferta || !FINAIS.has(x.statusDaOferta) || !c.rq; });
  console.log(`${Y.length - fila.length} no cache, ${fila.length} para buscar.`);

  let feitos = 0, erros = 0;
  async function worker() {
    while (fila.length) {
      const x = fila.shift(); const id = x.idRequerimento;
      try {
        const rq = await req(BASE + '/requerimento/' + id); await sleep(150);
        const inf = await req(BASE + '/infOferta/' + id); await sleep(150);
        cache[id] = { st: x.statusDaOferta, rq: slimRq(rq), inf: slimInf(inf) };
      } catch (e) { erros++; console.warn(`Falha em ${id}: ${e.message}`); }
      if (++feitos % 200 === 0) { console.log(`${feitos} buscadas (${erros} falhas)`); fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(cache)); }
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(cache));
  const faltam = Y.filter(x => !cache[x.idRequerimento] || !cache[x.idRequerimento].rq).length;
  console.log(`Busca concluída: ${erros} falhas, ${faltam} ofertas sem detalhe.`);
  if (faltam > Y.length * 0.05) throw new Error(`Detalhes faltando em ${faltam} ofertas (>5%); página não atualizada.`);

  const list = mkList(Y, cache);
  const agg = mkAgg(Y, cache, ANO);
  const upd = `${brt.day}/${brt.month}/${brt.year}, ${brt.hour}h${brt.minute}`;
  const tpl = fs.readFileSync(path.join(ROOT, 'template.html'), 'utf8');
  const html = tpl.split('__DATA__').join(list.text).split('__AGG__').join(agg).split('__UPD__').join(upd).split('__ANO__').join(ANO);
  fs.writeFileSync(path.join(ROOT, 'index.html'), html);
  fs.writeFileSync(path.join(ROOT, 'data/resumo.json'), JSON.stringify({ atualizado: upd, ano: ANO, ofertas: list.n, semDetalhe: list.miss, falhas: erros }, null, 2) + '\n');
  console.log(`index.html gerado: ${list.n} ofertas, dados de ${upd}.`);
}
main().catch(e => { console.error(e.message); process.exit(1); });
