(function () {
  const MESI = ['gen','feb','mar','apr','mag','giu','lug','ago','set','ott','nov','dic'];
  const loc = d3.formatLocale({decimal: ',', thousands: '.', grouping: [3], currency: ['€', '']});
  const pd = (s) => new Date(s + 'T00:00:00Z');
  const iso = (d) => d.toISOString().slice(0, 10);
  const oggi = () => { const n = new Date(); return new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate())); };
  const lunedi = (d) => d3.utcMonday.floor(d);
  const isRun = (r) => r.sport === 'Run' && +r.km > 0.5;
  const r1 = (x) => Math.round(x * 10) / 10;
  const r2 = (x) => Math.round(x * 100) / 100;
  const passoTxt = (p) => {
    if (p == null || !isFinite(p)) return null;
    let m = Math.floor(p), s = Math.round((p - m) * 60);
    if (s === 60) { m += 1; s = 0; }
    return m + ':' + String(s).padStart(2, '0');
  };
  const dataTxt = (s) => { if (!s) return '—'; const d = pd(s.slice(0, 10)); return d.getUTCDate() + ' ' + MESI[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); };
  const meseTxt = (k) => MESI[+k.slice(5, 7) - 1] + ' ' + k.slice(0, 4);
  const settAnno = (d) => Math.floor((d - Date.UTC(d.getUTCFullYear(), 0, 1)) / 6048e5) + 1;
  const ef = (r) => (r.fc_media && +r.minuti > 0) ? (r.km * 1000 / r.minuti) / r.fc_media : null;
  const f2 = loc.format(',.2f'), f1 = loc.format(',.1f');
  window.SR = {MESI, loc, pd, iso, passoTxt, dataTxt, meseTxt, f0: loc.format(',.0f'), f1, f2, modo: 'settimana', anni: null};

  dash.calc('settimane', {
    inputs: ['attivita'],
    title: 'Corsa per settimana',
    description: 'Km, uscite e corsa più lunga per ogni settimana (lunedì-domenica) dalla prima corsa a oggi, con la media delle ultime 4 settimane.',
    fn: (attivita) => {
      const corse = attivita.filter(isRun);
      if (!corse.length) return [];
      const per = d3.rollup(corse, (v) => ({km: d3.sum(v, (r) => +r.km), n: v.length, lungo: d3.max(v, (r) => +r.km)}), (r) => iso(lunedi(pd(r.data))));
      const out = d3.utcMonday.range(lunedi(pd(d3.min(corse, (r) => r.data))), d3.utcDay.offset(lunedi(oggi()), 1)).map((w) => {
        const k = iso(w), b = per.get(k) || {km: 0, n: 0, lungo: 0};
        return {settimana: k, km: r1(b.km), uscite: b.n, lungo: r1(b.lungo)};
      });
      out.forEach((w, i) => { w.media4 = r1(d3.sum(out.slice(Math.max(0, i - 3), i + 1), (x) => x.km) / 4); });
      return out;
    }
  });

  dash.calc('confronto', {
    inputs: ['attivita'],
    title: 'Km di corsa anno contro anno',
    description: 'Km di corsa per anno, raggruppati per settimana dell\'anno, per mese, e come totale progressivo settimana per settimana. L\'anno in corso si ferma a oggi.',
    fn: (attivita) => {
      const corse = attivita.filter(isRun);
      if (!corse.length) return [];
      const t = oggi(), out = [];
      const anni = d3.range(+d3.min(corse, (r) => r.data).slice(0, 4), t.getUTCFullYear() + 1);
      for (const anno of anni) {
        const rr = corse.filter((r) => +r.data.slice(0, 4) === anno);
        const corrente = anno === t.getUTCFullYear();
        const maxW = corrente ? settAnno(t) : 53, maxM = corrente ? t.getUTCMonth() + 1 : 12;
        const somma = (v) => ({km: d3.sum(v, (r) => +r.km), n: v.length});
        const perW = d3.rollup(rr, somma, (r) => settAnno(pd(r.data)));
        const perM = d3.rollup(rr, somma, (r) => +r.data.slice(5, 7));
        let cumKm = 0, cumN = 0;
        for (let w = 1; w <= maxW; w++) {
          const s = perW.get(w) || {km: 0, n: 0}; cumKm += s.km; cumN += s.n;
          out.push({chiave: anno + '-s' + w, anno: String(anno), scala: 'settimana', x: w, km: r1(s.km), n: s.n});
          out.push({chiave: anno + '-c' + w, anno: String(anno), scala: 'cumulato', x: w, km: r1(cumKm), n: cumN});
        }
        for (let m = 1; m <= maxM; m++) { const s = perM.get(m) || {km: 0, n: 0}; out.push({chiave: anno + '-m' + m, anno: String(anno), scala: 'mese', x: m, km: r1(s.km), n: s.n}); }
      }
      return out;
    }
  });

  dash.calc('mesi', {
    inputs: ['attivita'],
    title: 'Corsa per mese',
    description: 'Per ogni mese: km, numero di corse, passo medio e frequenza cardiaca media pesata sulla durata.',
    fn: (attivita) => {
      if (!attivita.length) return [];
      const g = d3.group(attivita.filter(isRun), (r) => r.data.slice(0, 7));
      return d3.utcMonth.range(d3.utcMonth.floor(pd(d3.min(attivita, (r) => r.data))), d3.utcMonth.offset(d3.utcMonth.floor(oggi()), 1)).map((m) => {
        const k = iso(m).slice(0, 7), corse = g.get(k) || [];
        const km = d3.sum(corse, (r) => +r.km), min = d3.sum(corse, (r) => +r.minuti);
        const conFc = corse.filter((r) => r.fc_media != null && +r.minuti > 0), minFc = d3.sum(conFc, (r) => +r.minuti);
        return {mese: k, km: r1(km), corse: corse.length, passo_txt: km ? passoTxt(min / km) : null,
          fc: minFc ? Math.round(d3.sum(conFc, (r) => r.fc_media * r.minuti) / minFc) : null};
      });
    }
  });

  dash.calc('kpi', {
    inputs: ['attivita'],
    title: 'Numeri principali della corsa',
    description: 'Km dell\'anno in corso e dell\'anno scorso alla stessa data, giorni e km dell\'ultima corsa.',
    fn: (attivita) => {
      const corse = attivita.filter(isRun).sort((a, b) => d3.ascending(a.data, b.data));
      if (!corse.length) return [];
      const t = oggi(), anno = t.getUTCFullYear(), md = iso(t).slice(5);
      const ult = corse[corse.length - 1];
      return [{
        anno: String(anno),
        km_anno: Math.round(d3.sum(corse.filter((r) => +r.data.slice(0, 4) === anno), (r) => +r.km)),
        km_anno_prec: Math.round(d3.sum(corse.filter((r) => +r.data.slice(0, 4) === anno - 1 && r.data.slice(5) <= md), (r) => +r.km)),
        giorni_ultima: Math.round((t - pd(ult.data)) / 864e5), ultima_data: ult.data, ultima_km: r1(+ult.km)
      }];
    }
  });

  dash.calc('forma', {
    inputs: ['settimane', 'attivita'],
    title: 'Stato di allenamento: ultimi 14 giorni, 12 settimane e periodo migliore',
    description: 'Km medi a settimana negli ultimi 14 giorni, nelle 4 settimane prima, nelle ultime 12 settimane e nelle 12 settimane consecutive con più km. Lo stato guarda sia il livello sia la direzione.',
    fn: (settimane, attivita) => {
      if (settimane.length < 12) return [];
      let best = -1, bi = 0;
      for (let i = 0; i + 12 <= settimane.length; i++) {
        const s = d3.sum(settimane.slice(i, i + 12), (w) => w.km);
        if (s > best) { best = s; bi = i; }
      }
      const top = r1(best / 12), ora = r1(d3.sum(settimane.slice(-12), (w) => w.km) / 12);
      const pct = top ? Math.round(ora / top * 100) : null;
      // km a settimana tra "da" e "a" giorni fa (oggi = 0)
      const media = (da, a) => r1(d3.sum(attivita.filter((r) => { const g = (oggi() - pd(r.data)) / 864e5; return isRun(r) && g >= da && g < a; }), (r) => +r.km) / (a - da) * 7);
      const rec = media(0, 14), prima = media(14, 42);
      const stato = rec === 0 ? 'fermo' : rec < 0.7 * prima ? 'calo' : pct >= 85 ? 'top' : rec >= 5 && rec >= 1.3 * prima ? 'ripresa' : pct >= 50 ? 'base' : rec < 5 ? 'fermo' : 'costante';
      return [{ora_km_sett: ora, top_km_sett: top, pct, rec_km_sett: rec, prima_km_sett: prima, stato,
        top_inizio: settimane[bi].settimana, top_fine: iso(d3.utcDay.offset(pd(settimane[bi + 11].settimana), 6))}];
    }
  });

  dash.calc('cuore_corse', {
    inputs: ['attivita'],
    title: 'Efficienza del cuore per corsa',
    description: 'Per ogni corsa con cardio: metri al minuto divisi per il battito medio, e la media delle ultime 4 corse con cardio.',
    fn: (attivita) => {
      const rr = attivita.filter((r) => isRun(r) && ef(r) != null).sort((a, b) => d3.ascending(a.data, b.data));
      const r3 = (x) => Math.round(x * 1000) / 1000;
      return rr.map((r, i) => ({id: r.id, data: r.data, ef: r3(ef(r)), media4: i >= 3 ? r3(d3.mean(rr.slice(i - 3, i + 1), ef)) : null,
        km: r.km, fc: r.fc_media, passo_txt: passoTxt(r.minuti / r.km)}));
    }
  });

  dash.calc('cuore', {
    inputs: ['cuore_corse'],
    title: 'Momento migliore del cuore',
    description: 'Il valore più alto della media di 4 corse di efficienza, il valore di oggi e la differenza in percentuale.',
    fn: (cc) => {
      const m = cc.filter((r) => r.media4 != null);
      if (!m.length) return [];
      const top = d3.greatest(m, (r) => r.media4), ora = m[m.length - 1];
      return [{top_ef: top.media4, top_data: top.data, ora_ef: ora.media4, ora_data: ora.data, diff_pct: Math.round((ora.media4 / top.media4 - 1) * 100)}];
    }
  });

  dash.calc('ritorno', {
    inputs: ['attivita', 'settimane', 'forma', 'cuore'],
    title: 'Stima del ritorno in forma',
    description: 'Dai tuoi ritorni passati: settimane per riportare il cuore al 97% del massimo dopo una pausa di 4 settimane, e i km a settimana al 75% del periodo migliore dopo 6 settimane quasi ferme; più la regola del 10% da 10 km a settimana.',
    fn: (attivita, settimane, forma, cuore) => {
      if (!forma.length || !cuore.length) return [];
      const SOGLIA = 0.97, top = forma[0].top_km_sett, best = cuore[0].top_ef;
      const rr = attivita.filter((r) => isRun(r) && ef(r) != null).sort((a, b) => d3.ascending(a.data, b.data));
      let cuoreIni = null, cuoreSett = null;
      rr.forEach((r, i) => {
        if (i === 0 || (pd(r.data) - pd(rr[i - 1].data)) / 864e5 < 28) return;
        for (let j = i + 3; j < rr.length; j++) {
          if ((pd(rr[j].data) - pd(rr[j - 1].data)) / 864e5 >= 28) break;
          if (d3.mean(rr.slice(j - 3, j + 1), ef) >= SOGLIA * best) { cuoreIni = r.data; cuoreSett = Math.round((pd(rr[j].data) - pd(r.data)) / 6048e5); break; }
        }
      });
      const obiettivo = 0.75 * top;
      let volIni = null, volSett = null;
      settimane.forEach((w, i) => {
        if (i < 6 || w.uscite === 0 || d3.sum(settimane.slice(i - 6, i), (x) => x.uscite) > 1) return;
        const j = settimane.findIndex((x, k) => k >= i && x.media4 >= obiettivo);
        if (j >= 0) { volIni = w.settimana; volSett = j - i; }
      });
      const regola = 2 + Math.ceil(Math.log(top / 10) / Math.log(1.1));
      const stime = [cuoreSett, volSett, regola].filter((x) => x != null);
      return [{cuore_inizio: cuoreIni, cuore_settimane: cuoreSett, soglia_pct: SOGLIA * 100, vol_inizio: volIni, vol_settimane: volSett,
        vol_obiettivo: Math.round(obiettivo), regola_settimane: regola, stima_min: d3.min(stime), stima_max: d3.max(stime)}];
    }
  });

  dash.calc('segnalazioni', {
    inputs: ['attivita', 'settimane'],
    title: 'Attività da controllare',
    description: 'Battito alto per la velocità, picchi di battito sospetti, molte soste, passo anomalo, cadenza molto bassa e settimane con un salto di carico.',
    fn: (attivita, settimane) => {
      const corse = attivita.filter(isRun), out = [];
      const efs = corse.map(ef).filter((x) => x != null), m = d3.mean(efs), sd = d3.deviation(efs);
      const add = (r, tipo, livello, problema, dettaglio) => out.push({chiave: r.id + '-' + tipo, data: r.data, nome: r.nome, livello, problema, dettaglio});
      for (const r of corse) {
        const p = r.minuti / r.km, e = ef(r);
        if (e != null && sd && e < m - 1.5 * sd) add(r, 'cuore', 'Attenzione', 'Battito alto per la velocità', `${r.fc_media} bpm a ${passoTxt(p)}/km (efficienza ${f2(e)}, la tua media è ${f2(m)}). Cause tipiche: stanchezza, caldo, malessere, rientro dopo una pausa.`);
        if (r.fc_max >= 195 && r.fc_max - r.fc_media >= 28) add(r, 'picco', 'Da verificare', 'Picco di battito sospetto', `Massimo ${r.fc_max} bpm con media ${r.fc_media}: probabile errore del sensore.`);
        if (r.minuti_totali >= 1.5 * r.minuti && r.minuti_totali - r.minuti >= 15) add(r, 'soste', 'Da verificare', 'Molte soste', `${Math.round(r.minuti)} minuti in movimento su ${Math.round(r.minuti_totali)} totali: passo e battito meno affidabili.`);
        if (p < 4.25 || p > 7.5) add(r, 'passo', 'Da verificare', 'Passo anomalo', `${passoTxt(p)}/km su ${f1(r.km)} km: probabile errore del GPS o attività registrata male.`);
        if (r.cadenza_spm && r.cadenza_spm < 145) add(r, 'cadenza', 'Da verificare', 'Cadenza molto bassa', `${r.cadenza_spm} passi al minuto: tratti camminati o terreno difficile.`);
      }
      settimane.forEach((w, i) => {
        if (i < 4) return;
        const prima = d3.mean(settimane.slice(i - 4, i), (x) => x.km);
        if (w.km >= 25 && w.km >= 2 * prima) out.push({chiave: 'sett-' + w.settimana, data: w.settimana, nome: 'Settimana dal ' + dataTxt(w.settimana), livello: 'Attenzione', problema: 'Salto di carico',
          dettaglio: `${f1(w.km)} km contro una media di ${f1(prima)} nelle 4 settimane prima: più rischio di dolori e infortuni.`});
      });
      return out.sort((a, b) => d3.descending(a.data, b.data));
    }
  });

  dash.calc('record', {
    inputs: ['attivita', 'settimane', 'mesi'],
    title: 'Record e traguardi',
    description: 'Passo migliore su corse di circa 5, 10 e 21 km, corsa più lunga, settimana e mese con più km, serie più lunga di settimane con almeno una corsa.',
    fn: (attivita, settimane, mesi) => {
      const corse = attivita.filter(isRun);
      if (!corse.length || !settimane.length) return [];
      const out = [];
      const migliore = (voce, a, b) => {
        const c = corse.filter((r) => +r.km >= a && +r.km <= b && +r.minuti > 0);
        if (!c.length) return;
        const x = d3.least(c, (r) => r.minuti / r.km);
        out.push({voce, valore: passoTxt(x.minuti / x.km) + ' /km', quando: dataTxt(x.data), dettaglio: f2(x.km) + ' km · ' + x.nome});
      };
      migliore('Passo migliore, circa 5 km', 4.8, 5.6);
      migliore('Passo migliore, circa 10 km', 9.6, 11);
      migliore('Passo migliore, mezza maratona', 20.5, 22.5);
      const lunga = d3.greatest(corse, (r) => +r.km);
      out.push({voce: 'Corsa più lunga', valore: f1(lunga.km) + ' km', quando: dataTxt(lunga.data), dettaglio: lunga.nome + ' · ' + passoTxt(lunga.minuti / lunga.km) + ' /km'});
      const sw = d3.greatest(settimane, (w) => w.km);
      out.push({voce: 'Settimana con più km', valore: f1(sw.km) + ' km', quando: 'dal ' + dataTxt(sw.settimana), dettaglio: sw.uscite + ' corse'});
      const sm = d3.greatest(mesi, (x) => x.km);
      out.push({voce: 'Mese con più km', valore: f1(sm.km) + ' km', quando: meseTxt(sm.mese), dettaglio: sm.corse + ' corse · ' + sm.passo_txt + ' /km'});
      let s = 0, bs = 0, fine = null;
      settimane.forEach((w) => { s = w.uscite > 0 ? s + 1 : 0; if (s > bs) { bs = s; fine = w.settimana; } });
      out.push({voce: 'Settimane di fila con almeno una corsa', valore: String(bs), quando: 'fino al ' + dataTxt(iso(d3.utcDay.offset(pd(fine), 6))), dettaglio: ''});
      const km = d3.sum(corse, (r) => +r.km), min = d3.sum(corse, (r) => +r.minuti);
      out.push({voce: 'Totale da sempre', valore: loc.format(',.0f')(km) + ' km', quando: 'dal ' + dataTxt(d3.min(corse, (r) => r.data)), dettaglio: corse.length + ' corse · passo medio ' + passoTxt(min / km) + ' /km'});
      return out;
    }
  });

  // --- forma stimata (formule VDOT di Jack Daniels) ---
  const vo2Di = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v; // costo di corsa, v in m/min
  const pctDi = (t) => 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t); // quota sostenibile per t minuti
  const tempoPer = (vdot, D) => { let lo = D / 600, hi = D / 100; for (let k = 0; k < 80; k++) { const t = (lo + hi) / 2; if (vo2Di(D / t) / pctDi(t) > vdot) lo = t; else hi = t; } return (lo + hi) / 2; };
  const velDaVo2 = (vo2) => (-0.182258 + Math.sqrt(0.182258 * 0.182258 + 4 * 0.000104 * (vo2 + 4.6))) / (2 * 0.000104);
  const tempoTxt = (min) => { const s = Math.round(min * 60); return Math.floor(s / 3600) + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0'); };
  const MEZZA = 21097.5, PASSO_OB = 4 + 55 / 60, FC_RIPOSO_IPOTESI = 60;
  const GARA = '2027-05-09', INIZIO_PIANO = '2026-12-14';
  Object.assign(window.SR, {tempoTxt, PASSO_OB, GARA, MEZZA});

  dash.calc('stima', {
    inputs: ['attivita', 'misure'],
    title: 'Forma stimata e tempi previsti',
    description: 'VO2max stimato dalle ultime 6 corse con cardio affidabili (costo di corsa di Daniels diviso la quota di battito tra riposo e massimo, valore centrale), o dal miglior sforzo delle ultime 8 settimane se più alto; tempi previsti con le formule VDOT di Daniels.',
    fn: (attivita, misure) => {
      const corse = attivita.filter(isRun);
      const picco = (r) => r.fc_max >= 195 && r.fc_max - r.fc_media >= 28;
      const soste = (r) => r.minuti_totali >= 1.5 * r.minuti && r.minuti_totali - r.minuti >= 15;
      const ultima = (campo) => (misure || []).filter((m) => m[campo] != null && m[campo] !== '' && isFinite(+m[campo]) && m.data).sort((a, b) => d3.descending(a.data, b.data))[0];
      const mMax = ultima('fc_max'), mRip = ultima('fc_riposo'), mVo2 = ultima('vo2max_orologio');
      const fcMax = mMax ? +mMax.fc_max : d3.max(corse.filter((r) => r.fc_max && !picco(r)), (r) => +r.fc_max);
      const fcRip = mRip ? +mRip.fc_riposo : FC_RIPOSO_IPOTESI;
      const valide = corse.filter((r) => r.fc_media > fcRip && !picco(r) && !soste(r) && r.minuti / r.km >= 4.25 && r.minuti / r.km <= 7.5)
        .sort((a, b) => d3.ascending(a.data, b.data));
      const ult = valide.slice(-6);
      if (!ult.length || !fcMax) return [];
      const daCuore = d3.median(ult, (r) => 3.5 + (vo2Di(r.km * 1000 / r.minuti) - 3.5) / ((r.fc_media - fcRip) / (fcMax - fcRip)));
      const vdotCorsa = (r) => vo2Di(r.km * 1000 / r.minuti) / pctDi(r.minuti);
      const recenti = corse.filter((r) => +r.km >= 3 && (oggi() - pd(r.data)) / 864e5 <= 56);
      const daSforzo = recenti.length ? d3.max(recenti, vdotCorsa) : 0;
      const vdot = r1(Math.max(daCuore, daSforzo));
      const tm = tempoPer(vdot, MEZZA), tM = tempoPer(vdot, 2 * MEZZA), tOb = PASSO_OB * MEZZA / 1000;
      const mm = d3.least(corse.filter((r) => +r.km >= 20.5 && +r.km <= 22.5), (r) => r.minuti / r.km);
      return [{
        vo2max: vdot, metodo: daSforzo > daCuore ? 'miglior sforzo recente' : 'battito delle ultime corse',
        corse_usate: ult.length, dal: ult[0].data, al: ult[ult.length - 1].data,
        fc_riposo: fcRip, fc_riposo_data: mRip ? mRip.data : null, fc_max: fcMax, fc_max_fonte: mMax ? 'dalle tue misure' : 'il più alto registrato in corsa',
        vo2max_orologio: mVo2 ? +mVo2.vo2max_orologio : null,
        mezza_txt: tempoTxt(tm), mezza_passo: passoTxt(tm / (MEZZA / 1000)), maratona_txt: tempoTxt(tM), maratona_passo: passoTxt(tM / (MEZZA / 500)),
        vo2max_obiettivo: r1(vo2Di(MEZZA / tOb) / pctDi(tOb)), manca: r1(Math.max(0, vo2Di(MEZZA / tOb) / pctDi(tOb) - vdot)),
        mezza_migliore_data: mm ? mm.data : null, mezza_migliore_passo: mm ? passoTxt(mm.minuti / mm.km) : null, vo2max_mezza_migliore: mm ? r1(vdotCorsa(mm)) : null
      }];
    }
  });

  dash.calc('ritmi', {
    inputs: ['stima'],
    title: 'Ritmi di allenamento',
    description: 'Ritmi al km dalle percentuali del VO2max di Daniels: facile 65–74%, soglia 88%, ripetute 97,5%; oggi e per l\'obiettivo.',
    fn: (stima) => {
      if (!stima.length) return [];
      const s = stima[0], ob = s.vo2max_obiettivo;
      const ritmo = (vd, p) => passoTxt(1000 / velDaVo2(p * vd));
      return [
        {zona: 'Facile e lungo', oggi: ritmo(s.vo2max, 0.74) + '–' + ritmo(s.vo2max, 0.65), obiettivo: ritmo(ob, 0.74) + '–' + ritmo(ob, 0.65), uso: 'Quasi tutti i km. Devi riuscire a parlare.'},
        {zona: 'Ritmo gara mezza', oggi: s.mezza_passo, obiettivo: passoTxt(PASSO_OB), uso: 'Tratti dentro il lungo nelle ultime 6 settimane.'},
        {zona: 'Soglia', oggi: ritmo(s.vo2max, 0.88), obiettivo: ritmo(ob, 0.88), uso: 'Blocchi da 6–15 minuti: alzano il ritmo che reggi a lungo.'},
        {zona: 'Ripetute', oggi: ritmo(s.vo2max, 0.975), obiettivo: ritmo(ob, 0.975), uso: '1000 m veloci con 2 minuti di recupero: allenano il VO2max.'}
      ];
    }
  });

  const PIANO = [
    ['Ripartenza', 14, 3, 6, 'Solo corse facili'],
    ['Ripartenza', 16, 3, 7, 'Corse facili + 4 allunghi'],
    ['Ripartenza', 18, 3, 8, 'Corse facili + 6 allunghi'],
    ['Scarico', 15, 3, 7, 'Settimana più leggera'],
    ['Base', 20, 3, 9, 'Fartlek: 6 × 1\' svelto, 1\' piano'],
    ['Base', 22, 4, 10, 'Fartlek: 8 × 1\' svelto, 1\' piano'],
    ['Base', 24, 4, 11, 'Soglia: 3 × 6\''],
    ['Scarico e test', 20, 3, 8, 'Test: 5 km a tutta'],
    ['Costruzione', 26, 4, 12, 'Soglia: 3 × 8\''],
    ['Costruzione', 28, 4, 13, 'Ripetute: 5 × 1000 m, recupero 2\''],
    ['Costruzione', 30, 4, 14, 'Soglia: 2 × 12\''],
    ['Scarico', 25, 3, 11, 'Settimana più leggera'],
    ['Costruzione', 32, 4, 15, 'Ripetute: 6 × 1000 m, recupero 2\''],
    ['Costruzione', 34, 4, 16, 'Soglia: 3 × 10\''],
    ['Specifico', 36, 4, 17, 'Lungo con gli ultimi 5 km a ritmo gara'],
    ['Scarico e test', 29, 4, 12, 'Test: 10 km a tutta'],
    ['Specifico', 37, 4, 18, 'Soglia: 2 × 15\''],
    ['Specifico', 38, 4, 18, 'Lungo con 8 km a ritmo gara'],
    ['Specifico', 36, 4, 16, '3 × 3 km a ritmo gara, recupero 3\''],
    ['Riduzione', 28, 4, 12, '2 × 3 km a ritmo gara'],
    ['Gara', 33, 3, 21.1, '2 corse facili brevi, gara domenica']
  ];

  // Il piano si adatta a quello che corri davvero. Dopo almeno 2 settimane guarda le ultime 3, fatti / previsti:
  // entro il 10% non cambia; sotto, riduce (mai oltre il 40%); sopra, alza della metà dello scarto (al massimo 10%).
  // La correzione svanisce in 6 settimane, e nessuna settimana supera la più alta delle 3 prima di oltre il 10% (o 2 km).
  const kmPiano = (i, reali, simulati) => {
    const [fase, km] = PIANO[i], n = Math.min(i, reali.length);
    if (n < 2 || fase === 'Gara') return km;
    const da = Math.max(0, n - 3), quota = d3.sum(reali.slice(da, n)) / d3.sum(PIANO.slice(da, n), (x) => x[1]);
    const f = Math.abs(quota - 1) <= 0.1 ? 1 : quota > 1 ? Math.min(1.1, 1 + (quota - 1) / 2) : Math.max(0.6, quota);
    let v = km * (1 + (f - 1) * Math.max(0, 1 - (i - n) / 6));
    if (fase === 'Riduzione') v = Math.min(v, km);
    const base = Math.max(8, d3.max(simulati.slice(Math.max(0, i - 3), i)));
    return Math.round(Math.min(v, Math.max(base * 1.1, base + 2)));
  };

  dash.calc('piano', {
    inputs: ['settimane'],
    title: 'Piano verso la mezza di Ginevra',
    description: 'Il piano di 21 settimane dal 14 dicembre 2026 alla gara del 9 maggio 2027. I km di ogni settimana si adattano a quelli corsi davvero nelle ultime 3; accanto, i km fatti e l\'esito.',
    fn: (settimane) => {
      const fatti = new Map(settimane.map((w) => [w.settimana, w])), ora = iso(lunedi(oggi()));
      const date = PIANO.map((_, i) => iso(d3.utcDay.offset(pd(INIZIO_PIANO), 7 * i)));
      const reali = date.filter((s) => s < ora).map((s) => fatti.get(s)?.km ?? 0), iOra = date.indexOf(ora);
      const corrente = iOra >= 0 ? fatti.get(ora)?.km ?? 0 : 0, simulati = [];
      return PIANO.map(([fase, base, uscite, lungo, chiave], i) => {
        const s = date[i], stato = s < ora ? 'passata' : s === ora ? 'ora' : 'futura', w = fatti.get(s);
        // per le settimane future conta anche quella in corso: almeno i km previsti, o di più se li hai già superati
        const noti = stato === 'futura' && iOra >= 0 ? [...reali, Math.max(corrente, simulati[iOra])] : reali.slice(0, i);
        const km = kmPiano(i, noti, simulati), fatto = stato === 'futura' ? null : w ? w.km : 0;
        simulati.push(stato === 'passata' ? fatto : stato === 'ora' ? Math.max(corrente, km) : km);
        const q = fatto == null ? null : fatto / km;
        const esito = q == null ? null : q > 1.15 ? 'sopra' : q >= 0.9 ? 'centrata' : stato === 'ora' ? 'in corso' : 'sotto';
        return {n: i + 1, settimana: s, fase, km, km_base: base, uscite, lungo: fase === 'Gara' ? lungo : Math.round(lungo * km / base), chiave,
          fatto, corse_fatte: fatto == null ? null : w ? w.uscite : 0, esito, stato};
      });
    }
  });

  dash.calc('piano_info', {
    inputs: ['piano'],
    title: 'Settimana in corso del piano',
    description: 'Settimane alla gara (9 maggio 2027), cosa prevede il piano per la settimana in corso, a che punto sei e i km della prossima.',
    fn: (piano) => {
      const ora = piano.find((p) => p.stato === 'ora'), mancanti = Math.max(0, Math.ceil((pd(GARA) - oggi()) / 6048e5));
      if (!ora) return [{settimane_mancanti: mancanti, ora_chiave: 'Il piano non è in corso', verdetto: '—', livello: 'neutro', lettura: ''}];
      const it = (x) => String(r1(x)).replace('.', ','), diff = r1(ora.fatto - ora.km), pct = Math.round((ora.fatto / ora.km - 1) * 100);
      const passate = piano.filter((p) => p.stato === 'passata').slice(-3), dopo = piano.find((p) => p.n === ora.n + 1);
      // bilancio: ultime 3 settimane, contando quella in corso solo se i km previsti ci sono già
      const conta = [...passate, ...(ora.fatto >= ora.km ? [ora] : [])].slice(-3);
      const quota = conta.length ? d3.sum(conta, (p) => p.fatto) / d3.sum(conta, (p) => p.km) : null;
      const verdetto = quota == null ? 'Appena iniziato' : quota > 1.15 ? 'Sopra il piano' : quota >= 0.9 ? 'In linea' : quota >= 0.7 ? 'Un po\' indietro' : 'Indietro';
      const livello = quota == null ? 'neutro' : quota > 1.15 || quota < 0.9 ? 'warn' : 'ok';
      const adesso = diff > 0 ? (pct > 15 ? `Sei già ${it(diff)} km oltre il previsto (+${pct}%): fino a domenica riposo o solo corsa facile.` : 'Km della settimana fatti: fino a domenica riposo o corsa facile.')
        : diff === 0 ? 'Km della settimana fatti.' : `Mancano ${it(-diff)} km.`;
      const poi = !dopo ? '' : ` Prossima settimana: ${dopo.km} km` + (dopo.km === dopo.km_base ? ', come da piano.' : `, ${dopo.km > dopo.km_base ? 'alzati' : 'ridotti'} da ${dopo.km_base} in base a quello che hai corso.`);
      return [{settimane_mancanti: mancanti, ora_settimana: ora.settimana, ora_km: ora.km, ora_uscite: ora.uscite, ora_lungo: ora.lungo, ora_chiave: ora.chiave,
        ora_fatto: ora.fatto, ora_corse: ora.corse_fatte, quota: quota == null ? null : Math.round(quota * 100), verdetto, livello, lettura: adesso + poi}];
    }
  });

  // --- settimana per settimana, sul modello dei report da triathlon ---
  const SPORT = (s) => (s === 'Run' ? 'corsa' : s === 'Ride' ? 'bici' : s === 'Swim' ? 'nuoto' : 'altro');
  const NOMI_ALTRO = {Walk: 'camminata', Hike: 'escursione', Kayaking: 'kayak', 'Rock Climb': 'arrampicata'};
  const durata = (min) => { const m = Math.round(min); return Math.floor(m / 60) + 'h ' + String(m % 60).padStart(2, '0') + 'm'; };
  Object.assign(window.SR, {durata, INIZIO_PIANO});

  dash.calc('sport_settimane', {
    inputs: ['attivita'],
    title: 'Tempo e km per sport, settimana per settimana',
    description: 'Minuti in movimento e km di corsa, bici, nuoto e altri sport per ogni settimana (lunedì-domenica) fino a oggi.',
    fn: (attivita) => {
      if (!attivita.length) return [];
      const per = d3.group(attivita, (r) => iso(lunedi(pd(r.data))));
      return d3.utcMonday.range(lunedi(pd(d3.min(attivita, (r) => r.data))), d3.utcDay.offset(lunedi(oggi()), 1)).map((w) => {
        const k = iso(w), v = per.get(k) || [], o = {settimana: k};
        for (const s of ['corsa', 'bici', 'nuoto', 'altro']) {
          const vv = v.filter((r) => SPORT(r.sport) === s);
          o[s + '_min'] = Math.round(d3.sum(vv, (r) => +r.minuti));
          o[s + '_km'] = r1(d3.sum(vv, (r) => +r.km));
        }
        // cosa c'è dentro "altro": tipo di attività, o il suo nome se il tipo è generico
        o.altro_voci = v.filter((r) => SPORT(r.sport) === 'altro').map((r) => ({nome: NOMI_ALTRO[r.sport] || r.nome || 'allenamento', min: Math.round(+r.minuti)}));
        o.totale_min = o.corsa_min + o.bici_min + o.nuoto_min + o.altro_min;
        return o;
      });
    }
  });

  const zonaDi = (bpm, max) => 1 + [0.6, 0.7, 0.8, 0.9].filter((p) => (bpm + 2.5) / max >= p).length;
  dash.calc('zone', {
    inputs: ['battiti', 'stima'],
    title: 'Minuti nelle zone cardio per settimana',
    description: 'Solo corsa: minuti delle corse con cardio, divisi in 5 zone in base alla percentuale del battito massimo: Z1 sotto il 60%, Z2 60–70%, Z3 70–80%, Z4 80–90%, Z5 dal 90%.',
    fn: (battiti, stima) => {
      if (!stima.length) return [];
      const max = stima[0].fc_max;
      battiti = battiti.filter((r) => r.sport === 'Run');
      const per = d3.group(battiti, (r) => iso(lunedi(pd(r.data))));
      const inizio = battiti.length ? lunedi(pd(d3.min(battiti, (r) => r.data))) : lunedi(oggi());
      return d3.utcMonday.range(inizio, d3.utcDay.offset(lunedi(oggi()), 1)).map((w) => {
        const k = iso(w), o = {settimana: k, z1: 0, z2: 0, z3: 0, z4: 0, z5: 0};
        for (const r of per.get(k) || []) o['z' + zonaDi(+r.bpm, max)] += +r.minuti;
        for (let z = 1; z <= 5; z++) o['z' + z] = Math.round(o['z' + z]);
        return o;
      });
    }
  });

  dash.calc('zone_limiti', {
    inputs: ['stima'],
    title: 'Le tue zone cardio',
    description: 'Limiti in battiti delle 5 zone, dal battito massimo usato per le stime.',
    fn: (stima) => {
      if (!stima.length) return [];
      const max = stima[0].fc_max, b = (p) => Math.round(p * max);
      return [
        {zona: 'Z1', nome: 'Recupero', limiti: 'fino a ' + (b(0.6) - 1)},
        {zona: 'Z2', nome: 'Fondo', limiti: b(0.6) + '–' + (b(0.7) - 1)},
        {zona: 'Z3', nome: 'Medio', limiti: b(0.7) + '–' + (b(0.8) - 1)},
        {zona: 'Z4', nome: 'Soglia', limiti: b(0.8) + '–' + (b(0.9) - 1)},
        {zona: 'Z5', nome: 'Massimo', limiti: 'da ' + b(0.9)}
      ];
    }
  });

  dash.calc('giorni', {
    inputs: ['attivita', 'battiti', 'stima'],
    title: 'Km di corsa: questa settimana e la scorsa',
    description: 'Km di corsa per ogni giorno della settimana in corso e di quella prima, con la quota di tempo in ogni zona cardio (vuota se la corsa non ha il battito).',
    fn: (attivita, battiti, stima) => {
      const l = lunedi(oggi()), oggiIso = iso(oggi());
      const km = (d) => r1(d3.sum(attivita.filter((r) => r.data === d && isRun(r)), (r) => +r.km));
      const zone = (d) => {
        const ids = new Set(attivita.filter((r) => r.data === d && isRun(r)).map((r) => r.id)), v = battiti.filter((b) => ids.has(b.id)), tot = d3.sum(v, (b) => +b.minuti);
        if (!tot || !stima.length) return null;
        const o = [0, 0, 0, 0, 0]; v.forEach((b) => { o[zonaDi(+b.bpm, stima[0].fc_max) - 1] += +b.minuti / tot; });
        return o;
      };
      return ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'].map((giorno, i) => {
        const d1 = iso(d3.utcDay.offset(l, i)), d0 = iso(d3.utcDay.offset(l, i - 7));
        return {giorno, data_questa: d1, data_scorsa: d0, questa: d1 <= oggiIso ? km(d1) : null, scorsa: km(d0), zone_questa: zone(d1), zone_scorsa: zone(d0)};
      });
    }
  });

  dash.calc('settimana_kpi', {
    inputs: ['sport_settimane', 'piano'],
    title: 'Questa settimana',
    description: 'Km e tempo della settimana in corso per sport, la settimana scorsa e i km previsti dal piano.',
    fn: (ss, piano) => {
      if (!ss.length) return [];
      const o = ss[ss.length - 1], prima = ss[ss.length - 2] || {}, p = piano.find((x) => x.stato === 'ora');
      return [{corsa_km: o.corsa_km, bici_km: o.bici_km, nuoto_km: o.nuoto_km, altro_min: o.altro_min,
        corsa_min: o.corsa_min, bici_min: o.bici_min, nuoto_min: o.nuoto_min,
        tempo_txt: durata(o.corsa_min), tempo_tutti_txt: durata(o.totale_min), scorsa_corsa_km: prima.corsa_km ?? 0, piano_km: p ? p.km : null}];
    }
  });

  dash.calc('dal_piano', {
    inputs: ['attivita'],
    title: 'Dall\'inizio del piano',
    description: 'Solo corsa: km, numero di corse, tempo in movimento e passo medio dal 14 dicembre 2026, inizio del piano verso la mezza di Ginevra.',
    fn: (attivita) => {
      const v = attivita.filter((r) => r.data >= INIZIO_PIANO && isRun(r)), km = d3.sum(v, (r) => +r.km), min = d3.sum(v, (r) => +r.minuti);
      return [{dal: INIZIO_PIANO, corsa_km: r1(km), corse: v.length, tempo_txt: durata(min), passo_txt: km ? passoTxt(min / km) : null,
        lungo: r1(d3.max(v, (r) => +r.km) || 0)}];
    }
  });

  // Recupero: carico della corsa con il TRIMP di Banister (minuti x quota di battito di riserva x 0,64 x e^(1,92 x quota)),
  // poi ore di recupero = TRIMP x 0,4, tra 12 e 96 ore, arrotondate a 6. Senza cardio: TRIMP = minuti x 1,5.
  const trimp = (r, rip, max) => {
    if (!r.fc_media || !max || max <= rip) return +r.minuti * 1.5;
    const q = Math.min(1, Math.max(0, (r.fc_media - rip) / (max - rip)));
    return +r.minuti * q * 0.64 * Math.exp(1.92 * q);
  };
  const oreRecupero = (r, rip, max) => Math.round(Math.min(96, Math.max(12, trimp(r, rip, max) * 0.4)) / 6) * 6;
  const giorniTra = (a, b) => Math.round((pd(b) - pd(a)) / 864e5);
  const fcStima = (stima) => ({rip: stima.length ? stima[0].fc_riposo : FC_RIPOSO_IPOTESI, max: stima.length ? stima[0].fc_max : 198});

  dash.calc('recupero', {
    inputs: ['attivita', 'stima'],
    title: 'Recupero dopo l\'ultima corsa',
    description: 'Ore di recupero stimate dopo l\'ultima corsa (TRIMP di Banister x 0,4, tra 12 e 96 ore) e giorno da cui sei di nuovo pronto per una corsa impegnativa.',
    fn: (attivita, stima) => {
      const corse = attivita.filter(isRun).sort((a, b) => d3.ascending(a.data, b.data));
      if (!corse.length) return [];
      const {rip, max} = fcStima(stima), u = corse[corse.length - 1], ore = oreRecupero(u, rip, max);
      const pronto = new Date(pd(u.data).getTime() + Math.ceil(ore / 24) * 864e5);
      return [{data: u.data, km: u.km, trimp: Math.round(trimp(u, rip, max)), ore, pronto: d3.timeFormat('%Y-%m-%d')(pronto),
        stato: pronto <= oggi() ? 'recuperato, puoi correre forte' : 'ancora in recupero: oggi solo corsa facile o riposo'}];
    }
  });

  dash.calc('cuore_ultime', {
    inputs: ['attivita', 'battiti', 'stima'],
    title: 'Le ultime 5 corse con cardio, commentate',
    description: 'Per ogni corsa: efficienza (metri al minuto diviso battito medio) rispetto alla tua media, alle 4 corse con cardio prima e a quella attesa per i km corsi nelle 4 settimane prima (retta stimata su tutta la tua storia), con la quota di tempo in Z2 e sopra Z2, i giorni di riposo dalla corsa prima confrontati con le ore di recupero che quella richiedeva (TRIMP x 0,4) e le ore di recupero stimate dopo questa corsa.',
    fn: (attivita, battiti, stima) => {
      const corse = attivita.filter(isRun).sort((a, b) => d3.ascending(a.data, b.data));
      const conEf = corse.filter((r) => ef(r) != null);
      if (conEf.length < 6) return [];
      const r3 = (x) => Math.round(x * 1000) / 1000;
      const km28 = (r) => d3.sum(corse.filter((x) => x.data < r.data && (pd(r.data) - pd(x.data)) / 864e5 <= 28), (x) => +x.km);
      const pts = conEf.map((r) => [km28(r), ef(r)]), mx = d3.mean(pts, (p) => p[0]), my = d3.mean(pts, (p) => p[1]);
      const b = d3.sum(pts, (p) => (p[0] - mx) * (p[1] - my)) / (d3.sum(pts, (p) => (p[0] - mx) ** 2) || 1), a = my - b * mx;
      const max = stima.length ? stima[0].fc_max : 198, fcRip = fcStima(stima).rip;
      const facile = stima.length ? tempoPer(stima[0].vo2max, MEZZA) / (MEZZA / 1000) + 0.25 : 5.6;
      const zone = (id) => {
        const rr = battiti.filter((x) => x.id === id), tot = d3.sum(rr, (x) => x.minuti);
        if (!tot) return null;
        const quota = (lo, hi) => Math.round(d3.sum(rr.filter((x) => (x.bpm + 2.5) / max >= lo && (x.bpm + 2.5) / max < hi), (x) => x.minuti) / tot * 100);
        return {z2: quota(0.6, 0.7), z3: quota(0.7, 0.8), z4: quota(0.8, 9), sopra: quota(0.7, 9)};
      };
      return conEf.slice(-5).reverse().map((r) => {
        const i = conEf.indexOf(r), e = ef(r), prec = conEf.slice(Math.max(0, i - 4), i), mp = prec.length ? d3.mean(prec, ef) : null;
        const k = km28(r), att = a + b * k, z = zone(r.id), passo = r.minuti / r.km;
        const vsAtt = Math.round((e / att - 1) * 100), vsPrec = mp ? Math.round((e / mp - 1) * 100) : null;
        const vol = k < 0.5 ? 'quando non corri da 4 settimane' : 'con ' + String(r1(k)).replace('.', ',') + ' km nelle 4 settimane prima';
        const parti = [vsAtt >= 3 ? 'Cuore più efficiente di quanto di solito hai ' + vol + ' (' + (vsAtt > 0 ? '+' : '') + vsAtt + '%)'
          : vsAtt <= -3 ? 'Cuore meno efficiente di quanto di solito hai ' + vol + ' (' + vsAtt + '%)' : 'Efficienza in linea con quanto ti stai allenando'];
        if (vsPrec != null) parti.push(vsPrec >= 3 ? 'in crescita rispetto alle corse prima' : vsPrec <= -3 ? 'in calo rispetto alle corse prima' : 'stabile rispetto alle corse prima');
        if (z && z.sopra >= 50 && passo > facile) parti.push('quasi tutta sopra Z2 a ritmo da fondo: rallenta');
        else if (z && z.z2 >= 50) parti.push('corsa facile fatta bene, in Z2');
        const j = corse.indexOf(r), pr = j > 0 ? corse[j - 1] : null;
        const riposo = pr ? giorniTra(pr.data, r.data) : null, serviva = pr ? oreRecupero(pr, fcRip, max) : null;
        const rec = pr ? (riposo * 24 >= serviva ? 'ok' : riposo * 24 >= 0.75 * serviva ? 'quasi' : 'poco') : null;
        if (rec === 'poco') parti.push('poco riposo dalla corsa prima (' + riposo + ' g, ne servivano circa ' + serviva + ' h)' + (vsPrec != null && vsPrec <= -3 ? ': il calo può venire da lì' : ''));
        else if (rec === 'quasi') parti.push('riposo al limite dalla corsa prima (' + riposo + ' g su circa ' + serviva + ' h)');
        else if (riposo != null && riposo >= 14) parti.push(riposo + ' giorni di pausa prima: recuperato, ma pause lunghe fanno perdere forma');
        const altri = pr ? attivita.filter((x) => !isRun(x) && x.data >= pr.data && x.data < r.data && giorniTra(x.data, r.data) <= 1) : [];
        if (altri.length) parti.push('il giorno prima: ' + altri.map((x) => x.sport).join(', '));
        return {id: r.id, data: r.data, km: r.km, passo_txt: passoTxt(passo), fc_media: r.fc_media, ef: r3(e),
          riposo_g: riposo, serviva_h: serviva, recupero: rec, recupero_dopo_h: oreRecupero(r, fcRip, max),
          vs_media: Math.round((e / my - 1) * 100), vs_prec: vsPrec, km28: r1(k), atteso: r3(att), vs_atteso: vsAtt,
          z2_pct: z ? z.z2 : null, z3_pct: z ? z.z3 : null, z4_pct: z ? z.z4 : null, sopra_z2_pct: z ? z.sopra : null, commento: parti.join('; ') + '.'};
      });
    }
  });

  dash.calc('cuore_sintesi', {
    inputs: ['cuore_ultime'],
    title: 'Tendenza del cuore nelle ultime corse',
    description: 'Media delle ultime 5 corse con cardio: efficienza, scarto dalla tua media e da quella attesa per i km che fai, e tendenza (pendenza dell\'efficienza dalla più vecchia alla più recente).',
    fn: (u) => {
      if (u.length < 3) return [];
      const v = [...u].reverse(), n = v.length, mx = (n - 1) / 2, my = d3.mean(v, (r) => r.ef);
      const pend = d3.sum(v, (r, i) => (i - mx) * (r.ef - my)) / d3.sum(v, (r, i) => (i - mx) ** 2);
      return [{ef_media: Math.round(my * 1000) / 1000, vs_media: Math.round(d3.mean(u, (r) => r.vs_media)), vs_atteso: Math.round(d3.mean(u, (r) => r.vs_atteso)),
        tendenza: pend > 0.008 ? 'in miglioramento' : pend < -0.008 ? 'in calo' : 'stabile', pendenza: Math.round(pend * 1000) / 1000}];
    }
  });

  // Peso: una pesata al giorno (la prima della giornata, di solito a digiuno), da Renpho e dalle misure inserite a mano
  dash.calc('peso_giorni', {
    inputs: ['peso', 'misure'],
    title: 'Peso, una pesata al giorno',
    description: 'Per ogni giorno la prima pesata (Renpho Health o misure inserite a mano), con la media delle pesate dei 30 giorni prima e la variazione dalla pesata precedente. Le percentuali di grasso della bilancia non sono usate.',
    fn: (peso, misure) => {
      const tutte = [...(peso || []).map((r) => ({data: r.data, ora: r.ora || '', kg: +r.kg, bmi: r.bmi})),
        ...(misure || []).filter((m) => m.data && m.peso != null && m.peso !== '' && isFinite(+m.peso)).map((m) => ({data: m.data, ora: '', kg: +m.peso, bmi: null}))]
        .filter((r) => r.kg > 30 && r.kg < 250).sort((a, b) => d3.ascending(a.data + a.ora, b.data + b.ora));
      const giorni = Array.from(d3.group(tutte, (r) => r.data), ([data, v]) => ({data, ora: v[0].ora, kg: v[0].kg, bmi: v[0].bmi, pesate: v.length}));
      return giorni.map((r, i) => {
        const fin = giorni.filter((x) => x.data <= r.data && (pd(r.data) - pd(x.data)) / 864e5 < 30);
        return {...r, media30: Math.round(d3.mean(fin, (x) => x.kg) * 10) / 10, diff: i ? Math.round((r.kg - giorni[i - 1].kg) * 10) / 10 : null};
      });
    }
  });

  dash.calc('peso_kpi', {
    inputs: ['peso_giorni', 'stima', 'obiettivi'],
    title: 'Peso: dove sei e quanto manca all\'obiettivo',
    description: 'Ultimo peso, obiettivo per la mezza di Ginevra (letto dai dati criptati), kg a settimana necessari, tendenza degli ultimi 4 mesi (dalla prima all\'ultima pesata, in kg al mese), minimo e massimo, e mezza maratona stimata al peso obiettivo (regola pratica di circa 2 secondi al km per kg).',
    fn: (g, stima, obiettivi) => {
      if (!g.length) return [];
      const ob = obiettivi.length && +obiettivi[0].peso_kg > 0 ? +obiettivi[0].peso_kg : null;
      const u = g[g.length - 1], sett = Math.max(1, (pd(GARA) - oggi()) / 864e5 / 7), manca = ob == null ? null : Math.round((u.kg - ob) * 10) / 10;
      const rec = g.filter((r) => (pd(u.data) - pd(r.data)) / 864e5 <= 120);
      // variazione al mese tra la prima e l'ultima pesata degli ultimi 4 mesi (almeno 30 giorni di distanza)
      const span = rec.length ? (pd(u.data) - pd(rec[0].data)) / 864e5 : 0;
      const mese = span >= 30 ? Math.round((u.kg - rec[0].kg) / span * 30.4 * 10) / 10 : null;
      const lo = d3.least(g, (r) => r.kg), hi = d3.greatest(g, (r) => r.kg);
      const out = {ultimo: u.kg, ultima_data: u.data, giorni_fa: Math.round((oggi() - pd(u.data)) / 864e5), bmi: u.bmi, obiettivo: ob, manca,
        a_settimana: Math.round(Math.max(0, manca) / sett * 100) / 100, settimane: Math.round(sett), mese_90g: mese,
        minimo: lo.kg, minimo_data: lo.data, massimo: hi.kg, massimo_data: hi.data, pesate: g.length};
      if (stima.length && manca > 0) {
        // regola pratica: circa 2 secondi al km per ogni kg perso (se è grasso e non muscolo)
        const t = tempoPer(stima[0].vo2max, MEZZA), tOb = t - manca * 2 * (MEZZA / 1000) / 60;
        Object.assign(out, {mezza_ora: tempoTxt(t), mezza_ob: tempoTxt(tOb), mezza_ob_passo: passoTxt(tOb / (MEZZA / 1000)), sec_per_kg: Math.round(2 * MEZZA / 1000)});
      }
      out.ritmo_txt = mese == null ? '—' : Math.abs(mese) < 0.2 ? '≈ 0' : (mese > 0 ? '+' : '−') + String(Math.abs(mese)).replace('.', ',');
      if (ob == null) return [out];
      out.consiglio = manca <= 0 ? 'Sei già all\'obiettivo: mantieni.' : out.a_settimana <= 0.5
        ? 'Ritmo sostenibile: circa ' + String(out.a_settimana).replace('.', ',') + ' kg a settimana, compatibili con l\'allenamento se mangi abbastanza intorno alle corse.'
        : 'Servirebbe più di mezzo kg a settimana: troppo mentre aumenti i km. Meglio puntare a un obiettivo più vicino.';
      // previsione: quando arrivi all'obiettivo se continui al ritmo degli ultimi 4 mesi
      if (manca <= 0) { out.prev_txt = 'raggiunto'; out.prev_stato = 'ok'; }
      else if (mese == null || mese >= -0.05) { out.prev_txt = 'mai, al ritmo attuale'; out.prev_stato = 'no'; out.prev_nota = 'il peso non sta scendendo'; }
      else {
        const arrivo = new Date(pd(u.data).getTime() + manca / -mese * 30.4 * 864e5), gara = pd(GARA), scarto = Math.round((arrivo - gara) / 864e5 / 7);
        out.prev_data = iso(arrivo); out.prev_txt = d3.utcFormat('%d/%m/%Y')(arrivo);
        out.prev_stato = arrivo <= gara ? 'ok' : 'tardi';
        out.prev_nota = arrivo <= gara ? (scarto <= -2 ? Math.abs(scarto) + ' settimane prima della gara' : 'giusto in tempo per la gara')
          : scarto + ' settimane dopo la gara: servono ' + String(out.a_settimana).replace('.', ',') + ' kg a settimana';
      }
      return [out];
    }
  });

  // allenamento e peso, mese per mese
  dash.calc('peso_sport_mesi', {
    inputs: ['attivita', 'peso_giorni'],
    title: 'Ore di sport e peso medio per mese',
    description: 'Per ogni mese dalla prima pesata: ore di sport in movimento (tutti gli sport), km di corsa e peso medio delle pesate del mese (vuoto se non ti sei pesato).',
    fn: (attivita, g) => {
      if (!g.length) return [];
      const mesi = d3.utcMonth.range(d3.utcMonth.floor(pd(g[0].data)), d3.utcMonth.offset(d3.utcMonth.floor(oggi()), 1));
      const ore = d3.rollup(attivita, (v) => d3.sum(v, (r) => +r.minuti || 0) / 60, (r) => r.data.slice(0, 7));
      const km = d3.rollup(attivita.filter(isRun), (v) => d3.sum(v, (r) => +r.km), (r) => r.data.slice(0, 7));
      const kg = d3.rollup(g, (v) => d3.mean(v, (r) => r.kg), (r) => r.data.slice(0, 7));
      return mesi.map((m) => { const k = iso(m).slice(0, 7); return {mese: k, ore: r1(ore.get(k) || 0), km: r1(km.get(k) || 0), kg: kg.has(k) ? r1(kg.get(k)) : null}; });
    }
  });

  dash.calc('peso_legami', {
    inputs: ['attivita', 'peso_giorni'],
    title: 'Quanto l\'allenamento muove il peso',
    description: 'Per ogni pesata: ore di sport nei 30 giorni prima e variazione del peso al mese verso la prima pesata tra 21 e 45 giorni dopo; correlazione e kg al mese in più o in meno per ogni 5 ore di sport.',
    fn: (attivita, g) => {
      const coppie = [];
      g.forEach((r) => {
        const dopo = g.find((x) => { const gg = (pd(x.data) - pd(r.data)) / 864e5; return gg >= 21 && gg <= 45; });
        if (!dopo) return;
        const ore = d3.sum(attivita.filter((a) => { const gg = (pd(r.data) - pd(a.data)) / 864e5; return gg >= 0 && gg < 30; }), (a) => +a.minuti || 0) / 60;
        coppie.push({ore, var_mese: (dopo.kg - r.kg) / ((pd(dopo.data) - pd(r.data)) / 864e5) * 30.4});
      });
      if (coppie.length < 6) return [];
      const mx = d3.mean(coppie, (c) => c.ore), my = d3.mean(coppie, (c) => c.var_mese);
      const sxy = d3.sum(coppie, (c) => (c.ore - mx) * (c.var_mese - my)), sxx = d3.sum(coppie, (c) => (c.ore - mx) ** 2), syy = d3.sum(coppie, (c) => (c.var_mese - my) ** 2);
      const rr = sxy / Math.sqrt(sxx * syy), b = sxy / sxx;
      // confronto tra il terzo delle pesate con meno sport prima e il terzo con più sport
      const ord = [...coppie].sort((p, q) => p.ore - q.ore), n3 = Math.floor(ord.length / 3), pochi = ord.slice(0, n3), tanti = ord.slice(-n3);
      const f = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1).replace('.', ',');
      return [{coppie: coppie.length, r: Math.round(rr * 100) / 100, per5: Math.round(b * 5 * 10) / 10, per5_txt: f(b * 5),
        pochi_txt: f(d3.mean(pochi, (c) => c.var_mese)), tanti_txt: f(d3.mean(tanti, (c) => c.var_mese)),
        pochi_ore: Math.round(d3.max(pochi, (c) => c.ore)), tanti_ore: Math.round(d3.min(tanti, (c) => c.ore)),
        forza: Math.abs(rr) >= 0.5 ? 'forte' : Math.abs(rr) >= 0.3 ? 'media' : 'debole'}];
    }
  });

  dash.calc('peso_corse', {
    inputs: ['attivita', 'peso_giorni'],
    title: 'Peso ed efficienza del cuore per corsa',
    description: 'Ogni corsa con cardio (almeno 3 km, passo tra 4:15 e 7:30) con il peso della pesata più vicina entro 14 giorni; retta e correlazione tra peso ed efficienza.',
    fn: (attivita, g) => {
      if (!g.length) return [];
      const pts = attivita.filter((r) => isRun(r) && +r.km >= 3 && ef(r) != null && r.minuti / r.km >= 4.25 && r.minuti / r.km <= 7.5).map((r) => {
        const p = d3.least(g, (x) => Math.abs(pd(x.data) - pd(r.data)));
        return p && Math.abs(pd(p.data) - pd(r.data)) / 864e5 <= 14 ? {id: r.id, data: r.data, kg: p.kg, ef: Math.round(ef(r) * 1000) / 1000, passo_txt: passoTxt(r.minuti / r.km), fc: r.fc_media, km: r.km} : null;
      }).filter(Boolean);
      if (pts.length < 5) return pts.map((p) => ({...p, a: null, b: null, r: null}));
      const mx = d3.mean(pts, (p) => p.kg), my = d3.mean(pts, (p) => p.ef);
      const sxy = d3.sum(pts, (p) => (p.kg - mx) * (p.ef - my)), sxx = d3.sum(pts, (p) => (p.kg - mx) ** 2), syy = d3.sum(pts, (p) => (p.ef - my) ** 2);
      const b = sxy / sxx, a = my - b * mx, rr = Math.round(sxy / Math.sqrt(sxx * syy) * 100) / 100;
      return pts.map((p) => ({...p, a, b, r: rr, per_kg_pct: Math.round(-b / my * 1000) / 10}));
    }
  });

  dash.calc('vita_kpi', {
    inputs: ['misure', 'peso_giorni'],
    title: 'Giro vita',
    description: 'Giro vita dalle misure inserite a mano, con il peso del giorno più vicino (entro 7 giorni), variazione dalla prima misura, rapporto vita/altezza (altezza ricavata da peso e BMI della bilancia) e una lettura insieme al peso.',
    fn: (misure, pesi) => {
      const v = (misure || []).filter((m) => m.data && m.vita_cm != null && m.vita_cm !== '' && isFinite(+m.vita_cm)).sort((a, b) => d3.ascending(a.data, b.data));
      if (!v.length) return [];
      const vicino = (d) => { const p = d3.least(pesi, (x) => Math.abs(pd(x.data) - pd(d))); return p && Math.abs(pd(p.data) - pd(d)) / 864e5 <= 7 ? p : null; };
      const serie = v.map((m) => { const p = vicino(m.data); return {data: m.data, cm: +m.vita_cm, kg: p ? p.kg : null}; });
      const a = serie[0], u = serie[serie.length - 1], conBmi = [...pesi].reverse().find((x) => x.bmi);
      const altezza = conBmi ? Math.sqrt(conBmi.kg / conBmi.bmi) * 100 : null;
      const dv = Math.round((u.cm - a.cm) * 10) / 10, dk = a.kg != null && u.kg != null ? Math.round((u.kg - a.kg) * 10) / 10 : null;
      const txt = (x) => (x == null ? '—' : (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(1).replace('.', ','));
      let lettura = serie.length < 2 ? 'Prima misura salvata: rifalla tra un mese, sempre allo stesso modo.'
        : dv <= -1 && (dk == null || dk <= 0) ? 'Giro vita in calo: stai perdendo grasso, soprattutto quello addominale.'
        : dk != null && dk <= -1 && dv > -0.5 ? 'Il peso scende ma il giro vita no: potresti perdere acqua o muscolo. Mangia abbastanza proteine e non tagliare troppo.'
        : dv >= 1 ? 'Giro vita in salita: controlla alimentazione e costanza degli allenamenti.' : 'Giro vita stabile.';
      return [{ultimo: u.cm, ultima_data: u.data, primo: a.cm, prima_data: a.data, diff: dv, diff_txt: txt(dv), diff_peso_txt: txt(dk), misure: serie.length,
        vita_altezza: altezza ? Math.round(u.cm / altezza * 100) / 100 : null, lettura, serie}];
    }
  });

  dash.calc('corse_tab', {
    inputs: ['attivita'],
    title: 'Tutte le corse con le statistiche',
    description: 'Ogni corsa con settimana dell\'anno e mese (per il dettaglio del grafico anno contro anno), tempo in movimento, passo, battito, dislivello, cadenza e minuti di sosta.',
    fn: (attivita) => attivita.filter(isRun).sort((a, b) => d3.descending(a.data, b.data)).map((r) => ({
      id: r.id, data: r.data, anno: r.data.slice(0, 4), sett: settAnno(pd(r.data)), mese: +r.data.slice(5, 7), nome: r.nome,
      km: r.km, tempo_txt: durata(r.minuti), passo_txt: passoTxt(r.minuti / r.km), fc_media: r.fc_media, fc_max: r.fc_max,
      dislivello_m: r.dislivello_m, cadenza_spm: r.cadenza_spm, soste_min: r.minuti_totali ? Math.max(0, Math.round(r.minuti_totali - r.minuti)) : null
    }))
  });

  dash.calc('ultime', {
    inputs: ['attivita'],
    title: 'Ultime 10 corse',
    description: 'Le 10 corse più recenti, con passo sul tempo in movimento.',
    fn: (attivita) => attivita.filter(isRun).sort((a, b) => d3.descending(a.data, b.data)).slice(0, 10)
      .map((r) => ({id: r.id, data: r.data, km: r.km, passo_txt: passoTxt(r.minuti / r.km), fc_media: r.fc_media, cadenza_spm: r.cadenza_spm}))
  });
})();
