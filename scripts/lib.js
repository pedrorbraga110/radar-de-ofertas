// Lógica de montagem dos dados do Radar de Ofertas (portada do coletor original no navegador).
// Funciona no Node e no navegador: define globalThis.RADAR.
(function (G) {
  const num = s => parseFloat(String(s).replace(/\./g, '').replace(',', '.')) || 0;

  function norm(t) {
    const pc = s => s.replace(/\s/g, '').replace('.', ',');
    if (!t) return ['', ''];
    const s = t.replace(/\s+/g, ' ').trim(); const l = s.toLowerCase();
    if (/^(n\/?a\.?|n\.a\.|não|nao|-|não há\.?|não aplicável|sem remuneração|sobejo)$/i.test(s)) return ['', ''];
    let m;
    if (/ipca/.test(l)) { m = l.match(/ipca[^%]{0,200}?(?:\+|acrescid[ao][^0-9]{0,80})\s*([\d]+[,.]?[\d]*)\s*%/) || l.match(/([\d]+[,.][\d]+)\s*%[^.]{0,40}ipca/); return ['IPCA', m ? 'IPCA + ' + pc(m[1]) + '%' : 'IPCA +']; }
    if (/igp-?m/.test(l)) { m = l.match(/igp-?m[^%]{0,200}?(?:\+|acrescid[ao][^0-9]{0,80})\s*([\d]+[,.]?[\d]*)\s*%/); return ['IGP-M', m ? 'IGP-M + ' + pc(m[1]) + '%' : 'IGP-M +']; }
    if (/\b(cdi|di|taxa di|selic)\b/.test(l)) {
      m = l.match(/(?:cdi|di|selic)[^%]{0,200}?(?:\+|acrescid[ao]|spread|sobretaxa)[^0-9]{0,80}([\d]+[,.]?[\d]*)\s*%/) || l.match(/(?:cdi|di)\s*\+\s*([\d]+[,.]?[\d]*)/);
      if (m && num(m[1]) < 30) return ['CDI', 'CDI + ' + pc(m[1]) + '%'];
      m = l.match(/([\d]{2,3}(?:[,.][\d]+)?)\s*%\s*(?:\([^)]*\)\s*)?(?:da|do|de)?\s*(?:variação\s*)?(?:acumulada\s*)?(?:das?\s*)?(?:taxas?\s*)?(?:cdi|di)/);
      if (m && num(m[1]) >= 50) return ['CDI', pc(m[1]) + '% CDI'];
      return ['CDI', 'CDI'];
    }
    m = l.match(/^([\d]{1,2}[,.][\d]+|[\d]{1,2})\s*%?\s*(?:\(|a\.?a|ao ano|$)/); if (m && !/atualizad/.test(l)) return ['Pré', 'Pré ' + pc(m[1]) + '% a.a.'];
    m = l.match(/([\d]{1,2}[,.][\d]+|[\d]{1,2})\s*%\s*(?:\([^)]*\)\s*)?(?:ao ano|a\.?\s?a\.?)/); if (m) return [/atualizad/.test(l) ? '' : 'Pré', (/atualizad/.test(l) ? 'Atualiz. + ' : 'Pré ') + pc(m[1]) + '% a.a.'];
    return ['', ''];
  }

  const RG = { 'Garantia Firme de Colocação': 'G', 'Garantia Firme de Liquidação': 'L', 'Melhores Esforços': 'M', 'Misto': 'X' };
  const regime = inf => { const f = (inf || []).find(f => /^Regime de distribui/i.test(f.campoNome || '')); return f ? (RG[String(f.valor || '').trim()] || '') : ''; };

  // Lista da aba Ofertas: id|yymmdd|st|tp|emissor|ld|pb|flags|book|valor|nSeries|series(<=5)|regime
  function mkList(Y, DET, opts) {
    const maxS = (opts && opts.maxSeries) || 5;
    const cv = (l, re) => { const c = (l.camposCadastrados || []).find(c => re.test(c.campoNome)); return c ? String(c.campoValor || '').trim() : ''; };
    const dicts = { st: [], tp: [], ld: [], pb: [] }; const D = (k, v) => { let i = dicts[k].indexOf(v); if (i < 0) { i = dicts[k].length; dicts[k].push(v); } return i; };
    const ab = s => s.replace(/FUNDO DE INVESTIMENTO EM DIREITOS CREDIT[ÓO]RIOS/g, '~F').replace(/FUNDO DE INVESTIMENTO IMOBILI[ÁA]RIO/g, '~I').replace(/RESPONSABILIDADE LIMITADA/g, '~R').replace(/SECURITIZADORA/g, '~S').replace(/FUNDO DE INVESTIMENTO/g, '~V').replace(/\s+/g, ' ').trim();
    const cl = s => String(s || '').replace(/[|^~\n\r\t]/g, ' ').trim();
    const dd = s => { const [d, m, y] = s.split('/'); return y.slice(2) + m + d; };
    const lines = []; let miss = 0;
    for (const x of Y) {
      const d = DET[x.idRequerimento]; if (!d || !d.rq) { miss++; continue; }
      const ss = (d.rq.grupos || []).flatMap(g => g.series || []);
      const inf = d.inf ? Object.fromEntries(d.inf.map(f => [String(f.campoNome || '').toLowerCase(), f.valor])) : {};
      let ben = 0, infra = 0;
      const S = ss.map(s => {
        const l = s.loteFinal || s.loteInicial; if (!l) return '';
        const raw = l.taxaRemuneracao || cv(l, /remuneração final/) || cv(l, /remuneração máxima/) || cv(l, /^Informações sobre remuneração$/);
        if (/^sim/i.test(cv(l, /conta com benefício fiscal/))) ben = 1; if (/^sim/i.test(cv(l, /Infraestrutura ou PD/))) infra = 1;
        let [ix, tx] = norm(raw); if (!tx && raw && raw.length <= 28 && !/^(n\/?a\.?|n\.a\.|não|nao|-|sobejo)$/i.test(raw)) tx = raw;
        return [cl(l.valorMobiliario).slice(0, 40), Math.round(num(l.valorTotalLote)), ix, cl(tx), cv(l, /Data de vencimento/)].join('~');
      }).filter(Boolean);
      const tr = x.nomeTipoRequerimento || '';
      const pb = inf['público alvo'] || (/Profissional/.test(tr) ? 'Profissional' : /Qualificado - /.test(tr) ? 'Qualificado' : 'Geral ou Qualificado');
      const em = x.razaoSocialFundoAssociado || x.nomeEmissor;
      lines.push([x.idRequerimento, dd(x.data), D('st', x.statusDaOferta), D('tp', x.nomeValorMobiliario), ab(cl(em)), D('ld', cl(x.nomeCoordenadorLider)), D('pb', pb), '' + ben + infra, x.possuiBook ? 1 : 0, Math.round(num(x.valorTotalEmReais)), S.length, S.slice(0, maxS).join('^'), regime(d.inf)].join('|'));
    }
    const head = Object.entries(dicts).map(([k, v]) => k + '=' + v.join('|')).join('\n');
    return { text: head + '\n---\n' + lines.join('\n'), n: lines.length, miss };
  }

  // Agregados da aba Volume: yymm|tp|n|vol|nEnc|volEnc|volEncarteirado
  function mkAgg(Y, DET, year) {
    const yy = String(year);
    const tp = []; const T = v => { let i = tp.indexOf(v); if (i < 0) { i = tp.length; tp.push(v); } return i; }; const A = {};
    for (const x of Y) {
      if (!x.data.endsWith('/' + yy)) continue;
      if (x.statusDaOferta === 'Oferta Revogada' || x.statusDaOferta === 'Registro Caducado') continue;
      const [d, m, y] = x.data.split('/'); const k = y.slice(2) + m + '|' + T(x.nomeValorMobiliario);
      const a = A[k] = A[k] || [0, 0, 0, 0, 0]; const v = Math.round(num(x.valorTotalEmReais)); a[0]++; a[1] += v;
      if (x.statusDaOferta === 'Oferta Encerrada') {
        const c = DET[x.idRequerimento] && DET[x.idRequerimento].rq && DET[x.idRequerimento].rq.dadosColocacao;
        if (c && !c.foiRevogada) {
          const ks = Object.keys(c).filter(k => k.startsWith('qVM')); const tot = ks.reduce((s, k) => s + num(c[k]), 0);
          if (tot > 0) { const e = num(c.qVMInstituicaoIntermediariasConsorcioDistribuicao) + num(c.qVMInstituicaoFinanceirasParticipantesConsorcio); a[2]++; a[3] += v; a[4] += v * parseFloat((e / tot * 100).toFixed(1)) / 100; }
        }
      }
    }
    return 'tp=' + tp.join('|') + '\n---\n' + Object.keys(A).sort().map(k => { const a = A[k]; return k + '|' + a[0] + '|' + a[1] + '|' + a[2] + '|' + a[3] + '|' + Math.round(a[4]); }).join('\n');
  }

  G.RADAR = { norm, mkList, mkAgg, regime };
})(typeof globalThis !== 'undefined' ? globalThis : this);
