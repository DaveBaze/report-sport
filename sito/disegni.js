(function () {
  const SR = window.SR;

  // navigazione: una sola pagina, i link portano alle sezioni
  const vai = (id, link) => { const sez = document.getElementById(id); if (!sez) return; if (id === 'controlli') sez.querySelector('details').open = true; sez.scrollIntoView({behavior: 'smooth', block: 'start'}); if (link) dash.setLink(id); };
  document.querySelectorAll('[data-vai]').forEach((b) => b.addEventListener('click', () => vai(b.dataset.vai, true)));
  if (location.hash) setTimeout(() => vai(location.hash.slice(1), false), 400);
  if ('IntersectionObserver' in window) {
    const io = new IntersectionObserver((voci) => voci.forEach((v) => {
      if (v.isIntersecting) document.querySelectorAll('[data-vai]').forEach((b) => b.setAttribute('aria-current', String(b.dataset.vai === v.target.id)));
    }), {root: document, rootMargin: '-40% 0px -55% 0px'});
    document.querySelectorAll('.sr-sez').forEach((sez) => io.observe(sez));
  }

  SR.pronto = (el, ids) => {
    const st = ids.map((id) => dash.data(id));
    if (st.some((s) => s.status === 'loading')) return false;
    el.classList.remove('dash-skeleton');
    if (st.every((s) => s.status === 'ok')) return st;
    if (st.some((s) => s.status === 'error')) {
      el.replaceChildren(); const p = document.createElement('p'); p.className = 'sr-err'; p.textContent = 'Non è stato possibile caricare i dati.'; el.append(p);
    }
    return false;
  };
  const canvas = document.createElement('canvas');
  SR.larghezza = (testi) => { const c = canvas.getContext('2d'); c.font = '12px system-ui, sans-serif'; return d3.max(testi, (t) => c.measureText(t).width) || 0; };
  // stile dei grafici ispirato a Bklit UI (MIT): griglia tratteggiata che svanisce, aree sfumate, barre arrotondate
  let progressivo = 0;
  const entrati = new WeakSet();
  const occhio = 'IntersectionObserver' in window ? new IntersectionObserver((voci) => voci.forEach((v) => {
    if (!v.isIntersecting) return;
    occhio.unobserve(v.target); v.target.classList.add('entra'); setTimeout(() => v.target.classList.remove('entra'), 1500);
  }), {threshold: 0.25}) : null;
  // linea morbida con sotto un'area sfumata
  SR.curva = (F, serie, x, y, colore, o = {}) => {
    const def = o.def || (() => true), fondo = o.fondo ?? F.ih;
    const largo = d3.extent(serie, x); // sui tratti corti l'area sembra un blocco: resta solo la linea
    if (o.area !== false && (o.sempre || largo[1] - largo[0] >= 60)) {
      const id = 'sf' + (++progressivo), alto = o.alto ?? 0;
      const gr = F.svg.append('linearGradient').attr('id', id).attr('gradientUnits', 'userSpaceOnUse').attr('x1', 0).attr('x2', 0).attr('y1', alto).attr('y2', fondo);
      [[0, 0.38], [1, 0]].forEach(([p, q]) => gr.append('stop').attr('offset', p).style('stop-color', colore).style('stop-opacity', q));
      F.g.append('path').datum(serie).attr('class', 'vela').attr('fill', `url(#${id})`).attr('d', d3.area().curve(d3.curveMonotoneX).defined(def).x(x).y0(fondo).y1(y));
    }
    return F.g.append('path').datum(serie).attr('class', 'vela').attr('fill', 'none').style('stroke', colore).attr('stroke-width', o.w || 2)
      .attr('stroke-linejoin', 'round').attr('stroke-linecap', 'round').attr('d', d3.line().curve(d3.curveMonotoneX).defined(def).x(x).y(y));
  };
  SR.cornice = (el, h, m, label) => {
    if (occhio && !entrati.has(el)) { entrati.add(el); occhio.observe(el); }
    el.replaceChildren();
    const W = Math.max(260, el.clientWidth);
    const svg = d3.select(el).append('svg').attr('width', W).attr('height', h).attr('role', 'img').attr('aria-label', label).style('display', 'block');
    const tip = d3.select(el).append('div').attr('class', 'sr-tip').attr('hidden', true);
    const gid = 'gr' + (++progressivo), iw = W - m.l - m.r;
    const gr = svg.append('linearGradient').attr('id', gid).attr('gradientUnits', 'userSpaceOnUse').attr('x1', 0).attr('x2', iw).attr('y1', 0).attr('y2', 0);
    [[0, 0], [0.08, 1], [0.92, 1], [1, 0]].forEach(([p, q]) => gr.append('stop').attr('offset', p).style('stop-color', 'var(--cds-chart-grid)').style('stop-opacity', q));
    return {W, svg, tip, iw, riga: `url(#${gid})`, ih: h - m.t - m.b, g: svg.append('g').attr('transform', `translate(${m.l},${m.t})`)};
  };
  SR.mostra = (el, tip, evt, titolo, righe) => {
    tip.attr('hidden', null).selectAll('*').remove();
    tip.append('div').attr('class', 'sr-tip-h').text(titolo);
    righe.forEach(([testo, colore]) => { const l = tip.append('div').attr('class', 'sr-tip-l'); if (colore) l.append('i').style('background', colore); const c = colore && /^([^:]+): (.+)$/.exec(testo); l.append('span').text(c ? c[1] : testo); if (c) l.append('b').text(c[2]); });
    const [x, y] = d3.pointer(evt, el), w = tip.node().offsetWidth;
    let left = x + 14; if (left + w > el.clientWidth) left = x - 14 - w; if (left < 0) left = 0;
    tip.style('left', left + 'px').style('top', Math.max(0, y - 40) + 'px');
  };
  SR.griglia = (F, y, ticks, fmt) => {
    const g = F.g.append('g').attr('class', 'grid');
    ticks.forEach((t) => {
      g.append('line').attr('x1', 0).attr('x2', F.iw).attr('y1', y(t)).attr('y2', y(t)).style('stroke', F.riga);
      F.g.append('text').attr('x', -8).attr('y', y(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(fmt(t));
    });
  };

  // celle di testo
  const cella = (src) => (el) => {
    const s = dash.data(src);
    if (s.status !== 'ok' || !s.data.length) { if (s.status !== 'loading') el.textContent = '—'; return; }
    const r = s.data[0], v = r[el.dataset.field], f = el.dataset.fmt;
    if (f === 'fonte-riposo') { el.textContent = v ? 'misura del ' + SR.dataTxt(v) : 'ipotesi: inserisci il tuo in Peso e misure'; return; }
    if (v == null || v === '') { el.textContent = '—'; return; }
    el.textContent = f === 'n0' ? SR.f0(v) : f === 'n1' ? SR.f1(v) : f === 'n2' ? SR.f2(v) : f === 'pct' ? (v > 0 ? '+' : '') + SR.f0(v)
      : f === 'data' ? SR.dataTxt(v) : f === 'mese' ? SR.meseTxt(v.slice(0, 7))
      : f === 'periodo' ? SR.meseTxt(v.slice(0, 7)) + ' – ' + SR.meseTxt(r.top_fine.slice(0, 7)) : String(v);
  };
  dash.draw('k', cella('kpi'));
  dash.draw('f', cella('forma'));
  dash.draw('c', cella('cuore'));
  dash.draw('r', cella('ritorno'));
  dash.draw('s', cella('stima'));
  dash.draw('g', cella('piano_info'));
  dash.draw('w', cella('settimana_kpi'));
  dash.draw('dp', cella('dal_piano'));
  dash.draw('cs', cella('cuore_sintesi'));
  dash.draw('sp', cella('settimana_piano'));
  dash.draw('rc', cella('recupero'));

  // colori fissi per sport, presi dalla palette della dashboard
  const COL = {corsa: dash.colors[0], bici: dash.colors[1], nuoto: dash.colors[2], altro: dash.colors[3]};
  document.querySelectorAll('.sr').forEach((root) => { for (const [k, v] of Object.entries(COL)) root.style.setProperty('--sr-c-' + k, v); });
  // zone: colori ben distinti, dal blu del recupero al rosso del massimo
  const COL_ZONE = ['#4a8cff', '#3ddc97', '#ecd94f', '#ff9a3d', '#ff4f6d'];

  // conto alla rovescia verso la gara
  dash.draw('conto', (el) => {
    const n = new Date(), oggi = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());
    const g = Math.max(0, Math.round((SR.pd(SR.GARA) - oggi) / 864e5));
    el.textContent = g === 0 ? 'Oggi!' : Math.floor(g / 7) + ' sett ' + (g % 7) + ' g';
  });

  // quante settimane mostrano i grafici settimanali
  SR.finestra = 12;
  document.querySelectorAll('.sr-finestra button').forEach((b) => b.addEventListener('click', () => {
    SR.finestra = +b.dataset.finestra;
    document.querySelectorAll('.sr-finestra button').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.finestra === b.dataset.finestra)));
    dash.draw('ch-sport'); dash.draw('ch-zone');
  }));

  // zone cardio: tutti gli sport in minuti, o solo corsa in km (km di bici e di corsa non si sommano)
  SR.zoneIn = 'min';
  document.querySelectorAll('[data-zone-in]').forEach((b) => b.addEventListener('click', () => {
    SR.zoneIn = b.dataset.zoneIn;
    document.querySelectorAll('[data-zone-in]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    document.querySelectorAll('#zone-nota').forEach((x) => { x.textContent = SR.zoneIn === 'km' ? 'km di corsa, divisi in base al tempo in ogni zona' : 'tempo di tutti gli sport'; });
    dash.draw('ch-zone');
  }));

  const etichettaSett = (k) => { const d = SR.pd(k); return d.getUTCDate() + ' ' + SR.MESI[d.getUTCMonth()]; };

  // barre impilate per settimana
  SR.pila = (el, righe, serie, o) => {
    const tot = (r) => d3.sum(serie, (s) => r[s.k] || 0);
    const y0 = d3.scaleLinear().domain([0, d3.max(righe, tot) || 10]).nice();
    const ticks = y0.ticks(4);
    const m = {t: 16, r: 6, b: 26, l: SR.larghezza(ticks.map(SR.f0)) + 14};
    const F = SR.cornice(el, 230, m, o.label);
    const y = y0.range([F.ih, 0]);
    const x = d3.scaleBand().domain(righe.map((r) => r.settimana)).range([0, F.iw]).padding(righe.length > 30 ? 0.15 : 0.3);
    SR.griglia(F, y, ticks, SR.f0);
    const colonne = righe.map((r, j) => {
      const col = F.g.append('g').attr('class', 'col').style('animation-delay', Math.round(j / righe.length * 350) + 'ms');
      let base = 0;
      serie.forEach((s) => {
        const v = r[s.k] || 0; if (!v) return;
        const top = base + v, gap = base > 0 ? 2 : 0, alt = Math.max(0, y(base) - y(top) - gap);
        col.append('rect').attr('x', x(r.settimana)).attr('width', x.bandwidth()).attr('y', y(top)).attr('height', alt)
          .attr('rx', Math.min(4, x.bandwidth() / 3, alt / 2)).style('fill', s.c);
        base = top;
      });
      return col;
    });
    // totale sopra ogni barra, finché ci sta
    if (o.tot && x.step() >= 17) righe.forEach((r) => {
      const v = o.tot(r); if (!v) return;
      F.g.append('text').attr('x', x(r.settimana) + x.bandwidth() / 2).attr('y', y(tot(r)) - 4).attr('text-anchor', 'middle').text(x.step() >= 30 ? o.fmtTot(v) : SR.f0(v));
    });
    const passo = Math.ceil(righe.length / Math.max(1, Math.floor(F.iw / 48)));
    righe.forEach((r, i) => { if ((righe.length - 1 - i) % passo === 0) F.g.append('text').attr('x', x(r.settimana) + x.bandwidth() / 2).attr('y', F.ih + 17).attr('text-anchor', 'middle').text(etichettaSett(r.settimana)); });
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const [px] = d3.pointer(evt), i = Math.max(0, Math.min(righe.length - 1, Math.floor(px / x.step()))), r = righe[i];
        colonne.forEach((c, j) => c.attr('opacity', j === i ? 1 : 0.35));
        SR.mostra(el, F.tip, evt, 'Settimana dal ' + SR.dataTxt(r.settimana), [...serie].reverse().map((s) => [s.n + ': ' + o.fmt(r[s.k] || 0, r, s), s.c]));
      })
      .on('pointerleave', () => { colonne.forEach((c) => c.attr('opacity', 1)); F.tip.attr('hidden', true); });
  };

  dash.draw('ch-sport', (el) => {
    const st = SR.pronto(el, ['sport_settimane']); if (!st) return;
    SR.pila(el, st[0].data.slice(-SR.finestra), [
      {k: 'corsa_min', n: 'Corsa', c: COL.corsa}, {k: 'bici_min', n: 'Bici', c: COL.bici}, {k: 'nuoto_min', n: 'Nuoto', c: COL.nuoto}, {k: 'altro_min', n: 'Altro', c: COL.altro}
    ], {label: 'Minuti per sport a settimana', fmt: (v, r, s) => v + ' min' + (s.k === 'altro_min' && r.altro_voci.length ? ' (' + r.altro_voci.map((a) => a.nome).join(', ') + ')' : '') + (s.k !== 'altro_min' && r[s.k.replace('_min', '_km')] ? ' · ' + SR.f1(r[s.k.replace('_min', '_km')]) + ' km' : '')});
  });

  dash.draw('legenda-zone', (el) => {
    const s = dash.data('zone_limiti');
    el.replaceChildren();
    if (s.status !== 'ok') return;
    s.data.forEach((z, i) => {
      const sp = document.createElement('span'), q = document.createElement('i');
      q.style.background = COL_ZONE[i];
      sp.append(q, document.createTextNode(z.zona + ' ' + z.nome + ' · ' + z.limiti));
      el.append(sp);
    });
  });

  dash.draw('ch-zone', (el) => {
    const st = SR.pronto(el, [SR.zoneIn === 'km' ? 'zone' : 'zone_tutti', 'zone_limiti']); if (!st) return;
    const lim = st[1].data, inKm = SR.zoneIn === 'km', p = inKm ? 'k' : 'z';
    const righe = st[0].data.slice(-SR.finestra), serie = [1, 2, 3, 4, 5].map((z, i) => ({k: p + z, n: 'Z' + z + (lim[i] ? ' ' + lim[i].nome : ''), c: COL_ZONE[i]}));
    if (righe.some((r) => r[p + 0])) serie.push({k: p + 0, n: 'Senza battito', c: 'var(--cds-chart-reference)'});
    SR.pila(el, righe, serie, {label: (inKm ? 'Km' : 'Minuti') + ' nelle zone cardio a settimana', tot: (r) => (inKm ? r.km : r.min), fmtTot: inKm ? SR.f1 : (v) => Math.floor(v / 60) + ':' + String(Math.round(v) % 60).padStart(2, '0'),
      fmt: (v, r, s) => { const t = d3.sum([1, 2, 3, 4, 5], (z) => r[p + z]), q = inKm ? SR.f1(v) + ' km' : v + ' min'; return s.k === p + 0 ? q : (t ? Math.round(v / t * 100) : 0) + '% · ' + q; }});
  });

  dash.draw('ch-giorni', (el) => {
    const st = SR.pronto(el, ['giorni']); if (!st) return;
    const righe = st[0].data;
    const y0 = d3.scaleLinear().domain([0, d3.max(righe, (r) => r.questa || 0) || 5]).nice();
    const ticks = y0.ticks(4);
    const m = {t: 16, r: 6, b: 26, l: SR.larghezza(ticks.map(SR.f0)) + 14};
    const F = SR.cornice(el, 230, m, 'Km di corsa per giorno, questa settimana');
    const y = y0.range([F.ih, 0]);
    const x = d3.scaleBand().domain(righe.map((r) => r.giorno)).range([0, F.iw]).padding(0.25);
    SR.griglia(F, y, ticks, SR.f0);
    righe.forEach((r) => {
      F.g.append('text').attr('x', x(r.giorno) + x.bandwidth() / 2).attr('y', F.ih + 17).attr('text-anchor', 'middle').text(r.giorno);
      const v = r.questa; if (!v) return;
      const quote = r.zone_questa, w = Math.min(48, x.bandwidth()), x0 = x(r.giorno) + (x.bandwidth() - w) / 2, id = 'g-' + r.giorno;
      // barra alta quanto i km, divisa per la quota di tempo in ogni zona
      F.svg.append('clipPath').attr('id', id).append('rect').attr('x', x0).attr('width', w).attr('y', y(v)).attr('height', F.ih - y(v)).attr('rx', Math.min(6, w / 3));
      const b = F.g.append('g').attr('class', 'col').append('g').attr('clip-path', `url(#${id})`);
      let base = 0;
      (quote || [1]).forEach((q, i) => {
        if (!q) return;
        b.append('rect').attr('x', x0).attr('width', w).attr('y', y(v * (base + q))).attr('height', y(v * base) - y(v * (base + q))).style('fill', quote ? COL_ZONE[i] : 'var(--cds-chart-reference)');
        base += q;
      });
      F.g.append('text').attr('x', x0 + w / 2).attr('y', y(v) - 4).attr('text-anchor', 'middle').text(SR.f1(v));
    });
    if (!righe.some((r) => r.questa)) F.g.append('text').attr('x', F.iw / 2).attr('y', F.ih / 2).attr('text-anchor', 'middle').text('Ancora nessuna corsa questa settimana');
    const righeTip = (v, quote) => [[v == null ? 'Deve ancora arrivare' : v ? SR.f1(v) + ' km' : 'Nessuna corsa'],
      ...(v && quote ? quote.map((q, i) => ['Z' + (i + 1) + ' ' + Math.round(q * 100) + '%', COL_ZONE[i]]).filter((_, i) => quote[i] >= 0.005).reverse() : v ? [['senza battito']] : [])];
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const [px] = d3.pointer(evt), r = righe[Math.max(0, Math.min(6, Math.floor(px / x.step())))];
        SR.mostra(el, F.tip, evt, r.giorno + ' ' + SR.dataTxt(r.data_questa), righeTip(r.questa, r.zone_questa));
      })
      .on('pointerleave', () => F.tip.attr('hidden', true));
  });

  // obiettivo scelto: mezza di Ginevra a 4:55/km
  dash.draw('obiettivo', (el) => {
    const c = el.dataset.cosa, g = SR.pd(SR.GARA);
    el.textContent = c === 'passo' ? SR.passoTxt(SR.PASSO_OB) : c === 'tempo' ? SR.tempoTxt(SR.PASSO_OB * SR.MEZZA / 1000)
      : 'Domenica ' + g.getUTCDate() + ' ' + ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'][g.getUTCMonth()] + ' ' + g.getUTCFullYear();
  });

  // misure inserite a mano
  document.querySelectorAll('#form-misure').forEach((form) => {
    const d = form.querySelector('input[name="data"]');
    if (d) d.value = new Date().toISOString().slice(0, 10);
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const f = new FormData(form), riga = {data: f.get('data')};
      ['fc_riposo', 'peso', 'vita_cm', 'vo2max_orologio', 'fc_max'].forEach((k) => { const v = f.get(k); if (v !== '' && v != null) riga[k] = Number(v); });
      let ok = !!riga.data && Object.keys(riga).length > 1;
      if (ok) {
        try {
          const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
          await db.doc(`data/users/${await user.id()}/salute/misure/${riga.data}`).set(riga);
        } catch (err) { ok = false; }
      }
      document.querySelectorAll('#misure-ok').forEach((p) => { p.hidden = !ok; });
      document.querySelectorAll('#misure-ko').forEach((p) => { p.hidden = ok; });
      if (ok) ['fc_riposo', 'peso', 'vita_cm', 'vo2max_orologio', 'fc_max'].forEach((k) => { const i = form.querySelector(`input[name="${k}"]`); if (i) i.value = ''; });
    });
  });

  const LIVELLI = {fermo: ['Fermo o quasi', '--color-bad'], ripresa: ['In ripresa', '--color-ok'], costante: ['Costante, volume basso', '--color-warn'], calo: ['In calo', '--color-warn'], base: ['Buona base', '--color-ok'], top: ['Al top', '--color-ok']};
  const livello = () => { const s = dash.data('forma'); return s.status === 'ok' && s.data.length ? s.data[0].stato : null; };
  dash.draw('stato-nome', (el) => { const l = livello(); el.textContent = l ? 'Stato: ' + LIVELLI[l][0] : '—'; });
  dash.draw('stato-dot', (el) => { const l = livello(); el.style.background = l ? `var(${LIVELLI[l][1]})` : 'var(--color-border-line)'; });

  // anno contro anno (solo corsa): km o numero di corse, clic per il dettaglio
  const coloreAnno = (anni, a) => dash.colors[anni.indexOf(a) % dash.colors.length];
  const anniDi = (rows) => [...new Set(rows.map((r) => r.anno))].sort(d3.descending);
  const visibili = (anni) => { if (!SR.anni) SR.anni = new Set(anni.slice(0, 3)); return anni.filter((a) => SR.anni.has(a)); };
  SR.misura = 'km';
  SR.sel = null;
  const fmtMisura = (v) => (SR.misura === 'km' ? SR.f1(v) + ' km' : v + (v === 1 ? ' corsa' : ' corse'));
  document.querySelectorAll('[data-modo]').forEach((b) => b.addEventListener('click', () => {
    SR.modo = b.dataset.modo;
    document.querySelectorAll('[data-modo]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    dash.draw('ch-confronto');
  }));
  document.querySelectorAll('[data-misura]').forEach((b) => b.addEventListener('click', () => {
    SR.misura = b.dataset.misura;
    document.querySelectorAll('[data-misura]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    dash.draw('ch-confronto');
  }));
  const pannello = (aperto) => document.querySelectorAll('#dettaglio-periodo').forEach((p) => { p.style.display = aperto ? '' : 'none'; });
  document.querySelectorAll('#chiudi-dettaglio').forEach((b) => b.addEventListener('click', () => { SR.sel = null; pannello(false); }));
  const scegli = (modo, x) => {
    SR.sel = {modo: modo === 'mese' ? 'mese' : 'settimana', x, anni: [...(SR.anni || [])]};
    pannello(true);
    ['dettaglio-titolo', 'dettaglio-totali', 't-dettaglio'].forEach((n) => dash.draw(n));
    document.querySelectorAll('#dettaglio-periodo').forEach((p) => p.scrollIntoView({block: 'nearest', behavior: 'smooth'}));
  };
  dash.draw('chips-anni', (el) => {
    const s = dash.data('confronto');
    el.replaceChildren();
    if (s.status !== 'ok') return;
    const anni = anniDi(s.data); visibili(anni);
    anni.forEach((a) => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'sr-chip'; b.setAttribute('aria-pressed', String(SR.anni.has(a)));
      const i = document.createElement('i'); i.style.background = coloreAnno(anni, a); b.append(i, document.createTextNode(a));
      b.addEventListener('click', () => { if (SR.anni.has(a)) SR.anni.delete(a); else SR.anni.add(a); dash.draw('chips-anni'); dash.draw('ch-confronto'); });
      el.append(b);
    });
  });
  dash.draw('ch-confronto', (el) => {
    const st = SR.pronto(el, ['confronto']); if (!st) return;
    const tutte = st[0].data, anni = anniDi(tutte), vis = visibili(anni), modo = SR.modo, mis = SR.misura;
    const rows = tutte.filter((r) => r.scala === modo && SR.anni.has(r.anno));
    const perAnno = d3.group(rows, (r) => r.anno);
    const xMax = modo === 'mese' ? 12 : 53;
    const y0 = d3.scaleLinear().domain([0, d3.max(rows, (r) => r[mis]) || (mis === 'km' ? 10 : 3)]).nice();
    const ticks = y0.ticks(5).filter((t) => mis === 'km' || Number.isInteger(t));
    const m = {t: 14, r: 16, b: 28, l: SR.larghezza(ticks.map(SR.f0)) + 14};
    const F = SR.cornice(el, 300, m, (mis === 'km' ? 'Km' : 'Numero') + ' di corse anno contro anno, ' + (modo === 'mese' ? 'per mese' : modo === 'settimana' ? 'per settimana' : 'totale progressivo'));
    const y = y0.range([F.ih, 0]);
    const x = d3.scaleLinear().domain([1, xMax]).range([0, F.iw]);
    SR.griglia(F, y, ticks, SR.f0);
    if (!vis.length) { F.g.append('text').attr('x', F.iw / 2).attr('y', F.ih / 2).attr('text-anchor', 'middle').text('Scegli almeno un anno'); return; }
    const inizioMese = (k) => Math.floor((Date.UTC(2025, k, 1) - Date.UTC(2025, 0, 1)) / 6048e5) + 1;
    const passoEt = F.iw < 420 ? 2 : 1;
    SR.MESI.forEach((nome, k) => {
      if (k % passoEt) return;
      const xv = modo === 'mese' ? k + 1 : inizioMese(k) + 2;
      F.g.append('text').attr('x', x(xv)).attr('y', F.ih + 18).attr('text-anchor', 'middle').text(nome);
    });
    if (SR.sel && (SR.sel.modo === 'mese') === (modo === 'mese')) {
      F.g.append('rect').attr('x', x(SR.sel.x) - 6).attr('width', 12).attr('y', 0).attr('height', F.ih).attr('rx', 3).attr('fill', 'currentColor').attr('opacity', 0.07);
    }
    [...vis].reverse().forEach((a) => {
      const serie = (perAnno.get(a) || []).sort((p, q) => p.x - q.x);
      const corrente = a === anni[0];
      SR.curva(F, serie, (r) => x(r.x), (r) => y(r[mis]), coloreAnno(anni, a), {area: corrente, w: corrente ? 2.5 : 1.75});
      if (modo === 'mese' && serie.length) {
        F.g.append('g').selectAll('circle').data(serie).join('circle').attr('cx', (r) => x(r.x)).attr('cy', (r) => y(r[mis])).attr('r', 3.5)
          .style('fill', coloreAnno(anni, a)).style('stroke', 'var(--color-panel)').attr('stroke-width', 1.5);
      }
      const ult = serie[serie.length - 1];
      if (ult && corrente) F.g.append('circle').attr('cx', x(ult.x)).attr('cy', y(ult[mis])).attr('r', 4.5).style('fill', coloreAnno(anni, a)).style('stroke', 'var(--color-panel)').attr('stroke-width', 2);
    });
    const croce = F.g.append('line').attr('class', 'cross').attr('y1', 0).attr('y2', F.ih).style('display', 'none');
    const xDa = (evt) => Math.max(1, Math.min(xMax, Math.round(x.invert(d3.pointer(evt)[0]))));
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent').style('cursor', 'pointer')
      .on('pointermove', (evt) => {
        const xv = xDa(evt);
        croce.style('display', null).attr('x1', x(xv)).attr('x2', x(xv));
        const titolo = modo === 'mese' ? SR.MESI[xv - 1] : 'Settimana ' + xv + (modo === 'cumulato' ? ' (totale da inizio anno)' : '');
        const righe = vis.map((a) => { const r = (perAnno.get(a) || []).find((p) => p.x === xv); return [a + ': ' + (r ? fmtMisura(r[mis]) : '—'), coloreAnno(anni, a)]; });
        righe.push(['Clicca per vedere le corse']);
        SR.mostra(el, F.tip, evt, titolo, righe);
      })
      .on('pointerleave', () => { croce.style('display', 'none'); F.tip.attr('hidden', true); })
      .on('click', (evt) => { F.tip.attr('hidden', true); scegli(modo, xDa(evt)); dash.draw('ch-confronto'); });
  });

  // dettaglio del periodo scelto nel grafico
  const nelPeriodo = (r) => SR.sel && SR.sel.anni.includes(r.anno) && (SR.sel.modo === 'mese' ? r.mese === SR.sel.x : r.sett === SR.sel.x);
  const periodoTxt = () => {
    if (!SR.sel) return '';
    if (SR.sel.modo === 'mese') return ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'][SR.sel.x - 1];
    const da = new Date(Date.UTC(2025, 0, 1 + (SR.sel.x - 1) * 7)), a = new Date(Date.UTC(2025, 0, 7 + (SR.sel.x - 1) * 7));
    return 'Settimana ' + SR.sel.x + ' (' + da.getUTCDate() + ' ' + SR.MESI[da.getUTCMonth()] + ' – ' + a.getUTCDate() + ' ' + SR.MESI[a.getUTCMonth()] + ')';
  };
  dash.draw('dettaglio-titolo', (el) => { el.textContent = SR.sel ? periodoTxt() + ' · ' + [...SR.sel.anni].sort(d3.descending).join(', ') : '—'; });
  dash.draw('dettaglio-totali', (el) => {
    const s = dash.data('corse_tab');
    if (!SR.sel || s.status !== 'ok') { el.textContent = '—'; return; }
    const v = s.data.filter(nelPeriodo);
    el.textContent = v.length ? v.length + (v.length === 1 ? ' corsa, ' : ' corse, ') + SR.f1(d3.sum(v, (r) => r.km)) + ' km in totale' : 'Nessuna corsa in questo periodo negli anni scelti.';
  });

  // cuore
  dash.draw('ch-cuore', (el) => {
    const st = SR.pronto(el, ['cuore_corse', 'cuore']); if (!st) return;
    const pts = st[0].data, top = st[1].data[0];
    if (!pts.length || !top) { el.replaceChildren(); return; }
    const tx = (r) => SR.pd(r.data);
    const y0 = d3.scaleLinear().domain(d3.extent(pts, (r) => r.ef)).nice();
    const ticks = y0.ticks(4);
    const m = {t: 14, r: 40, b: 28, l: SR.larghezza(ticks.map(SR.f2)) + 14};
    const F = SR.cornice(el, 240, m, 'Efficienza del cuore per corsa e media di 4 corse');
    const y = y0.range([F.ih, 0]);
    const x = d3.scaleUtc().domain(d3.extent(pts, tx)).range([0, F.iw]);
    SR.griglia(F, y, ticks, SR.f2);
    d3.utcYear.range(d3.utcYear.ceil(x.domain()[0]), x.domain()[1]).forEach((d) => F.g.append('text').attr('x', x(d)).attr('y', F.ih + 18).attr('text-anchor', 'middle').text(d.getUTCFullYear()));
    F.g.append('line').attr('class', 'ref').attr('x1', 0).attr('x2', F.iw).attr('y1', y(top.top_ef)).attr('y2', y(top.top_ef));
    F.g.append('text').attr('x', F.iw + 4).attr('y', y(top.top_ef)).attr('dy', '0.32em').text('top');
    const dots = F.g.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(tx(r))).attr('cy', (r) => y(r.ef)).attr('r', 3)
      .style('fill', 'var(--cds-chart-muted)');
    // la linea si interrompe sulle pause di oltre 4 settimane
    const conM = pts.filter((r) => r.media4 != null);
    const segm = []; conM.forEach((r, i) => { if (!i || (SR.pd(r.data) - SR.pd(conM[i - 1].data)) / 864e5 >= 28) segm.push([]); segm[segm.length - 1].push(r); });
    segm.forEach((s) => SR.curva(F, s, (r) => x(tx(r)), (r) => y(r.media4), dash.colors[0]));
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const [px] = d3.pointer(evt); const d = d3.least(pts, (p) => Math.abs(x(tx(p)) - px));
        dots.attr('r', (p) => (p === d ? 5 : 3));
        SR.mostra(el, F.tip, evt, SR.dataTxt(d.data), [['Efficienza ' + SR.f2(d.ef) + (d.media4 != null ? ' · media 4 corse ' + SR.f2(d.media4) : '')], [SR.f1(d.km) + ' km a ' + d.passo_txt + '/km · ' + d.fc + ' bpm']]);
      })
      .on('pointerleave', () => { dots.attr('r', 3); F.tip.attr('hidden', true); });
  });

  // peso: pesate, media di 30 giorni, obiettivo (se c'è) alla gara
  dash.draw('p', cella('peso_kpi'));
  const pesoOb = () => { const s = dash.data('obiettivi'); return s.status === 'ok' && s.data.length ? +s.data[0].peso_kg || null : null; };
  dash.draw('se-obiettivo', (el) => { el.hidden = pesoOb() == null; });
  SR.pesoVista = 'tutto';
  document.querySelectorAll('[data-peso-vista]').forEach((b) => b.addEventListener('click', () => {
    SR.pesoVista = b.dataset.pesoVista;
    document.querySelectorAll('[data-peso-vista]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    dash.draw('ch-peso'); dash.draw('ch-sport-peso');
  }));
  dash.draw('ch-peso', (el) => {
    const st = SR.pronto(el, ['peso_giorni', 'peso_kpi']); if (!st) return;
    const tutti = st[0].data, ob = pesoOb();
    if (!tutti.length) { el.replaceChildren(); el.textContent = 'Nessuna pesata ancora.'; return; }
    const fine = SR.pd(SR.GARA), da = SR.pesoVista === 'tutto' ? SR.pd(tutti[0].data) : new Date(Date.UTC(fine.getUTCFullYear() - 2, fine.getUTCMonth(), 1));
    const pts = tutti.filter((r) => SR.pd(r.data) >= da);
    const y0 = d3.scaleLinear().domain([d3.min([ob, d3.min(pts, (r) => r.kg)]) - 1, d3.max(pts, (r) => r.kg) + 1]).nice();
    const ticks = y0.ticks(5);
    const m = {t: 14, r: 84, b: 28, l: SR.larghezza(ticks.map(SR.f0)) + 14};
    const F = SR.cornice(el, 280, m, 'Peso nel tempo con media di 30 giorni');
    const y = y0.range([F.ih, 0]), x = d3.scaleUtc().domain([da, fine]).range([0, F.iw]), tx = (r) => SR.pd(r.data);
    SR.griglia(F, y, ticks, SR.f0);
    const anni = d3.utcYear.range(d3.utcYear.ceil(da), fine);
    (anni.length >= 2 ? anni : d3.utcMonth.range(d3.utcMonth.ceil(da), fine, 3)).forEach((d) => F.g.append('text').attr('x', x(d)).attr('y', F.ih + 18).attr('text-anchor', 'middle')
      .text(anni.length >= 2 ? d.getUTCFullYear() : SR.MESI[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2)));
    const u = tutti[tutti.length - 1];
    if (ob != null) {
      // obiettivo
      F.g.append('line').attr('class', 'ref').attr('x1', 0).attr('x2', F.iw).attr('y1', y(ob)).attr('y2', y(ob));
      F.g.append('text').attr('x', F.iw + 10).attr('y', y(ob)).attr('dy', '0.32em').text('obiettivo ' + ob);
      // percorso verso l'obiettivo, dall'ultima pesata al giorno della gara
      F.g.append('line').attr('x1', x(tx(u))).attr('y1', y(u.kg)).attr('x2', x(fine)).attr('y2', y(ob))
        .style('stroke', dash.colors[3]).attr('stroke-width', 2).attr('stroke-dasharray', '2 5').attr('stroke-linecap', 'round');
      F.g.append('circle').attr('cx', x(fine)).attr('cy', y(ob)).attr('r', 5).style('fill', dash.colors[3]);
      F.g.append('text').attr('x', x(fine)).attr('y', y(ob) - 12).attr('text-anchor', 'middle').text('Ginevra');
    }
    // media di 30 giorni, interrotta sulle pause di oltre 60 giorni
    const segm = []; pts.forEach((r, i) => { if (!i || (tx(r) - tx(pts[i - 1])) / 864e5 > 60) segm.push([]); segm[segm.length - 1].push(r); });
    segm.forEach((sg) => SR.curva(F, sg, (r) => x(tx(r)), (r) => y(r.media30), dash.colors[1]));
    const dots = F.g.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(tx(r))).attr('cy', (r) => y(r.kg)).attr('r', 3.5)
      .style('fill', dash.colors[1]).style('stroke', 'var(--color-panel)').attr('stroke-width', 1.5);
    F.g.append('text').attr('x', x(tx(u)) + 8).attr('y', y(u.kg)).attr('dy', '0.32em').style('fill', 'var(--color-fg)').text(SR.f1(u.kg) + ' kg');
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const [px] = d3.pointer(evt); const d = d3.least(pts, (p) => Math.abs(x(tx(p)) - px));
        dots.attr('r', (p) => (p === d ? 6 : 3.5));
        SR.mostra(el, F.tip, evt, SR.dataTxt(d.data) + (d.ora ? ' · ' + d.ora : ''), [['Peso ' + SR.f1(d.kg) + ' kg', dash.colors[1]], ['Media 30 giorni ' + SR.f1(d.media30) + ' kg'],
          [d.diff == null ? 'Prima pesata' : (d.diff > 0 ? '+' : '') + SR.f1(d.diff) + ' kg dalla pesata prima'], [ob != null && d.kg > ob ? SR.f1(d.kg - ob) + ' kg sopra l\'obiettivo' : '']].filter((r) => r[0]));
      })
      .on('pointerleave', () => { dots.attr('r', 3.5); F.tip.attr('hidden', true); });
  });

  // tabelle
  const tabella = (el, righe, celle, chiave) => {
    el.replaceChildren();
    righe.forEach((r) => {
      const tr = document.createElement('tr');
      if (chiave) tr.dataset.key = encodeURIComponent(r[chiave]);
      celle.forEach(([f, cls]) => { const td = document.createElement('td'); if (cls) td.className = cls; const v = f(r, td); if (v != null) td.textContent = v; tr.append(td); });
      el.append(tr);
    });
  };
  const nn = (v, f) => (v == null ? '—' : f(v));
  const vuota = (el, testo) => { el.replaceChildren(); const tr = document.createElement('tr'), td = document.createElement('td'); td.colSpan = 5; td.className = 'muted'; td.textContent = testo; tr.append(td); el.append(tr); };

  // giro vita: punti delle misure con linea, senza asse a zero (conta la variazione)
  dash.draw('v', cella('vita_kpi'));
  dash.draw('ch-vita', (el) => {
    const s = dash.data('vita_kpi'); if (s.status !== 'ok') return;
    el.classList.remove('dash-skeleton');
    const pts = s.data.length ? s.data[0].serie : [];
    if (pts.length < 2) { el.replaceChildren(); const p = document.createElement('p'); p.className = 'sr-cap'; p.textContent = pts.length ? 'Serve almeno una seconda misura per il grafico.' : 'Nessuna misura del giro vita ancora.'; el.append(p); el.style.minHeight = '0'; return; }
    el.style.minHeight = '';
    const y0 = d3.scaleLinear().domain([d3.min(pts, (r) => r.cm) - 2, d3.max(pts, (r) => r.cm) + 2]).nice(), ticks = y0.ticks(4);
    const m = {t: 12, r: 16, b: 28, l: SR.larghezza(ticks.map(SR.f0)) + 14};
    const F = SR.cornice(el, 200, m, 'Giro vita nel tempo');
    const y = y0.range([F.ih, 0]), tx = (r) => SR.pd(r.data), x = d3.scaleUtc().domain(d3.extent(pts, tx)).range([0, F.iw]);
    SR.griglia(F, y, ticks, SR.f0);
    x.ticks(4).forEach((d) => F.g.append('text').attr('x', x(d)).attr('y', F.ih + 18).attr('text-anchor', 'middle').text(SR.MESI[d.getUTCMonth()] + ' ' + String(d.getUTCFullYear()).slice(2)));
    SR.curva(F, pts, (r) => x(tx(r)), (r) => y(r.cm), dash.colors[4]);
    const dots = F.g.append('g').selectAll('circle').data(pts).join('circle').attr('cx', (r) => x(tx(r))).attr('cy', (r) => y(r.cm)).attr('r', 4)
      .style('fill', dash.colors[4]).style('stroke', 'var(--color-panel)').attr('stroke-width', 1.5);
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const [px] = d3.pointer(evt); const d = d3.least(pts, (p) => Math.abs(x(tx(p)) - px));
        dots.attr('r', (p) => (p === d ? 6 : 4));
        SR.mostra(el, F.tip, evt, SR.dataTxt(d.data), [['Giro vita ' + SR.f1(d.cm) + ' cm', dash.colors[4]], [d.kg != null ? 'Peso quel giorno ' + SR.f1(d.kg) + ' kg' : 'Nessuna pesata vicina']]);
      })
      .on('pointerleave', () => { dots.attr('r', 4); F.tip.attr('hidden', true); });
  });

  // allenamento e peso: ore di sport al mese (barre) e peso medio del mese (linea), stessi mesi, due pannelli
  dash.draw('pl', cella('peso_legami'));
  dash.draw('pc', cella('peso_corse'));
  dash.draw('ch-sport-peso', (el) => {
    const st = SR.pronto(el, ['peso_sport_mesi']); if (!st) return;
    let mesi = st[0].data;
    if (!mesi.length) { el.replaceChildren(); return; }
    if (SR.pesoVista !== 'tutto') mesi = mesi.slice(-24);
    const conKg = mesi.filter((r) => r.kg != null);
    const yo0 = d3.scaleLinear().domain([0, d3.max(mesi, (r) => r.ore) || 1]).nice(), to = yo0.ticks(3);
    const yk0 = d3.scaleLinear().domain(conKg.length ? [d3.min(conKg, (r) => r.kg) - 1, d3.max(conKg, (r) => r.kg) + 1] : [80, 100]).nice(), tk = yk0.ticks(3);
    const m = {t: 22, r: 12, b: 26, l: SR.larghezza([...to, ...tk].map(SR.f0)) + 14};
    const F = SR.cornice(el, 330, m, 'Ore di sport per mese e peso medio del mese');
    const gap = 34, hTop = (F.ih - gap) * 0.55, hBot = F.ih - gap - hTop;
    const x = d3.scaleBand().domain(mesi.map((r) => r.mese)).range([0, F.iw]).padding(0.25);
    const yo = yo0.range([hTop, 0]), yk = yk0.range([hTop + gap + hBot, hTop + gap]);
    // pannello alto: ore
    F.g.append('text').attr('x', 0).attr('y', -8).style('fill', 'var(--color-fg)').text('Ore di sport al mese (tutti gli sport)');
    to.forEach((t) => { F.g.append('line').attr('x1', 0).attr('x2', F.iw).attr('y1', yo(t)).attr('y2', yo(t)).attr('stroke-dasharray', '4 4').style('stroke', F.riga); F.g.append('text').attr('x', -8).attr('y', yo(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(SR.f0(t)); });
    const barre = F.g.append('g').attr('class', 'col').selectAll('rect').data(mesi).join('rect').attr('x', (r) => x(r.mese)).attr('width', x.bandwidth())
      .attr('y', (r) => yo(r.ore)).attr('height', (r) => Math.max(0, hTop - yo(r.ore))).attr('rx', Math.min(3, x.bandwidth() / 2)).style('fill', dash.colors[0]);
    // pannello basso: peso
    F.g.append('text').attr('x', 0).attr('y', hTop + gap - 10).style('fill', 'var(--color-fg)').text('Peso medio del mese (kg)');
    tk.forEach((t) => { F.g.append('line').attr('x1', 0).attr('x2', F.iw).attr('y1', yk(t)).attr('y2', yk(t)).attr('stroke-dasharray', '4 4').style('stroke', F.riga); F.g.append('text').attr('x', -8).attr('y', yk(t)).attr('dy', '0.32em').attr('text-anchor', 'end').text(SR.f0(t)); });
    const cx = (r) => x(r.mese) + x.bandwidth() / 2;
    const ob = pesoOb();
    if (ob != null && yk0.domain()[0] <= ob) F.g.append('line').attr('class', 'ref').attr('x1', 0).attr('x2', F.iw).attr('y1', yk(ob)).attr('y2', yk(ob));
    SR.curva(F, mesi, cx, (r) => yk(r.kg), dash.colors[1], {def: (r) => r.kg != null, alto: hTop + gap});
    const punti = F.g.append('g').selectAll('circle').data(conKg).join('circle').attr('cx', cx).attr('cy', (r) => yk(r.kg)).attr('r', 3.5)
      .style('fill', dash.colors[1]).style('stroke', 'var(--color-panel)').attr('stroke-width', 1.5);
    // anni sotto
    mesi.forEach((r) => { if (r.mese.endsWith('-01')) F.g.append('text').attr('x', cx(r)).attr('y', F.ih + 18).attr('text-anchor', 'middle').text(r.mese.slice(0, 4)); });
    const hl = F.g.append('rect').attr('fill', 'currentColor').attr('opacity', 0.06).attr('y', 0).attr('height', F.ih).style('display', 'none');
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const [px] = d3.pointer(evt), i = Math.max(0, Math.min(mesi.length - 1, Math.floor(px / x.step()))), r = mesi[i];
        hl.style('display', null).attr('x', x(r.mese) - (x.step() - x.bandwidth()) / 2).attr('width', x.step());
        SR.mostra(el, F.tip, evt, SR.meseTxt(r.mese), [['Sport: ' + SR.f1(r.ore) + ' ore', dash.colors[0]], ['Corsa: ' + SR.f1(r.km) + ' km'], [r.kg == null ? 'Nessuna pesata' : 'Peso medio ' + SR.f1(r.kg) + ' kg', dash.colors[1]]]);
      })
      .on('pointerleave', () => { hl.style('display', 'none'); F.tip.attr('hidden', true); });
  });

  // peso ed efficienza: un punto per corsa, ultimi 12 mesi in evidenza
  dash.draw('ch-peso-ef', (el) => {
    const st = SR.pronto(el, ['peso_corse']); if (!st) return;
    const pts = st[0].data;
    if (pts.length < 5) { el.replaceChildren(); const p = document.createElement('p'); p.className = 'sr-cap'; p.textContent = 'Servono almeno 5 corse con una pesata vicina.'; el.append(p); return; }
    const recente = (r) => (Date.now() - SR.pd(r.data)) / 864e5 <= 365;
    const x0 = d3.scaleLinear().domain(d3.extent(pts, (r) => r.kg)).nice(), y0 = d3.scaleLinear().domain(d3.extent(pts, (r) => r.ef)).nice();
    const ty = y0.ticks(4), tx = x0.ticks(5);
    const m = {t: 12, r: 14, b: 34, l: SR.larghezza(ty.map(SR.f2)) + 14};
    const F = SR.cornice(el, 260, m, 'Efficienza del cuore di ogni corsa rispetto al peso di quel periodo');
    const x = x0.range([0, F.iw]), y = y0.range([F.ih, 0]);
    SR.griglia(F, y, ty, SR.f2);
    tx.forEach((t) => F.g.append('text').attr('x', x(t)).attr('y', F.ih + 18).attr('text-anchor', 'middle').text(SR.f0(t)));
    F.g.append('text').attr('x', F.iw).attr('y', F.ih + 31).attr('text-anchor', 'end').text('peso (kg)');
    const a = pts[0].a, b = pts[0].b;
    if (a != null) F.g.append('line').attr('class', 'ref').attr('x1', 0).attr('x2', F.iw).attr('y1', y(a + b * x0.domain()[0])).attr('y2', y(a + b * x0.domain()[1]));
    const ordinati = [...pts].sort((p, q) => recente(p) - recente(q));
    const dots = F.g.append('g').selectAll('circle').data(ordinati).join('circle').attr('cx', (r) => x(r.kg)).attr('cy', (r) => y(r.ef)).attr('r', 4.5)
      .style('fill', (r) => (recente(r) ? dash.colors[0] : 'var(--cds-chart-muted)')).style('stroke', 'var(--color-panel)').attr('stroke-width', 1.5);
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const [px, py] = d3.pointer(evt); const d = d3.least(pts, (p) => (x(p.kg) - px) ** 2 + (y(p.ef) - py) ** 2);
        dots.attr('r', (p) => (p === d ? 7 : 4.5));
        SR.mostra(el, F.tip, evt, SR.dataTxt(d.data), [['Peso ' + SR.f1(d.kg) + ' kg'], ['Efficienza ' + SR.f2(d.ef), recente(d) ? dash.colors[0] : null], [SR.f1(d.km) + ' km a ' + d.passo_txt + '/km · ' + d.fc + ' bpm']]);
      })
      .on('pointerleave', () => { dots.attr('r', 4.5); F.tip.attr('hidden', true); });
  });

  // previsione: colore secondo se arrivi in tempo
  dash.draw('prev-stato', (el) => {
    const s = dash.data('peso_kpi'); if (s.status !== 'ok' || !s.data.length) return;
    const st = s.data[0].prev_stato; el.style.color = st === 'ok' ? 'var(--color-ok)' : st === 'tardi' ? 'var(--color-warn)' : 'var(--color-bad)';
  });

  dash.draw('t-peso', (el) => {
    const s = dash.data('peso_giorni'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    if (!s.data.length) { vuota(el, 'Nessuna pesata ancora.'); return; }
    tabella(el, s.data.slice(-8).reverse(), [[(r) => SR.dataTxt(r.data), 'd'], [(r) => r.ora || '—', 'n'], [(r) => SR.f1(r.kg), 'n'],
      [(r, td) => { if (r.diff != null && Math.abs(r.diff) >= 0.3) td.className += r.diff < 0 ? ' pos' : ' neg'; return r.diff == null ? '—' : (r.diff > 0 ? '+' : '') + SR.f1(r.diff); }, 'n'],
      [(r) => SR.f1(r.media30), 'n'], [(r) => nn(r.bmi, SR.f1), 'n']], 'data');
  });
  dash.draw('t-segnalazioni', (el) => {
    const s = dash.data('segnalazioni'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    if (!s.data.length) { vuota(el, 'Nessuna attività da controllare.'); return; }
    tabella(el, s.data, [
      [(r, td) => { const sp = document.createElement('span'); sp.className = 'sev'; const d = document.createElement('span'); d.className = 'sr-dot';
        d.style.background = r.livello === 'Attenzione' ? 'var(--color-warn)' : 'var(--color-border-line)'; sp.append(d, document.createTextNode(r.livello)); td.append(sp); return null; }],
      [(r) => SR.dataTxt(r.data), 'd'], [(r) => r.nome], [(r) => r.problema], [(r) => r.dettaglio, 'muted']], 'chiave');
  });
  dash.draw('t-ritmi', (el) => {
    const s = dash.data('ritmi'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    tabella(el, s.data, [[(r) => r.zona], [(r) => r.oggi, 'n'], [(r) => r.obiettivo, 'n'], [(r) => r.uso, 'muted']]);
  });
  // piano: di solito le 2 settimane prima e le 5 dopo, con il pulsante tutte le 21
  SR.pianoTutto = false;
  document.querySelectorAll('#piano-tutto').forEach((b) => b.addEventListener('click', () => {
    SR.pianoTutto = !SR.pianoTutto; b.textContent = SR.pianoTutto ? 'Mostra solo le settimane vicine' : 'Mostra tutte le 21 settimane'; dash.draw('t-piano');
  }));
  dash.draw('t-piano', (el) => {
    const s = dash.data('piano'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    const i = s.data.findIndex((r) => r.stato === 'ora'), c = i < 0 ? 0 : i, v = SR.pianoTutto ? s.data : s.data.slice(Math.max(0, c - 2), c + 6);
    tabella(el, v, [[(r) => String(r.n), 'd'], [(r) => SR.dataTxt(r.settimana).replace(/ \d{4}$/, ''), 'd'], [(r) => r.fase],
      [(r, td) => { if (r.km !== r.km_base) td.title = 'Piano iniziale: ' + r.km_base + ' km'; return SR.f0(r.km) + (r.km !== r.km_base ? ' (' + r.km_base + ')' : ''); }, 'n'],
      [(r) => String(r.uscite), 'n'], [(r) => SR.f1(r.lungo).replace(',0', ''), 'n'], [(r) => r.chiave], [(r) => (r.fatto == null ? '' : SR.f1(r.fatto)), 'n'],
      [(r, td) => { if (r.esito_tipo === 'ok') td.className = 'pos'; else if (['piu', 'meno', 'intensa'].includes(r.esito_tipo)) td.className = 'avviso'; return r.esito || ''; }]], 'settimana');
    el.querySelectorAll('tr').forEach((tr, k) => { tr.className = v[k].stato; });
  });
  dash.draw('piano-dot', (el) => { const s = dash.data('piano_info'), l = s.status === 'ok' && s.data.length ? s.data[0][el.dataset.stato] : '';
    if (el.classList.contains('sr-stat')) { el.dataset.livello = l || ''; return; }
    el.style.background = l ? `var(--color-${l})` : 'var(--color-border-line)'; el.title = {ok: 'Bene', warn: 'Attenzione', bad: 'Da correggere'}[l] || 'Presto per dirlo'; });
  dash.draw('n-segnalazioni', (el) => { const s = dash.data('segnalazioni'); if (s.status === 'ok') el.textContent = s.data.length + ' segnalazioni' + (s.data.length ? ', ultima il ' + SR.dataTxt(s.data[0].data) : ''); });
  dash.draw('t-misure', (el) => {
    const s = dash.data('misure'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    if (!s.data.length) { vuota(el, 'Nessuna misura ancora.'); return; }
    const righe = [...s.data].sort((a, b) => d3.descending(a.data, b.data));
    tabella(el, righe, [[(r) => SR.dataTxt(r.data), 'd'], [(r) => nn(r.fc_riposo, SR.f0), 'n'], [(r) => nn(r.peso, SR.f1), 'n'], [(r) => nn(r.vita_cm, SR.f1), 'n'], [(r) => nn(r.vo2max_orologio, SR.f1), 'n'], [(r) => nn(r.fc_max, SR.f0), 'n']], 'id');
  });
  const segno = (v) => (v == null ? '—' : (v > 0 ? '+' : '') + v + '%');
  const colore = (td, v, soglia) => { if (v != null && Math.abs(v) >= soglia) td.className += v > 0 ? ' pos' : ' neg'; };
  dash.draw('t-cuore-ultime', (el) => {
    const s = dash.data('cuore_ultime'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    if (!s.data.length) { vuota(el, 'Servono almeno 6 corse con cardio.'); return; }
    const pc = (v) => (v == null ? '—' : v + '%');
    tabella(el, s.data, [[(r) => SR.dataTxt(r.data), 'd'], [(r) => SR.f1(r.km), 'n'], [(r) => r.passo_txt, 'n'], [(r) => nn(r.fc_media, SR.f0), 'n'],
      [(r) => SR.f2(r.ef), 'n'], [(r, td) => { colore(td, r.vs_atteso, r.con_riprese ? 6 : 3); return segno(r.vs_atteso); }, 'n'],
      [(r) => pc(r.z2_pct), 'n'], [(r) => pc(r.z3_pct), 'n'], [(r) => pc(r.z4_pct), 'n'],
      [(r, td) => { if (r.recupero) td.className += r.recupero === 'ok' ? ' pos' : ' neg'; return r.riposo_g == null ? '—' : r.riposo_g + ' g' + (r.recupero === 'ok' ? ' ✓' : r.recupero ? ' !' : ''); }, 'n'],
      [(r) => r.recupero_dopo_h + ' h', 'n'], [(r) => r.commento, 'c']], 'id');
  });
  dash.draw('t-dettaglio', (el) => {
    const s = dash.data('corse_tab'); if (s.status !== 'ok' || !SR.sel) { el.replaceChildren(); return; }
    const v = s.data.filter(nelPeriodo);
    if (!v.length) { el.replaceChildren(); return; }
    tabella(el, v, [[(r) => SR.dataTxt(r.data), 'd'], [(r) => r.nome], [(r) => SR.f2(r.km), 'n'], [(r) => r.tempo_txt, 'n'], [(r) => r.passo_txt, 'n'],
      [(r) => nn(r.fc_media, SR.f0), 'n'], [(r) => nn(r.fc_max, SR.f0), 'n'], [(r) => nn(r.dislivello_m, SR.f0), 'n'], [(r) => nn(r.cadenza_spm, SR.f0), 'n'], [(r) => nn(r.soste_min, SR.f0), 'n']], 'id');
  });
  dash.draw('t-record', (el) => {
    const s = dash.data('record'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    tabella(el, s.data, [[(r) => r.voce], [(r) => r.valore], [(r) => r.quando, 'd'], [(r) => r.dettaglio || '', 'muted']]);
  });
  dash.draw('t-mesi', (el) => {
    const s = dash.data('mesi'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    tabella(el, s.data.slice(-12).reverse(), [[(r) => SR.meseTxt(r.mese)], [(r) => SR.f1(r.km), 'n'], [(r) => String(r.corse), 'n'], [(r) => r.passo_txt || '—', 'n'], [(r) => nn(r.fc, SR.f0), 'n']], 'mese');
  });
  dash.draw('t-ultime', (el) => {
    const s = dash.data('ultime'); if (s.status !== 'ok') { el.replaceChildren(); return; }
    tabella(el, s.data, [[(r) => SR.dataTxt(r.data), 'd'], [(r) => SR.f1(r.km), 'n'], [(r) => r.passo_txt, 'n'], [(r) => nn(r.fc_media, SR.f0), 'n'], [(r) => nn(r.cadenza_spm, SR.f0), 'n']], 'id');
  });
})();
