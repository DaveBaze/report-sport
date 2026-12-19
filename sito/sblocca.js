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

  async function prova(password, daRicordo) {
    errore.textContent = '';
    form.querySelector('button').disabled = true;
    try {
      const {dati, aggiornato} = await decifra(password);
      if (ricorda.checked && !daRicordo) localStorage.setItem(RICORDA, password);
      schermo.hidden = true;
      document.querySelectorAll('[data-aggiornato]').forEach((el) => { el.textContent = aggiornato || '—'; });
      window.Motore.avvia(dati);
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
  document.querySelectorAll('#esci').forEach((b) => b.addEventListener('click', () => { localStorage.removeItem(RICORDA); location.reload(); }));
  const salvata = localStorage.getItem(RICORDA);
  if (salvata) { ricorda.checked = true; prova(salvata, true); } else { campo.focus(); }
})();
