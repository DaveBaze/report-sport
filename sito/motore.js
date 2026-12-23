// Motore minimo della pagina: offre a calcoli.js e disegni.js le stesse funzioni della dashboard
// (dash.calc, dash.draw, dash.data...), ma con i dati decifrati nel browser.
(function () {
  const calcs = {}, draws = {}, sorgenti = {}, cache = {};
  let pronto = false;

  const CHIAVE_MISURE = 'report-corsa-misure';
  const leggiMisure = () => { try { return JSON.parse(localStorage.getItem(CHIAVE_MISURE) || '[]'); } catch (e) { return []; } };

  function data(id) {
    if (!pronto) return {status: 'loading', data: []};
    if (id === 'misure') return {status: 'ok', data: leggiMisure()};
    if (id in sorgenti) return {status: 'ok', data: sorgenti[id]};
    const c = calcs[id];
    if (!c) return {status: 'missing', data: []};
    if (!(id in cache)) {
      try { cache[id] = c.fn(...c.inputs.map((i) => data(i).data)); }
      catch (e) { console.error('Calcolo', id, e); cache[id] = []; }
    }
    return {status: 'ok', data: cache[id]};
  }

  function esegui(nome) {
    document.querySelectorAll('[data-draw="' + nome + '"]').forEach((el) => {
      try { draws[nome](el); } catch (e) { console.error('Disegno', nome, e); }
    });
  }
  const tutti = () => Object.keys(draws).forEach(esegui);

  window.dash = {
    colors: ['#2fb8ec', '#ff7f9e', '#5fe3a1', '#e9df5c', '#c08cf5', '#f59b4c', '#7f8cff', '#4fd6d0'],
    calc: (id, o) => { calcs[id] = o; },
    loader() {},
    data,
    onData() {},
    draw: (nome, fn) => { if (fn) draws[nome] = fn; else if (draws[nome]) esegui(nome); },
    params: () => ({}), setParams() {}, resetParams() {}, refresh() {},
    setLink: (id) => { try { history.replaceState(null, '', '#' + id); } catch (e) { /* niente */ } }
  };

  function mettiMisure(righe) {
    localStorage.setItem(CHIAVE_MISURE, JSON.stringify(righe));
    Object.keys(cache).forEach((k) => delete cache[k]);
    tutti();
  }

  // le misure inserite a mano: subito in questo browser, poi criptate online (misure.js)
  window.claude = {
    use: async (cosa) => cosa === 'user'
      ? {id: async () => 'io'}
      : {doc: (percorso) => ({set: async (riga) => {
          const id = percorso.split('/').pop(), prima = leggiMisure().find((r) => r.id === id) || {}, righe = leggiMisure().filter((r) => r.id !== id);
          righe.push({...prima, id, ...riga, mod: new Date().toISOString()});  // stesso giorno: aggiunge i campi nuovi senza perdere gli altri
          mettiMisure(righe);
          if (window.Misure) window.Misure.sincronizza();
        }})}
  };

  window.Motore = {
    misure: leggiMisure,
    mettiMisure,
    svuotaMisure: () => localStorage.removeItem(CHIAVE_MISURE),
    avvia(dati) {
      sorgenti.attivita = dati.attivita;
      sorgenti.battiti = dati.battiti;
      sorgenti.peso = dati.peso || [];
      sorgenti.obiettivi = dati.obiettivi ? [dati.obiettivi] : [];  // privati: stanno solo nei dati criptati
      pronto = true;
      Object.keys(cache).forEach((k) => delete cache[k]);
      tutti();
    }
  };

  let attesa = null;
  window.addEventListener('resize', () => { clearTimeout(attesa); attesa = setTimeout(() => { if (pronto) tutti(); }, 150); });
})();
