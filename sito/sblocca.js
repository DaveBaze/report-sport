// Apre i dati criptati (dati/dati.enc) con la password, tutto dentro il browser: la password non viaggia da nessuna parte.
(function () {
  const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
  const RICORDA = 'report-corsa-password';
  const schermo = document.getElementById('sblocco');
  const form = document.getElementById('form-sblocco');
  const campo = document.getElementById('password');
  const errore = document.getElementById('errore-sblocco');
  const ricorda = document.getElementById('ricorda');

  async function decifra(password) {
    const r = await fetch('dati/dati.enc', {cache: 'no-store'});
    if (!r.ok) throw new Error('file');
    const f = await r.json();
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
    const chiave = await crypto.subtle.deriveKey({name: 'PBKDF2', salt: b64(f.salt), iterations: f.iter, hash: 'SHA-256'},
      base, {name: 'AES-GCM', length: 256}, false, ['decrypt']);
    const compresso = await crypto.subtle.decrypt({name: 'AES-GCM', iv: b64(f.iv)}, chiave, b64(f.dati));
    const testo = await new Response(new Blob([compresso]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return {dati: JSON.parse(testo), aggiornato: f.aggiornato};
  }

  // Quando sono cambiati i dati e quando GitHub ha controllato Garmin l'ultima volta, in ora locale
  const quando = (d) => {
    if (!d || isNaN(d)) return '—';
    const ora = d.toLocaleTimeString('it-IT', {hour: '2-digit', minute: '2-digit'});
    const g = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((g(new Date()) - g(d)) / 864e5);
    return (diff === 0 ? 'oggi' : diff === 1 ? 'ieri' : d.toLocaleDateString('it-IT', {day: 'numeric', month: 'short'})) + ' alle ' + ora;
  };
  const daUtc = (t) => (t ? new Date(t.replace(' UTC', 'Z').replace(' ', 'T')) : null);
  function mostraAggiornato(aggiornato) {
    const dati = daUtc(aggiornato);
    document.querySelectorAll('[data-aggiornato]').forEach((el) => { el.textContent = quando(dati); });
    const metti = (testo, vecchio, titolo) => document.querySelectorAll('[data-controllo]').forEach((el) => {
      el.textContent = testo;
      const box = el.closest('.sr-agg'); if (box) { box.classList.toggle('vecchio', vecchio); if (titolo) box.title = titolo; }
    });
    metti(quando(dati), dati && Date.now() - dati > 3 * 864e5);
    fetch('https://api.github.com/repos/DaveBaze/report-sport/actions/workflows/sincronizza.yml/runs?per_page=1&status=completed')
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        const run = j && j.workflow_runs && j.workflow_runs[0]; if (!run) return;
        const t = new Date(run.updated_at), ok = run.conclusion === 'success';
        metti(quando(t) + (ok ? '' : ' (non riuscito)'), !ok || Date.now() - t > 2 * 864e5,
          'Ultimo controllo di Garmin: ' + t.toLocaleString('it-IT') + (ok ? '' : ' - non riuscito') + '. Dati cambiati: ' + quando(dati) + '.');
      })
      .catch(() => {});
  }
  window.mostraAggiornato = mostraAggiornato;

  async function prova(password, daRicordo) {
    errore.textContent = '';
    form.querySelector('button').disabled = true;
    try {
      const {dati, aggiornato} = await decifra(password);
      if (ricorda.checked && !daRicordo) localStorage.setItem(RICORDA, password);
      schermo.hidden = true;
      mostraAggiornato(aggiornato);
      window.Motore.avvia(dati);
      window.Misure.avvia(password);
      if (location.hash) setTimeout(() => { const s = document.getElementById(location.hash.slice(1)); if (s) s.scrollIntoView(); }, 200);
    } catch (e) {
      if (daRicordo) localStorage.removeItem(RICORDA);
      errore.textContent = e.message === 'file' ? 'Non riesco a scaricare i dati. Riprova tra poco.' : 'Password sbagliata.';
      campo.value = '';
      campo.focus();
    } finally {
      form.querySelector('button').disabled = false;
    }
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); if (campo.value) prova(campo.value, false); });
  document.querySelectorAll('#esci').forEach((b) => b.addEventListener('click', () => { localStorage.removeItem(RICORDA); window.Misure.esci(); location.reload(); }));
  const salvata = localStorage.getItem(RICORDA);
  if (salvata) { ricorda.checked = true; prova(salvata, true); } else { campo.focus(); }
})();
