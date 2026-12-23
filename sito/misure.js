// Misure inserite a mano (battito a riposo, vita, peso...) su tutti i dispositivi:
// stanno criptate in dati/misure.enc, con la stessa password e lo stesso formato di dati.enc (vedi cripta.py).
// Per leggerle basta la password del sito; per salvarle serve un token GitHub limitato a questo repository,
// che resta solo nel browser in cui lo inserisci.
(function () {
  const URL_API = 'https://api.github.com/repos/DaveBaze/report-sport/contents/dati/misure.enc';
  const TOKEN = 'report-sport-token', GIRI = 600000;
  let password = null, coda = Promise.resolve(), inPari = false;
  const chiavi = new Map();

  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const inB64 = (b) => { let s = ''; new Uint8Array(b).forEach((x) => { s += String.fromCharCode(x); }); return btoa(s); };
  const flusso = (byte, t) => new Response(new Blob([byte]).stream().pipeThrough(t)).arrayBuffer();
  const token = () => localStorage.getItem(TOKEN);
  const errore = (tipo) => Object.assign(new Error(tipo), {tipo});

  function chiave(sale, giri) {
    const k = giri + ':' + sale;
    if (!chiavi.has(k)) chiavi.set(k, crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
      .then((base) => crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(sale), iterations: giri, hash: 'SHA-256'}, base, {name: 'AES-GCM', length: 256}, false, ['encrypt', 'decrypt'])));
    return chiavi.get(k);
  }
  async function cifra(righe) {
    const sale = inB64(crypto.getRandomValues(new Uint8Array(16))), iv = crypto.getRandomValues(new Uint8Array(12));
    const corpo = await flusso(new TextEncoder().encode(JSON.stringify({misure: righe})), new CompressionStream('gzip'));
    const dati = await crypto.subtle.encrypt({name: 'AES-GCM', iv}, await chiave(sale, GIRI), corpo);
    return JSON.stringify({v: 1, iter: GIRI, salt: sale, iv: inB64(iv), dati: inB64(dati), aggiornato: new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC'});
  }
  async function decifra(testo) {
    try {
      const f = JSON.parse(testo), corpo = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(f.iv)}, await chiave(f.salt, f.iter), b64(f.dati));
      return JSON.parse(new TextDecoder().decode(await flusso(corpo, new DecompressionStream('gzip')))).misure;
    } catch (e) { throw errore('password'); }  // mai sovrascrivere un file che non si riesce ad aprire
  }

  // stesso giorno su due dispositivi: si tengono tutti i campi, e per lo stesso campo vince il salvataggio più recente
  function unisci(a, b) {
    const per = new Map();
    [...a, ...b].forEach((r) => {
      const p = per.get(r.id); if (!p) { per.set(r.id, r); return; }
      const [vecchio, nuovo] = (p.mod || '') <= (r.mod || '') ? [p, r] : [r, p];
      per.set(r.id, {...vecchio, ...nuovo});
    });
    return [...per.values()].sort((x, y) => (x.id < y.id ? -1 : 1));
  }
  const firma = (righe) => JSON.stringify(unisci(righe, []).map((r) => Object.entries(r).sort(([x], [y]) => (x < y ? -1 : 1))));

  async function chiama(opzioni) {
    const intestazioni = {Accept: 'application/vnd.github+json'};
    if (token()) intestazioni.Authorization = 'Bearer ' + token();
    let r;
    try { r = await fetch(URL_API, {cache: 'no-store', headers: intestazioni, ...opzioni}); } catch (e) { throw errore('rete'); }
    if (r.status === 401 && opzioni.method) throw errore('token');
    if (r.status === 401) {  // token scaduto: leggere si può anche senza, l'errore arriva quando si salva
      try { r = await fetch(URL_API, {cache: 'no-store', headers: {Accept: intestazioni.Accept}}); } catch (e) { throw errore('rete'); }
    }
    return r;
  }
  async function leggi() {
    const r = await chiama({});
    if (r.status === 404) return {righe: [], sha: null};
    if (r.ok) { const j = await r.json(); return {righe: await decifra(atob(j.content.replace(/\s/g, ''))), sha: j.sha}; }
    // API non disponibile (per esempio troppe richieste): la copia pubblicata va bene per leggere, non per scrivere
    const p = await fetch('dati/misure.enc', {cache: 'no-store'}).catch(() => null);
    if (p && p.ok) return {righe: await decifra(await p.text()), sha: null, soloLettura: true};
    throw errore('rete');
  }

  async function giro(forza) {
    for (let k = 0; k < 4; k++) {
      const remoto = await leggi(), righe = unisci(remoto.righe, window.Motore.misure());
      if (firma(righe) !== firma(window.Motore.misure())) window.Motore.mettiMisure(righe);
      if (firma(righe) === firma(remoto.righe) && !forza) return true;
      if (!token()) return false;
      if (remoto.soloLettura) throw errore('rete');
      const r = await chiama({method: 'PUT', body: JSON.stringify({message: 'Misure aggiornate', content: btoa(await cifra(righe)), ...(remoto.sha ? {sha: remoto.sha} : {})})});
      if (r.ok) return true;
      if (r.status === 403 || r.status === 404) throw errore('token');
      if (r.status !== 409 && r.status !== 422) throw errore('rete');
      await new Promise((ok) => setTimeout(ok, 400 * (k + 1)));  // un altro dispositivo ha appena salvato: rileggi e riprova
    }
    throw errore('rete');
  }

  const TESTI = {
    token: 'GitHub non accetta il token: è scaduto o non ha il permesso di scrittura (Contents: Read and write). Le misure restano su questo dispositivo.',
    password: 'Le misure online sono criptate con un\'altra password: non le ho toccate.',
    rete: 'Non riesco a raggiungere GitHub: le misure restano su questo dispositivo e riprovo alla prossima apertura.'
  };
  function mostra(testo, stato) {
    document.querySelectorAll('#misure-stato').forEach((p) => { p.textContent = testo; p.dataset.stato = stato; });
    document.querySelectorAll('#misure-collega').forEach((d) => { d.hidden = !!token(); });
    document.querySelectorAll('#misure-scollega').forEach((b) => { b.hidden = !token(); });
  }
  // un salvataggio alla volta
  function sincronizza(forza) {
    if (!password) return Promise.resolve(false);
    coda = coda.then(async () => {
      if (token()) mostra('Salvataggio…', 'attesa');
      try {
        inPari = await giro(forza);
        mostra(token() ? 'Salvate criptate su GitHub: le vedi su ogni dispositivo.'
          : inPari ? 'Da qui le leggi soltanto. Per salvarne di nuove su tutti i dispositivi, collega GitHub.'
          : 'Ci sono misure salvate solo su questo dispositivo: collega GitHub per vederle ovunque.', 'ok');
        return true;
      } catch (e) {
        inPari = false; if (!e.tipo) console.error('Misure', e);
        mostra(TESTI[e.tipo] || TESTI.rete, 'errore');
        return e.tipo || 'rete';
      }
    });
    return coda;
  }

  document.querySelectorAll('#form-token').forEach((form) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const campo = form.elements.token, bottone = form.querySelector('button');
    localStorage.setItem(TOKEN, campo.value.trim()); campo.value = ''; bottone.disabled = true;
    const esito = await sincronizza(true);  // scrive subito, così un token sbagliato si scopre ora
    bottone.disabled = false;
    if (esito === 'token') { localStorage.removeItem(TOKEN); mostra(TESTI.token, 'errore'); }
  }));
  document.querySelectorAll('#misure-scollega').forEach((b) => b.addEventListener('click', () => { localStorage.removeItem(TOKEN); sincronizza(); }));

  window.Misure = {
    avvia(p) { password = p; chiavi.clear(); return sincronizza(); },
    sincronizza,
    // uscendo non resta niente su questo dispositivo, tranne le misure non ancora salvate online
    esci() { localStorage.removeItem(TOKEN); if (inPari) window.Motore.svuotaMisure(); }
  };
})();
