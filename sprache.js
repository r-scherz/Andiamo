'use strict';
// Sprachausgabe v2 – ersetzt die einfache Version aus app.js.
// - wartet, bis die Stimmen geladen sind
// - spricht nie mit einer falschen (z. B. deutschen) Stimme
// - bevorzugt hochwertige Stimmen (Natural, Online, Erweitert, Google …)
// - umgeht Browser-Fehler, die kurze Wörter abschneiden

const GUTE_STIMME = /natural|online|neural|enhanced|erweitert|premium|siri|google/i;
const BEKANNTE_STIMME = /alice|federica|luca|paola|elsa|isabella|diego|cosimo|lucia/i;
let stimmenBereit = false, aktUtt = null, sprechTimer = null, hinweisGezeigt = false;

stimmenLaden = function () {
  if (!('speechSynthesis' in window)) return [];
  const alle = speechSynthesis.getVoices();
  stimmenBereit = alle.length > 0;
  const v = alle.filter(x => (x.lang || '').toLowerCase().replace('_', '-').startsWith('it'));
  itStimme = v.find(x => x.name === st.stimme)
    || v.find(x => GUTE_STIMME.test(x.name) && /it-it/i.test(x.lang.replace('_', '-')))
    || v.find(x => GUTE_STIMME.test(x.name))
    || v.find(x => BEKANNTE_STIMME.test(x.name))
    || v[0] || null;
  return v;
};
if ('speechSynthesis' in window) {
  stimmenLaden();
  speechSynthesis.onvoiceschanged = () => { stimmenLaden(); if (tab === 'profil' && !lek) render(); };
}

function keineStimmeHinweis() {
  if (hinweisGezeigt) return;
  hinweisGezeigt = true;
  modal(`<div class="feier">🔇</div><h3>Keine italienische Stimme</h3>
    <p>Auf diesem Gerät ist keine italienische Stimme installiert. Darum bleibt die Aussprache stumm, statt falsch vorgelesen zu werden.</p>
    ${stimmeAnleitung()}`, [['Verstanden', 'gruen']]);
}
function stimmeAnleitung() {
  const ios = /iPhone|iPad|Macintosh/.test(navigator.userAgent) && 'ontouchend' in document;
  return ios
    ? `<p class="anleitung"><b>iPhone:</b> Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Italienisch → z. B. <b>Alice (Erweitert)</b> laden. Danach die App neu öffnen.</p>`
    : `<p class="anleitung"><b>Windows:</b> Einstellungen → Zeit und Sprache → Sprachausgabe → <b>Stimmen hinzufügen</b> → Italienisch installieren. Danach den Browser bzw. die App neu starten.<br><br><b>iPhone:</b> Einstellungen → Bedienungshilfen → Gesprochene Inhalte → Stimmen → Italienisch → Alice (Erweitert).</p>`;
}

sag = function (text, langsam, versuch = 0) {
  if (!('speechSynthesis' in window)) return;
  if (!itStimme) stimmenLaden();
  if (!itStimme) {
    // Stimmen kommen in manchen Browsern erst verzögert
    if (!stimmenBereit && versuch < 5) { setTimeout(() => sag(text, langsam, versuch + 1), 250); return; }
    keineStimmeHinweis();
    return;
  }
  clearTimeout(sprechTimer);
  const laeuft = speechSynthesis.speaking || speechSynthesis.pending;
  if (laeuft) speechSynthesis.cancel();
  // kurze Pause nach cancel(), sonst verschluckt Chrome den Anfang
  sprechTimer = setTimeout(() => {
    const t = text.replace(/…/g, ', ').replace(/\s+/g, ' ').trim();
    const u = new SpeechSynthesisUtterance(t);
    u.voice = itStimme;
    u.lang = itStimme.lang || 'it-IT';
    const buchstaben = t.replace(/[^a-zàèéìòù]/gi, '').length;
    u.rate = (langsam ? 0.6 : buchstaben <= 8 ? 0.8 : 0.9) * st.tempo;
    u.onend = u.onerror = () => { if (aktUtt === u) aktUtt = null; };
    aktUtt = u; // Referenz halten, sonst bricht Chrome manchmal mitten im Wort ab
    speechSynthesis.resume();
    speechSynthesis.speak(u);
  }, laeuft ? 150 : 40);
};

// Profil: Status der Stimme anzeigen
const profilAlt = profilSeite;
profilSeite = function () {
  profilAlt();
  const el = document.createElement('div');
  el.className = 'stimm-status ' + (itStimme ? 'ok' : 'fehlt');
  el.innerHTML = itStimme
    ? `🔊 Stimme: <b>${esc(itStimme.name)}</b>${GUTE_STIMME.test(itStimme.name) ? ' (hochwertig)' : ''}`
    : `🔇 <b>Keine italienische Stimme gefunden.</b>${stimmeAnleitung()}`;
  const ziel = document.querySelector('#stimme');
  if (ziel) ziel.closest('.einst').after(el);
};

// kleine Stile für Status und Anleitung
document.head.insertAdjacentHTML('beforeend', `<style>
.stimm-status { margin: .6rem 0; padding: .7rem .9rem; border-radius: 12px; font-size: .9rem; }
.stimm-status.ok { background: rgba(88,204,2,.12); border: 2px solid var(--gruen); }
.stimm-status.fehlt { background: rgba(255,75,75,.12); border: 2px solid var(--rot); }
.anleitung { text-align: left; font-size: .88rem; background: var(--karte); border: 1px solid var(--rand); border-radius: 12px; padding: .7rem .8rem; }
</style>`);

// Audio-Ausgang wach halten: Bluetooth-Kopfhörer und manche Lautsprecher
// verschlucken sonst den ersten Laut („Ciao“ → „…iao“).
let audioCtx = null;
function audioWecken() {
  try {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      audioCtx = new AC();
      const osc = audioCtx.createOscillator(), g = audioCtx.createGain();
      g.gain.value = 0.00001; // praktisch unhörbar
      osc.connect(g); g.connect(audioCtx.destination); osc.start();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch (e) {}
}
['pointerdown', 'touchstart', 'keydown'].forEach(ev => document.addEventListener(ev, audioWecken, { passive: true }));
document.addEventListener('visibilitychange', () => { if (!document.hidden && audioCtx) audioCtx.resume(); });
