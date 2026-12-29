// Grafici dell'apertura, calendario delle attività e piano disegnato.
(function () {
  const SR = window.SR, C = {corsa: dash.colors[0], viola: '#7f8cff', verde: '#3ddc97'};
  const uno = (id) => { const s = dash.data(id); return s.status === 'ok' && s.data.length ? s.data[0] : null; };
  const giorno = (k) => { const d = SR.pd(k); return d.getUTCDate() + ' ' + SR.MESI[d.getUTCMonth()]; };
  let n = 0;

  // da dove vieni e dove devi arrivare: km a settimana corsi e previsti fino alla gara
  dash.draw('ch-viaggio', (el) => {
    const st = SR.pronto(el, ['settimane', 'piano']); if (!st) return;
    const stretto = el.clientWidth < 560, piano = st[1].data, ora = piano.find((p) => p.stato === 'ora');
    const fatte = st[0].data.slice(stretto ? -13 : -27, -1), prossime = piano.filter((p) => p.stato !== 'passata');
    if (!fatte.length) { el.replaceChildren(); return; }
    const ult = fatte[fatte.length - 1], fut = [{settimana: ult.settimana, km: ult.km}, ...prossime];
    const tutte = [...fatte.map((w) => ({...w, tipo: 'fatta'})), ...prossime.map((p) => ({...p, tipo: 'piano'}))];
    const y0 = d3.scaleLinear().domain([0, d3.max(tutte, (r) => r.km) || 10]).nice(), ticks = y0.ticks(4);
    const F = SR.cornice(el, stretto ? 220 : 270, {t: 26, r: 18, b: 28, l: SR.larghezza(ticks.map(SR.f0)) + 14}, 'Km di corsa a settimana, corsi e previsti fino alla mezza di Ginevra');
    const y = y0.range([F.ih, 0]), tx = (r) => SR.pd(r.settimana), x = d3.scaleUtc().domain([tx(tutte[0]), tx(tutte[tutte.length - 1])]).range([0, F.iw]);
    SR.griglia(F, y, ticks, SR.f0);
    const mesi = d3.utcMonth.range(d3.utcMonth.ceil(x.domain()[0]), x.domain()[1]), passo = Math.ceil(mesi.length / Math.max(1, Math.floor(F.iw / 52)));
    mesi.forEach((d, i) => { if (i % passo === 0) F.g.append('text').attr('x', x(d)).attr('y', F.ih + 20).attr('text-anchor', 'middle').text(SR.MESI[d.getUTCMonth()]); });
    const gr = F.svg.append('linearGradient').attr('id', 'viaggio' + (++n)).attr('gradientUnits', 'userSpaceOnUse').attr('x1', 0).attr('x2', x(tx(ult))).attr('y1', 0).attr('y2', 0);
    gr.append('stop').attr('offset', 0).style('stop-color', C.viola); gr.append('stop').attr('offset', 1).style('stop-color', C.corsa);
    if (prossime.length) {
      SR.curva(F, fut, (r) => x(tx(r)), (r) => y(r.km), C.verde, {w: 2}).attr('stroke-dasharray', '2 7');
      const g = prossime[prossime.length - 1];
      F.g.append('circle').attr('cx', x(tx(g))).attr('cy', y(g.km)).attr('r', 6).style('fill', C.verde).style('stroke', 'var(--color-panel)').attr('stroke-width', 2);
      F.g.append('text').attr('x', x(tx(g)) + 8).attr('y', -10).attr('text-anchor', 'end').attr('class', 'forte').text('Ginevra');
    }
    SR.curva(F, fatte, (r) => x(tx(r)), (r) => y(r.km), C.corsa, {w: 3}).style('stroke', `url(#viaggio${n})`);
    if (ora) {
      const cx = x(tx(ora)), cy = y(ora.km);
      F.g.append('line').attr('x1', cx).attr('x2', cx).attr('y1', 0).attr('y2', F.ih).attr('class', 'cross');
      F.g.append('text').attr('x', cx).attr('y', -10).attr('text-anchor', 'middle').attr('class', 'forte').text('adesso');
      F.g.append('circle').attr('class', 'polso').attr('cx', cx).attr('cy', cy).attr('r', 5).style('fill', C.corsa);
      F.g.append('circle').attr('cx', cx).attr('cy', cy).attr('r', 5).style('fill', '#fff');
    }
    const punto = F.g.append('circle').attr('r', 5).style('fill', '#fff').style('display', 'none');
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const [px] = d3.pointer(evt), r = d3.least(tutte, (p) => Math.abs(x(tx(p)) - px));
        punto.style('display', null).attr('cx', x(tx(r))).attr('cy', y(r.km));
        SR.mostra(el, F.tip, evt, 'Settimana dal ' + SR.dataTxt(r.settimana), r.tipo === 'fatta' ? [['Km corsi: ' + SR.f1(r.km), C.corsa], ['Corse: ' + r.uscite, C.viola]]
          : [['Km previsti: ' + SR.f0(r.km), C.verde], ...(r.stato === 'ora' ? [['Già corsi: ' + SR.f1(r.fatto), C.corsa]] : []), [r.fase + ' · ' + r.uscite + ' corse' + (r.altro_sport ? ' + ' + r.altro_sport : '')]]);
      })
      .on('pointerleave', () => { punto.style('display', 'none'); F.tip.attr('hidden', true); });
  });

  // tre anelli: km, corse, parte facile
  dash.draw('ch-anelli', (el) => {
    const st = SR.pronto(el, ['piano', 'zone_tutti']); if (!st) return;
    const p = st[0].data.find((r) => r.stato === 'ora'), z = p && st[1].data.find((r) => r.settimana === p.settimana);
    if (!p) { el.replaceChildren(); return; }
    const tot = z ? z.z1 + z.z2 + z.z3 + z.z4 + z.z5 : 0, facile = tot ? (z.z1 + z.z2 + z.z3) / tot : null;
    const voci = [{n: 'Km', v: p.fatto / p.km, t: SR.f1(p.fatto) + ' / ' + p.km, c: C.corsa}, {n: 'Corse', v: p.corse_fatte / p.uscite, t: p.corse_fatte + ' / ' + p.uscite, c: C.viola},
      {n: 'Facile, tutti gli sport', v: facile == null ? 0 : facile / 0.75, t: facile == null ? '—' : Math.round(facile * 100) + '% / 75%', c: C.verde}];
    el.replaceChildren();
    const L = 190, svg = d3.select(el).append('svg').attr('viewBox', `0 0 ${L} ${L}`).attr('width', L).attr('height', L).attr('role', 'img').attr('aria-label', voci.map((v) => v.n + ' ' + v.t).join(', '));
    const g = svg.append('g').attr('transform', `rotate(-90 ${L / 2} ${L / 2})`);
    voci.forEach((v, i) => {
      const r = 86 - i * 18, giro = 2 * Math.PI * r, q = Math.min(1, v.v);
      const c = (op) => g.append('circle').attr('cx', L / 2).attr('cy', L / 2).attr('r', r).attr('fill', 'none').attr('stroke-width', 13).style('stroke', v.c).style('stroke-opacity', op);
      c(0.14);
      if (q > 0) c(1).attr('class', 'anello').attr('stroke-linecap', 'round').attr('stroke-dasharray', `${q * giro} ${giro}`).style('--giro', q * giro);
    });
    svg.append('text').attr('x', L / 2).attr('y', L / 2 + 1).attr('text-anchor', 'middle').attr('class', 'centro').text(Math.round(p.fatto / p.km * 100) + '%');
    svg.append('text').attr('x', L / 2).attr('y', L / 2 + 17).attr('text-anchor', 'middle').text('dei km');
    const leg = d3.select(el).append('div').attr('class', 'sr-anelli-l');
    voci.forEach((v) => { const d = leg.append('div'); d.append('span').call((s) => { s.append('i').style('background', v.c); s.append('span').text(v.n); }); d.append('b').text(v.t); });
  });

  // mini grafici nelle schede dei numeri
  const SPARK = {
    sport: () => dash.data('sport_settimane').data.slice(-12).map((r) => r.totale_min),
    mezza: () => (uno('stima')?.storia || []).map((r) => -r.mezza), vo2: () => (uno('stima')?.storia || []).map((r) => r.vo2max),
    cuore: () => dash.data('cuore_corse').data.filter((r) => r.media4 != null).slice(-30).map((r) => r.media4),
    riposo: () => dash.data('misure').data.filter((m) => +m.fc_riposo).sort((a, b) => d3.ascending(a.data, b.data)).map((m) => +m.fc_riposo),
    peso: () => dash.data('peso_giorni').data.slice(-30).map((r) => r.media30)
  };
  const COL = {sport: '#ff9a3d', mezza: C.corsa, vo2: C.viola, cuore: C.verde, riposo: '#ecd94f', peso: dash.colors[1]};
  dash.draw('spark', (el) => {
    const k = el.dataset.k, v = SPARK[k](); el.replaceChildren(); if (v.length < 2) return;
    const W = Math.max(80, el.clientWidth), H = 46, svg = d3.select(el).append('svg').attr('width', W).attr('height', H).attr('aria-hidden', true).style('display', 'block');
    const x = d3.scaleLinear().domain([0, v.length - 1]).range([0, W - 6]), y = d3.scaleLinear().domain(d3.extent(v)).range([H - 8, 6]);
    SR.curva({svg, g: svg.append('g'), ih: H}, v, (_, i) => x(i), (d) => y(d), COL[k], {sempre: true});
    svg.append('circle').attr('cx', x(v.length - 1)).attr('cy', y(v[v.length - 1])).attr('r', 3.5).style('fill', COL[k]);
  });

  // calendario: un quadratino per giorno, più acceso = più minuti
  const TONI = [0.28, 0.5, 0.74, 1], tono = (m) => (m < 30 ? 0 : m < 60 ? 1 : m < 90 ? 2 : 3);
  dash.draw('ch-calendario', (el) => {
    const st = SR.pronto(el, ['calendario']); if (!st) return;
    const per = new Map(st[0].data.map((r) => [r.data, r])), l = 28, larg = Math.max(260, el.clientWidth) - l;
    const oggi = new Date(), fine = d3.utcMonday.floor(new Date(Date.UTC(oggi.getFullYear(), oggi.getMonth(), oggi.getDate())));
    const oggiMs = Date.UTC(oggi.getFullYear(), oggi.getMonth(), oggi.getDate()), sett = Math.min(53, Math.floor(larg / 16)), p = larg / sett, lato = p - Math.max(3, p * 0.18);
    const F = SR.cornice(el, Math.ceil(p * 7 + 24), {t: 22, r: 0, b: 2, l}, 'Calendario delle attività, tutti gli sport');
    ['lun', '', 'mer', '', 'ven', '', 'dom'].forEach((t, i) => t && F.g.append('text').attr('x', -l).attr('y', i * p + lato / 2).attr('dy', '0.32em').text(t));
    const giorni = []; let mese = -1, ultimaX = -99;
    for (let s = 0; s < sett; s++) {
      const lun = d3.utcDay.offset(fine, -7 * (sett - 1 - s));
      if (lun.getUTCMonth() !== mese) { mese = lun.getUTCMonth(); if (s * p - ultimaX > 30 && s < sett - 1) { F.g.append('text').attr('x', s * p).attr('y', -9).text(SR.MESI[mese]); ultimaX = s * p; } }
      for (let i = 0; i < 7; i++) { const d = d3.utcDay.offset(lun, i); if (+d <= oggiMs) giorni.push({k: d.toISOString().slice(0, 10), s, i}); }
    }
    F.g.selectAll('rect').data(giorni).join('rect').attr('class', 'casella').style('animation-delay', (d) => d.s * 12 + 'ms')
      .attr('x', (d) => d.s * p).attr('y', (d) => d.i * p).attr('width', lato).attr('height', lato).attr('rx', lato * 0.28)
      .style('fill', (d) => (per.has(d.k) ? C.corsa : '#232327')).style('fill-opacity', (d) => (per.has(d.k) ? TONI[tono(per.get(d.k).min)] : 1))
      .on('pointermove', (evt, d) => { const r = per.get(d.k); SR.mostra(el, F.tip, evt, SR.dataTxt(d.k), r ? r.voci.map((v) => [v.nome + ': ' + v.min + ' min' + (v.km ? ' · ' + SR.f1(v.km) + ' km' : ''), C.corsa]) : [['Riposo']]); })
      .on('pointerleave', () => F.tip.attr('hidden', true));
    const att = giorni.filter((d) => per.has(d.k)), txt = document.getElementById('cal-nota');
    if (txt) txt.textContent = att.length + ' giorni attivi e ' + SR.f0(d3.sum(att, (d) => per.get(d.k).min) / 60) + ' ore nelle ultime ' + sett + ' settimane';
  });

  // piano: barra vuota = previsti, barra piena = corsi
  const FASI = {Ripartenza: C.viola, Scarico: '#6b6b75', 'Scarico e test': '#6b6b75', Base: C.corsa, Costruzione: C.verde, Specifico: '#ecd94f', Riduzione: '#ff9a3d', Gara: '#ff4f6d'};
  dash.draw('ch-piano', (el) => {
    const st = SR.pronto(el, ['piano']); if (!st) return;
    const v = st[0].data, y0 = d3.scaleLinear().domain([0, d3.max(v, (r) => Math.max(r.km, r.fatto || 0))]).nice(), ticks = y0.ticks(4);
    const F = SR.cornice(el, 280, {t: 22, r: 4, b: 46, l: SR.larghezza(ticks.map(SR.f0)) + 14}, 'Km previsti e corsi per ogni settimana del piano');
    const y = y0.range([F.ih, 0]), x = d3.scaleBand().domain(v.map((r) => r.n)).range([0, F.iw]).padding(0.26), w = x.bandwidth(), rx = Math.min(7, w / 3);
    SR.griglia(F, y, ticks, SR.f0);
    const col = v.map((r, i) => {
      const g = F.g.append('g').attr('class', 'col').style('animation-delay', i * 25 + 'ms'), c = FASI[r.fase];
      g.append('rect').attr('x', x(r.n)).attr('width', w).attr('y', y(r.km)).attr('height', F.ih - y(r.km)).attr('rx', rx).style('fill', c).style('fill-opacity', r.stato === 'passata' ? 0.1 : 0.22)
        .style('stroke', c).style('stroke-opacity', r.stato === 'ora' ? 1 : 0.45).attr('stroke-width', r.stato === 'ora' ? 2 : 1);
      if (r.fatto) g.append('rect').attr('x', x(r.n)).attr('width', w).attr('y', y(r.fatto)).attr('height', F.ih - y(r.fatto)).attr('rx', rx).style('fill', c);
      return g;
    });
    const passo = x.step() < 26 ? 2 : 1;
    v.forEach((r, i) => { if (r.stato === 'ora' || (x.step() >= 26 && r.fase !== 'Gara')) F.g.append('text').attr('x', x(r.n) + w / 2).attr('y', y(Math.max(r.km, r.fatto || 0)) - 7).attr('text-anchor', 'middle').attr('class', r.stato === 'ora' ? 'forte' : null).text(r.stato === 'passata' ? SR.f0(r.fatto) : r.km);
      if (r.fase === 'Gara') F.g.append('text').attr('x', x(r.n) + w).attr('y', y(r.km) - 7).attr('text-anchor', 'end').attr('class', 'forte').text('gara');
      if (i % passo === 0) F.g.append('text').attr('x', x(r.n) + w / 2).attr('y', F.ih + 17).attr('text-anchor', 'middle').attr('class', r.stato === 'ora' ? 'forte' : null).text(r.n); });
    let da = 0;
    v.forEach((r, i) => { if (i < v.length - 1 && v[i + 1].fase === r.fase) return;
      const x0 = x(v[da].n), x1 = x(r.n) + w; F.g.append('rect').attr('x', x0).attr('width', x1 - x0).attr('y', F.ih + 25).attr('height', 3).attr('rx', 1.5).style('fill', FASI[r.fase]);
      if (SR.larghezza([r.fase]) <= x1 - x0 + 4) F.g.append('text').attr('x', (x0 + x1) / 2).attr('y', F.ih + 42).attr('text-anchor', 'middle').text(r.fase);
      da = i + 1; });
    F.g.append('rect').attr('width', F.iw).attr('height', F.ih).attr('fill', 'transparent')
      .on('pointermove', (evt) => {
        const i = Math.max(0, Math.min(v.length - 1, Math.floor(d3.pointer(evt)[0] / x.step()))), r = v[i], c = FASI[r.fase];
        col.forEach((g, j) => g.attr('opacity', j === i ? 1 : 0.4));
        SR.mostra(el, F.tip, evt, 'Settimana ' + r.n + ' · dal ' + giorno(r.settimana), [['Previsti: ' + r.km + ' km', c], ...(r.fatto != null ? [['Corsi: ' + SR.f1(r.fatto) + ' km', c]] : []), ['Corse: ' + r.uscite + (r.altro_sport ? ' + ' + r.altro_sport : ''), c], ['Lungo: ' + SR.f1(r.lungo).replace(',0', '') + ' km', c], [r.fase + ' · ' + r.chiave]]);
      })
      .on('pointerleave', () => { col.forEach((g) => g.attr('opacity', 1)); F.tip.attr('hidden', true); });
  });
})();
