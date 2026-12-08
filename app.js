'use strict';
// ANDIAMO – Italienisch für den Alltag
// Daten bleiben lokal im Browser (localStorage).

const S_KEY = 'andiamo-v1';
const TAG = 86400000;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const mischen = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const zufall = a => a[Math.floor(Math.random() * a.length)];

// ---------- Datum ----------
const tagStr = (d = new Date()) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
const heute = () => tagStr();
const tagPlus = (str, n) => { const [y, m, d] = str.split('-').map(Number); return tagStr(new Date(y, m - 1, d + n)); };
const tageZwischen = (a, b) => { const [y1, m1, d1] = a.split('-').map(Number); const [y2, m2, d2] = b.split('-').map(Number); return Math.round((new Date(y2, m2 - 1, d2) - new Date(y1, m1 - 1, d1)) / TAG); };

// ---------- Phrasen-Index ----------
const ALLE = [];
EINHEITEN.forEach((e, ui) => e.phrasen.forEach((p, pi) => ALLE.push({ id: e.id + '-' + pi, ui, it: p[0], de: p[1], tipp: p[2] || '' })));
const PHR = Object.fromEntries(ALLE.map(p => [p.id, p]));
const phrasenVon = ui => ALLE.filter(p => p.ui === ui);
function teile(ui) { // Einheit in 3 Lektionen teilen
  const ps = phrasenVon(ui), n = ps.length, g = Math.ceil(n / 3);
  return [ps.slice(0, g), ps.slice(g, 2 * g), ps.slice(2 * g)];
}

// ---------- Zustand ----------
function neuerZustand() {
  return { xp: 0, tage: {}, serie: 0, besteSerie: 0, zielTag: null, freeze: 1, frost: {}, ziel: 20, karten: {}, fertig: {},
    tempo: 1, stimme: '', alleFrei: false, abz: {}, perfekt: 0, wdh: 0, start: heute(), onboard: false, uebersetzung: false };
}
let st;
try { st = Object.assign(neuerZustand(), JSON.parse(localStorage.getItem(S_KEY) || '{}')); } catch (e) { st = neuerZustand(); }
const speichern = () => { try { localStorage.setItem(S_KEY, JSON.stringify(st)); } catch (e) {} };

// ---------- Serie / Streak ----------
function serieAktualisieren() {
  if (!st.zielTag) return;
  const luecke = tageZwischen(st.zielTag, heute());
  if (luecke <= 1) return;
  const verpasst = luecke - 1;
  if (verpasst <= st.freeze) {
    for (let i = 1; i <= verpasst; i++) st.frost[tagPlus(st.zielTag, i)] = true;
    st.freeze -= verpasst;
    st.zielTag = tagPlus(heute(), -1);
    toast(`🧊 ${verpasst === 1 ? 'Ein Serienschutz hat' : verpasst + ' Serienschutze haben'} deine Serie gerettet!`);
  } else {
    if (st.serie > 0) toast('Deine Serie ist gerissen. Heute startest du neu! 💪');
    st.serie = 0;
  }
  speichern();
}
const serieAktiv = () => st.zielTag && tageZwischen(st.zielTag, heute()) <= 1 ? st.serie : 0;
const xpHeute = () => st.tage[heute()] || 0;

function xpDazu(n) {
  st.xp += n;
  st.tage[heute()] = xpHeute() + n;
  let geschafft = false;
  if (xpHeute() >= st.ziel && st.zielTag !== heute()) {
    st.serie = st.zielTag === tagPlus(heute(), -1) ? st.serie + 1 : 1;
    st.zielTag = heute();
    st.besteSerie = Math.max(st.besteSerie, st.serie);
    if (st.serie % 7 === 0 && st.freeze < 2) st.freeze++;
    geschafft = true;
  }
  abzeichenPruefen();
  speichern();
  return geschafft;
}

// ---------- Abzeichen ----------
const ABZ = [
  ['erste', '🎉', 'Erste Lektion', () => Object.keys(st.fertig).some(k => k.includes('-l'))],
  ['gespraech', '🗣️', 'Erstes Gespräch', () => Object.keys(st.fertig).some(k => k.endsWith('-d'))],
  ['s3', '🔥', '3 Tage Serie', () => st.besteSerie >= 3],
  ['s7', '🔥', '7 Tage Serie', () => st.besteSerie >= 7],
  ['s30', '🏆', '30 Tage Serie', () => st.besteSerie >= 30],
  ['p50', '📚', '50 Phrasen gelernt', () => gelernt() >= 50],
  ['p100', '🧠', '100 Phrasen gelernt', () => gelernt() >= 100],
  ['alle', '🇮🇹', 'Alle Phrasen gelernt', () => gelernt() >= ALLE.length],
  ['perfekt', '💎', '5 fehlerfreie Lektionen', () => st.perfekt >= 5],
  ['w100', '🔁', '100 Wiederholungen', () => st.wdh >= 100],
  ['dialoge', '🎭', 'Alle Gespräche geführt', () => EINHEITEN.every((e, ui) => st.fertig['u' + ui + '-d'])],
];
function abzeichenPruefen() {
  ABZ.forEach(([id, ic, name, f]) => { if (!st.abz[id] && f()) { st.abz[id] = heute(); setTimeout(() => toast(`${ic} Abzeichen: ${name}`), 400); } });
}
const gelernt = () => Object.keys(st.karten).length;

// ---------- Stärke / Wiederholung ----------
const R = id => FSRS.abrufJetzt(st.karten[id]);
const faellig = () => Object.entries(st.karten).filter(([, k]) => k.due <= Date.now()).map(([id]) => id).filter(id => PHR[id]);
function staerke(ui) {
  const ps = phrasenVon(ui);
  return ps.reduce((s, p) => s + R(p.id), 0) / ps.length;
}
function karteBewerten(id, g) { st.karten[id] = FSRS.bewerten(st.karten[id] || {}, g); }

// ---------- Sprache ----------
let itStimme = null;
function stimmenLaden() {
  if (!('speechSynthesis' in window)) return [];
  const v = speechSynthesis.getVoices().filter(x => (x.lang || '').toLowerCase().startsWith('it'));
  itStimme = v.find(x => x.name === st.stimme) || v.find(x => /Alice|Federica|Luca|Google/i.test(x.name)) || v[0] || null;
  return v;
}
if ('speechSynthesis' in window) { stimmenLaden(); speechSynthesis.onvoiceschanged = stimmenLaden; }
function sag(text, langsam) {
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text.replace(/…/g, ', '));
  u.lang = 'it-IT';
  if (itStimme) u.voice = itStimme;
  u.rate = (langsam ? 0.6 : 0.92) * st.tempo;
  speechSynthesis.speak(u);
}
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9' ]/g, ' ').replace(/\s+/g, ' ').trim();
function aehnlich(a, b) {
  a = norm(a); b = norm(b);
  if (!a || !b) return 0;
  const m = a.length, n = b.length, d = Array.from({ length: m + 1 }, (_, i) => [i]);
  for (let j = 1; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++)
    d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return 1 - d[m][n] / Math.max(m, n);
}
function nachsprechen(ziel, knopf, ausgabe) {
  if (!SR) { ausgabe.textContent = 'Spracherkennung wird von diesem Browser nicht unterstützt.'; return; }
  const r = new SR();
  r.lang = 'it-IT'; r.interimResults = false; r.maxAlternatives = 3;
  knopf.classList.add('hoert'); ausgabe.textContent = 'Sprich jetzt …';
  r.onresult = e => {
    const alt = [...e.results[0]].map(a => a.transcript);
    const best = alt.reduce((b, a) => aehnlich(a, ziel) > aehnlich(b, ziel) ? a : b, alt[0]);
    const p = Math.round(aehnlich(best, ziel) * 100);
    ausgabe.innerHTML = `${p >= 85 ? '🟢 Super!' : p >= 60 ? '🟡 Fast!' : '🔴 Nochmal probieren'} <b>${p}%</b><br><small>Verstanden: „${esc(best)}“</small>`;
  };
  r.onerror = () => { ausgabe.textContent = 'Nichts verstanden. Mikrofon erlaubt?'; };
  r.onend = () => knopf.classList.remove('hoert');
  try { r.start(); } catch (e) { knopf.classList.remove('hoert'); }
}

// ---------- UI-Helfer ----------
let tab = 'lernen';
function toast(t) {
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = t;
  document.body.appendChild(el); setTimeout(() => el.classList.add('weg'), 2600); setTimeout(() => el.remove(), 3100);
}
function modal(html, knoepfe) {
  const m = document.createElement('div'); m.className = 'modal-bg';
  m.innerHTML = `<div class="modal">${html}<div class="modal-knoepfe"></div></div>`;
  const box = m.querySelector('.modal-knoepfe');
  knoepfe.forEach(([text, cls, fn]) => { const b = document.createElement('button'); b.className = 'btn ' + (cls || ''); b.textContent = text; b.onclick = () => { m.remove(); fn && fn(); }; box.appendChild(b); });
  document.body.appendChild(m);
  return m;
}
const lautKnopf = (text, cls = '') => `<button class="laut ${cls}" data-sag="${esc(text)}" aria-label="Anhören">🔊</button>`;
document.addEventListener('click', e => {
  const b = e.target.closest('[data-sag]');
  if (b) { e.stopPropagation(); sag(b.dataset.sag, b.dataset.langsam === '1'); }
});

function kopf() {
  const z = Math.min(1, xpHeute() / st.ziel);
  $('#kopf').innerHTML = `
    <div class="kopf-item" title="Serie">🔥 <b>${serieAktiv()}</b></div>
    <div class="kopf-item" title="Serienschutz">🧊 <b>${st.freeze}</b></div>
    <div class="kopf-item" title="XP gesamt">⭐ <b>${st.xp}</b></div>
    <div class="ring" title="Tagesziel" style="--p:${z * 100}%"><span>${xpHeute()}/${st.ziel}</span></div>`;
}
function nav() {
  const f = faellig().length;
  document.querySelectorAll('#nav button').forEach(b => {
    b.classList.toggle('aktiv', b.dataset.tab === tab);
    if (b.dataset.tab === 'wiederholen') b.querySelector('.badge').textContent = f ? (f > 99 ? '99+' : f) : '';
  });
}
function zeige(t) { tab = t; window.scrollTo(0, 0); render(); }
function render() {
  kopf(); nav();
  document.body.classList.remove('vollbild');
  ({ lernen: lernpfad, wiederholen: wiederholenSeite, gespraeche: gespraecheSeite, phrasen: phrasenSeite, profil: profilSeite })[tab]();
}

// ---------- Lernpfad ----------
const einheitFrei = ui => st.alleFrei || ui === 0 || !!st.fertig['u' + (ui - 1) + '-l0'];
const knotenFrei = (ui, k) => einheitFrei(ui) && (k === 0 || !!st.fertig['u' + ui + (k === 3 ? '-l2' : '-l' + (k - 1))] || st.alleFrei);
const knotenKey = (ui, k) => 'u' + ui + (k === 3 ? '-d' : '-l' + k);
function naechsterKnoten() {
  for (let ui = 0; ui < EINHEITEN.length; ui++) for (let k = 0; k < 4; k++)
    if (knotenFrei(ui, k) && !st.fertig[knotenKey(ui, k)]) return [ui, k];
  return null;
}
function lernpfad() {
  const nk = naechsterKnoten();
  const versatz = [0, 46, 0, -46];
  let h = '';
  const f = faellig().length;
  if (f) h += `<button class="hinweis" onclick="startWiederholung()">🔁 ${f} Phrase${f > 1 ? 'n' : ''} ${f > 1 ? 'sind' : 'ist'} fällig. Jetzt wiederholen</button>`;
  EINHEITEN.forEach((e, ui) => {
    const frei = einheitFrei(ui);
    const s = Math.round(staerke(ui) * 100);
    const alleGelernt = phrasenVon(ui).every(p => st.karten[p.id]);
    h += `<section class="einheit ${frei ? '' : 'zu'}">
      <div class="einheit-kopf" style="--farbe:${farbe(ui)}">
        <div class="e-emoji">${e.emoji}</div>
        <div class="e-text"><small>Einheit ${ui + 1}</small><h2>${esc(e.titel)}</h2><p>${esc(e.info)}</p></div>
        ${frei && alleGelernt && s < 70 ? `<button class="mini" onclick="startWiederholung(${ui})">Auffrischen</button>` : ''}
      </div>
      <div class="staerke" title="Erinnerung"><div style="width:${s}%"></div></div>
      <div class="pfad">`;
    for (let k = 0; k < 4; k++) {
      const key = knotenKey(ui, k), ok = knotenFrei(ui, k), done = st.fertig[key];
      const aktiv = nk && nk[0] === ui && nk[1] === k;
      const ic = k === 3 ? '🗣️' : done ? '✓' : ok ? '★' : '🔒';
      h += `<div class="knoten-wrap" style="transform:translateX(${versatz[k]}px)">
        ${aktiv ? '<div class="start-blase">START</div>' : ''}
        <button class="knoten ${done ? 'fertig' : ''} ${ok ? '' : 'gesperrt'} ${aktiv ? 'aktiv' : ''} ${k === 3 ? 'dialog' : ''}"
          ${ok ? `onclick="${k === 3 ? `startDialog(${ui})` : `startLektion(${ui},${k})`}"` : `onclick="toast('Erst die Lektion davor abschließen 🔒')"`}
          aria-label="${k === 3 ? 'Gespräch' : 'Lektion ' + (k + 1)}">${ic}</button>
        <small>${k === 3 ? 'Gespräch' : 'Lektion ' + (k + 1)}${done > 1 ? ' ×' + done : ''}</small></div>`;
    }
    h += `</div></section>`;
  });
  h += `<p class="fuss">Buon lavoro, Ricardo! 🇮🇹</p>`;
  $('#inhalt').innerHTML = h;
  const a = document.querySelector('.knoten.aktiv');
  if (a && !lernpfad.gescrollt) { lernpfad.gescrollt = true; setTimeout(() => a.scrollIntoView({ block: 'center', behavior: 'smooth' }), 50); }
}
const FARBEN = ['#58cc02', '#1cb0f6', '#ce82ff', '#ff9600', '#ff4b4b', '#2b70c9', '#a560e8', '#00b894', '#e17055', '#6c5ce7', '#0984e3', '#d63031', '#00cec9', '#e84393', '#fdcb6e', '#55efc4'];
const farbe = ui => FARBEN[ui % FARBEN.length];

// ---------- Übungen ----------
let lek = null; // aktive Sitzung
function optionen(richtig, pool, feld, n = 4) {
  const andere = mischen(pool.filter(p => p[feld] !== richtig[feld]));
  const out = [richtig[feld]];
  for (const p of andere) { if (out.length >= n) break; if (!out.includes(p[feld])) out.push(p[feld]); }
  return mischen(out);
}
const woerter = it => it.replace(/[.,!?…]/g, '').split(/\s+/).filter(Boolean);
function uebung(p, typ, neu) {
  const pool = phrasenVon(p.ui).length >= 4 ? phrasenVon(p.ui) : ALLE;
  if (typ === 'kacheln' && (woerter(p.it).length < 2 || woerter(p.it).length > 8)) typ = 'de-it';
  const u = { p, typ, neu };
  if (typ === 'it-de' || typ === 'hoeren') u.opt = optionen(p, pool.length >= 4 ? pool : ALLE, 'de');
  if (typ === 'de-it') u.opt = optionen(p, pool, 'it');
  if (typ === 'kacheln') {
    const w = woerter(p.it);
    const extra = mischen([...new Set(pool.filter(q => q.id !== p.id).flatMap(q => woerter(q.it)))].filter(x => !w.includes(x))).slice(0, Math.min(4, Math.max(2, 8 - w.length)));
    u.kacheln = mischen([...w, ...extra]).map((t, i) => ({ t, i }));
    u.gewaehlt = [];
  }
  return u;
}
function startLektion(ui, li) {
  const teile3 = teile(ui), neu = teile3[li], frueher = teile3.slice(0, li).flat();
  const wiederholt = !!st.fertig['u' + ui + '-l' + li];
  const liste = [];
  neu.forEach(p => liste.push(uebung(p, 'it-de', !st.karten[p.id] && !wiederholt)));
  const zweite = [];
  neu.forEach(p => zweite.push(uebung(p, zufall(['de-it', 'kacheln', 'hoeren', 'kacheln']))));
  mischen(frueher).slice(0, 2).forEach(p => zweite.push(uebung(p, zufall(['de-it', 'kacheln', 'hoeren']))));
  if (ui > 0) { // eine Phrase aus früheren Einheiten
    const alt = ALLE.filter(p => p.ui < ui && st.karten[p.id]);
    if (alt.length) zweite.push(uebung(zufall(alt), zufall(['it-de', 'hoeren'])));
  }
  liste.push(...mischen(zweite));
  lek = { art: 'lektion', ui, li, liste, pos: 0, gesamt: liste.length, fehler: new Set(), richtig: 0, falsch: 0, nachgeholt: new Set() };
  uebungZeigen();
}
function lektionsRahmen(inhalt, fortschritt) {
  document.body.classList.add('vollbild');
  $('#inhalt').innerHTML = `<div class="lektion">
    <div class="lek-kopf"><button class="schliessen" onclick="abbrechen()" aria-label="Beenden">✕</button>
      <div class="balken"><div style="width:${fortschritt * 100}%"></div></div></div>
    <div class="lek-inhalt">${inhalt}</div>
    <div id="fussleiste" class="fussleiste"></div></div>`;
}
function abbrechen() {
  modal('<h3>Wirklich aufhören?</h3><p>Der Fortschritt dieser Lektion geht verloren.</p>', [['Weiterlernen', 'gruen'], ['Beenden', 'grau', () => { lek = null; render(); }]]);
}
function uebungZeigen() {
  const u = lek.liste[lek.pos];
  if (!u) return lektionFertig();
  const fort = lek.pos / lek.liste.length;
  const neuTag = u.neu ? '<span class="neu">NEU</span>' : '';
  let h = '';
  if (u.typ === 'it-de') {
    h = `<h3>${neuTag}Was bedeutet das?</h3>
      <div class="sprech">${lautKnopf(u.p.it, 'gross')}<div class="blase it">${esc(u.p.it)}</div></div>
      ${u.neu && u.p.tipp ? `<div class="tipp">💡 ${esc(u.p.tipp)}</div>` : ''}
      <div class="optionen">${u.opt.map((o, i) => `<button class="opt" data-i="${i}">${esc(o)}</button>`).join('')}</div>`;
  } else if (u.typ === 'de-it') {
    h = `<h3>Wie sagt man auf Italienisch?</h3>
      <div class="blase de">${esc(u.p.de)}</div>
      <div class="optionen">${u.opt.map((o, i) => `<button class="opt it" data-i="${i}">${esc(o)}</button>`).join('')}</div>`;
  } else if (u.typ === 'hoeren') {
    h = `<h3>Hör zu: Was wurde gesagt?</h3>
      <div class="hoer-knoepfe">${lautKnopf(u.p.it, 'riesig')}<button class="laut langsam" data-sag="${esc(u.p.it)}" data-langsam="1" aria-label="Langsam">🐢</button></div>
      <div class="optionen">${u.opt.map((o, i) => `<button class="opt" data-i="${i}">${esc(o)}</button>`).join('')}</div>`;
  } else if (u.typ === 'kacheln') {
    h = `<h3>Übersetze diesen Satz</h3>
      <div class="blase de">${esc(u.p.de)}</div>
      <div class="antwort-zeile" id="antwort"></div>
      <div class="kachel-bank" id="bank"></div>`;
  }
  lektionsRahmen(h, fort);
  if (u.typ === 'it-de') sag(u.p.it);
  if (u.typ === 'hoeren') setTimeout(() => sag(u.p.it), 250);
  if (u.typ === 'kacheln') kachelnZeichnen(u);
  else document.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    const wahl = u.opt[+b.dataset.i];
    const ok = u.typ === 'de-it' ? wahl === u.p.it : wahl === u.p.de;
    document.querySelectorAll('.opt').forEach(x => { x.disabled = true; const t = u.opt[+x.dataset.i]; if (t === (u.typ === 'de-it' ? u.p.it : u.p.de)) x.classList.add('richtig'); });
    if (!ok) b.classList.add('falsch');
    pruefErgebnis(ok, u);
  });
}
function kachelnZeichnen(u) {
  const ant = $('#antwort'), bank = $('#bank');
  ant.innerHTML = u.gewaehlt.map(k => `<button class="kachel" data-k="${k.i}">${esc(k.t)}</button>`).join('');
  bank.innerHTML = u.kacheln.map(k => `<button class="kachel ${u.gewaehlt.includes(k) ? 'leer' : ''}" data-b="${k.i}">${esc(k.t)}</button>`).join('');
  ant.querySelectorAll('.kachel').forEach(b => b.onclick = () => { u.gewaehlt = u.gewaehlt.filter(k => k.i !== +b.dataset.k); kachelnZeichnen(u); });
  bank.querySelectorAll('.kachel:not(.leer)').forEach(b => b.onclick = () => { const k = u.kacheln.find(x => x.i === +b.dataset.b); u.gewaehlt.push(k); sag(k.t); kachelnZeichnen(u); });
  $('#fussleiste').innerHTML = `<button class="btn gruen breit" ${u.gewaehlt.length ? '' : 'disabled'} id="pruefen">Prüfen</button>`;
  $('#pruefen').onclick = () => {
    const ok = norm(u.gewaehlt.map(k => k.t).join(' ')) === norm(woerter(u.p.it).join(' '));
    document.querySelectorAll('.kachel').forEach(b => b.disabled = true);
    pruefErgebnis(ok, u);
  };
}
function pruefErgebnis(ok, u) {
  if (ok) lek.richtig++; else { lek.falsch++; lek.fehler.add(u.p.id); }
  if (!ok && !lek.nachgeholt.has(u.p.id + u.typ)) { lek.nachgeholt.add(u.p.id + u.typ); lek.liste.push(uebung(u.p, u.typ === 'kacheln' ? 'kacheln' : 'de-it')); }
  if (u.typ !== 'it-de' || !ok) sag(u.p.it);
  const fl = $('#fussleiste');
  fl.className = 'fussleiste ' + (ok ? 'ok' : 'nok');
  fl.innerHTML = `<div class="feedback">
      <b>${ok ? zufall(['Richtig! 🎉', 'Perfetto! 👌', 'Bravo! 💪', 'Esatto! ✨']) : 'Nicht ganz.'}</b>
      <div class="loesung">${lautKnopf(u.p.it)} <span><b>${esc(u.p.it)}</b><br>${esc(u.p.de)}</span></div>
      ${!ok && u.p.tipp ? `<small>💡 ${esc(u.p.tipp)}</small>` : ''}
    </div><button class="btn ${ok ? 'gruen' : 'rot'} breit" id="weiter">Weiter</button>`;
  $('#weiter').onclick = () => { lek.pos++; uebungZeigen(); };
  $('#weiter').focus();
}
function lektionFertig() {
  const { ui, li } = lek;
  const key = 'u' + ui + '-l' + li;
  const neuePhr = teile(ui)[li];
  const geuebt = new Set(lek.liste.map(u => u.p.id));
  geuebt.forEach(id => {
    const k = st.karten[id], fehler = lek.fehler.has(id);
    if (!k) karteBewerten(id, fehler ? 1 : 3);
    else if (fehler) karteBewerten(id, 1);
    else if (k.due <= Date.now()) karteBewerten(id, 3);
  });
  neuePhr.forEach(p => { if (!st.karten[p.id]) karteBewerten(p.id, 3); });
  st.fertig[key] = (st.fertig[key] || 0) + 1;
  const perfekt = lek.falsch === 0;
  if (perfekt) st.perfekt++;
  const xp = 10 + (perfekt ? 5 : 0);
  ergebnis({ titel: 'Lektion geschafft!', xp, genau: Math.round(lek.richtig / (lek.richtig + lek.falsch) * 100), perfekt });
}
function ergebnis({ titel, xp, genau, perfekt, extra = '' }) {
  const vorher = serieAktiv();
  const ziel = xpDazu(xp);
  lek = null;
  document.body.classList.add('vollbild');
  $('#inhalt').innerHTML = `<div class="ergebnis">
    <div class="feier">${perfekt ? '💎' : '🎉'}</div>
    <h2>${titel}</h2>
    <div class="karten-reihe">
      <div class="stat-karte gelb"><small>XP</small><b>+${xp}</b></div>
      ${genau !== undefined ? `<div class="stat-karte gruen"><small>Genauigkeit</small><b>${genau}%</b></div>` : ''}
      <div class="stat-karte orange"><small>Serie</small><b>🔥 ${serieAktiv()}</b></div>
    </div>${extra}
    <button class="btn gruen breit" id="zurueck">Weiter</button></div>`;
  $('#zurueck').onclick = () => { tab = 'lernen'; render(); };
  if (ziel) setTimeout(() => modal(`<div class="feier">🔥</div><h3>Tagesziel geschafft!</h3><p>Deine Serie: <b>${serieAktiv()} Tag${serieAktiv() > 1 ? 'e' : ''}</b>${serieAktiv() > vorher ? ' (+1)' : ''}</p>${serieAktiv() % 7 === 0 ? '<p>🧊 Du hast einen Serienschutz verdient!</p>' : ''}`, [['Super!', 'gruen']]), 500);
}

// ---------- Gespräche ----------
function startDialog(ui) {
  const e = EINHEITEN[ui];
  lek = { art: 'dialog', ui, pos: 0, fehler: 0, zeilen: e.dialog.zeilen, verlauf: [] };
  document.body.classList.add('vollbild');
  $('#inhalt').innerHTML = `<div class="lektion">
    <div class="lek-kopf"><button class="schliessen" onclick="abbrechen()">✕</button>
      <div class="balken"><div id="dbalken" style="width:0"></div></div>
      <button class="mini" id="uebers" title="Übersetzung">DE</button></div>
    <div class="dialog-kopf">${e.emoji} <b>${esc(e.dialog.titel)}</b><small>${esc(e.dialog.ort)}</small></div>
    <div class="chat" id="chat"></div>
    <div id="fussleiste" class="fussleiste dialog-fuss"></div></div>`;
  $('#uebers').onclick = () => { st.uebersetzung = !st.uebersetzung; speichern(); document.body.classList.toggle('mit-de', st.uebersetzung); };
  document.body.classList.toggle('mit-de', st.uebersetzung);
  dialogSchritt();
}
function chatBlase(z) {
  const el = document.createElement('div');
  el.className = 'chat-zeile ' + (z[0] === 'p' ? 'links' : 'rechts');
  el.innerHTML = `${z[0] === 'p' ? '<div class="avatar">🧑🏻‍🍳</div>' : ''}<div class="blase ${z[0] === 'p' ? 'it' : 'ich'}">
    <span>${esc(z[1])}</span> ${lautKnopf(z[1])}<div class="de-zeile">${esc(z[2])}</div></div>`;
  el.querySelector('.blase').onclick = () => el.classList.toggle('zeige-de');
  $('#chat').appendChild(el);
  el.scrollIntoView({ block: 'end', behavior: 'smooth' });
}
function dialogSchritt() {
  const zs = lek.zeilen, z = zs[lek.pos];
  $('#dbalken').style.width = (lek.pos / zs.length * 100) + '%';
  const fl = $('#fussleiste');
  if (!z) {
    fl.innerHTML = `<button class="btn gruen breit" id="dfertig">Gespräch beenden</button>`;
    $('#dfertig').onclick = dialogFertig;
    return;
  }
  if (z[0] === 'p') {
    fl.innerHTML = '<div class="tippt">…</div>';
    setTimeout(() => { chatBlase(z); sag(z[1]); lek.pos++; setTimeout(dialogSchritt, 900 + z[1].length * 25); }, 500);
    return;
  }
  // Antwortmöglichkeiten: richtige + 2 falsche aus demselben Gespräch bzw. der Einheit
  const falsche = mischen([
    ...zs.filter((x, i) => x[0] === 'u' && i !== lek.pos).map(x => [x[1], x[2]]),
    ...phrasenVon(lek.ui).map(p => [p.it, p.de]),
  ].filter(x => x[0] !== z[1]));
  const opts = mischen([[z[1], z[2]], ...[...new Map(falsche.map(f => [f[0], f])).values()].slice(0, 2)]);
  fl.className = 'fussleiste dialog-fuss';
  fl.innerHTML = `<small class="frage">Was antwortest du?</small>` + opts.map((o, i) => `<button class="opt it" data-i="${i}">${esc(o[0])}<span class="opt-de">${esc(o[1])}</span></button>`).join('');
  fl.querySelectorAll('.opt').forEach(b => b.onclick = () => {
    const o = opts[+b.dataset.i];
    if (o[0] === z[1]) {
      chatBlase(z); sag(z[1]); lek.pos++;
      setTimeout(dialogSchritt, 700 + z[1].length * 20);
    } else {
      lek.fehler++;
      b.classList.add('falsch'); b.disabled = true;
      fl.classList.add('zeige-de');
      toast('Passt hier nicht ganz. Schau dir die Übersetzungen an.');
    }
  });
}
function dialogFertig() {
  const key = 'u' + lek.ui + '-d';
  st.fertig[key] = (st.fertig[key] || 0) + 1;
  const ganz = lek.zeilen.filter(z => z[0] === 'u').length;
  const xp = 15 + (lek.fehler === 0 ? 5 : 0);
  ergebnis({ titel: 'Gespräch gemeistert!', xp, genau: Math.round(ganz / (ganz + lek.fehler) * 100), perfekt: lek.fehler === 0 });
}

// ---------- Wiederholen (Karteikarten mit FSRS) ----------
function startWiederholung(ui) {
  let ids;
  if (ui !== undefined) ids = phrasenVon(ui).filter(p => st.karten[p.id]).map(p => p.id).sort((a, b) => R(a) - R(b));
  else {
    ids = faellig().sort((a, b) => st.karten[a].due - st.karten[b].due);
    if (!ids.length) ids = Object.keys(st.karten).filter(id => PHR[id]).sort((a, b) => R(a) - R(b)).slice(0, 10);
  }
  ids = ids.slice(0, 20);
  if (!ids.length) { toast('Noch nichts zum Wiederholen. Mach zuerst eine Lektion!'); return; }
  lek = { art: 'wdh', ids, pos: 0, gut: 0 };
  karteZeigen();
}
function karteZeigen() {
  const id = lek.ids[lek.pos];
  if (!id) return ergebnis({ titel: 'Wiederholung erledigt!', xp: Math.max(3, lek.ids.length), extra: `<p class="mitte">${lek.gut} von ${lek.ids.length} sofort gewusst.</p>` });
  const p = PHR[id], richtung = Math.random() < 0.5 ? 'it' : 'de';
  lektionsRahmen(`<h3>${richtung === 'it' ? 'Was bedeutet das?' : 'Wie sagt man das auf Italienisch?'}</h3>
    <div class="karte" id="karte">
      <div class="vorne">${richtung === 'it' ? `${lautKnopf(p.it)} <b class="it-text">${esc(p.it)}</b>` : `<b>${esc(p.de)}</b>`}</div>
      <div class="hinten" hidden>
        <hr>${richtung === 'it' ? `<b>${esc(p.de)}</b>` : `${lautKnopf(p.it)} <b class="it-text">${esc(p.it)}</b>`}
        ${p.tipp ? `<small>💡 ${esc(p.tipp)}</small>` : ''}
        <div class="sprechen"><button class="mic" id="mic">🎤 Nachsprechen</button><div id="micaus"></div></div>
      </div></div>
    <small class="mitte grau">${EINHEITEN[p.ui].emoji} ${esc(EINHEITEN[p.ui].titel)} · ${lek.pos + 1}/${lek.ids.length}</small>`, lek.pos / lek.ids.length);
  if (richtung === 'it') sag(p.it);
  $('#fussleiste').innerHTML = `<button class="btn blau breit" id="aufdecken">Aufdecken</button>`;
  $('#aufdecken').onclick = () => {
    document.querySelector('.hinten').hidden = false;
    if (richtung === 'de') sag(p.it);
    if (!SR) $('#mic').hidden = true;
    $('#mic').onclick = () => nachsprechen(p.it, $('#mic'), $('#micaus'));
    const k = st.karten[id];
    $('#fussleiste').innerHTML = `<div class="noten">${[[1, 'Nochmal', 'rot'], [2, 'Schwer', 'orange'], [3, 'Gut', 'gruen'], [4, 'Leicht', 'blau']]
      .map(([g, t, c]) => `<button class="btn ${c}" data-g="${g}">${t}<small>${FSRS.vorschau(k, g)}</small></button>`).join('')}</div>`;
    document.querySelectorAll('.noten button').forEach(b => b.onclick = () => {
      const g = +b.dataset.g;
      karteBewerten(id, g); st.wdh++;
      if (g >= 3) lek.gut++;
      if (g === 1) lek.ids.push(id);
      speichern(); lek.pos++; karteZeigen();
    });
  };
}
function wiederholenSeite() {
  const f = faellig().length, n = gelernt();
  const schwach = EINHEITEN.map((e, ui) => ({ e, ui, s: staerke(ui), g: phrasenVon(ui).filter(p => st.karten[p.id]).length })).filter(x => x.g > 0);
  $('#inhalt').innerHTML = `<div class="seite">
    <h1>Wiederholen</h1>
    <p class="grau">Phrasen kommen genau dann wieder, wenn du sie sonst vergessen würdest (FSRS).</p>
    <div class="gross-karte">
      <div class="zahl">${f}</div><div>fällig heute</div>
      <button class="btn gruen breit" onclick="startWiederholung()" ${n ? '' : 'disabled'}>${f ? 'Jetzt wiederholen' : 'Schwächste üben'}</button>
    </div>
    <h3>Erinnerung pro Einheit</h3>
    ${schwach.length ? schwach.map(x => `<button class="zeile" onclick="startWiederholung(${x.ui})">
      <span class="z-emoji">${x.e.emoji}</span><span class="z-text"><b>${esc(x.e.titel)}</b><small>${x.g}/${x.e.phrasen.length} gelernt</small>
      <span class="staerke klein"><span style="width:${Math.round(x.s * 100)}%;background:${x.s > .8 ? '#58cc02' : x.s > .5 ? '#ffc800' : '#ff4b4b'}"></span></span></span>
      <span class="z-proz">${Math.round(x.s * 100)}%</span></button>`).join('') : '<p class="grau">Noch nichts gelernt. Starte im Lernpfad mit der ersten Lektion.</p>'}
  </div>`;
}

// ---------- Gespräche-Seite ----------
function gespraecheSeite() {
  $('#inhalt').innerHTML = `<div class="seite"><h1>Gespräche</h1>
    <p class="grau">Rollenspiele für echte Situationen. Tippe auf eine Sprechblase für die Übersetzung.</p>
    ${EINHEITEN.map((e, ui) => `<button class="zeile" onclick="startDialog(${ui})">
      <span class="z-emoji">${e.emoji}</span><span class="z-text"><b>${esc(e.dialog.titel)}</b><small>${esc(e.dialog.ort)} · ${e.dialog.zeilen.length} Sätze</small></span>
      <span class="z-proz">${st.fertig['u' + ui + '-d'] ? '✅' : '▶'}</span></button>`).join('')}
  </div>`;
}

// ---------- Phrasen-Seite ----------
let suche = '';
function phrasenSeite() {
  $('#inhalt').innerHTML = `<div class="seite"><h1>Phrasen</h1>
    <input id="suche" type="search" placeholder="Suchen (deutsch oder italienisch) …" value="${esc(suche)}">
    <div id="liste"></div></div>`;
  $('#suche').oninput = e => { suche = e.target.value; phrasenListe(); };
  phrasenListe();
}
function phrasenListe() {
  const q = norm(suche);
  let h = '';
  EINHEITEN.forEach((e, ui) => {
    const ps = phrasenVon(ui).filter(p => !q || norm(p.it + ' ' + p.de).includes(q));
    if (!ps.length) return;
    h += `<h3>${e.emoji} ${esc(e.titel)}</h3>` + ps.map(p => {
      const r = R(p.id), k = st.karten[p.id];
      return `<div class="phrase"><span class="punkt" style="background:${!k ? '#3a3f4b' : r > .8 ? '#58cc02' : r > .5 ? '#ffc800' : '#ff4b4b'}"></span>
        <div class="ph-text"><b>${esc(p.it)}</b><small>${esc(p.de)}</small>${p.tipp ? `<small class="tipp-k">💡 ${esc(p.tipp)}</small>` : ''}</div>
        ${lautKnopf(p.it)}${SR ? `<button class="laut" data-mic="${p.id}" aria-label="Nachsprechen">🎤</button>` : ''}</div>
        <div class="micaus" id="mic-${p.id}"></div>`;
    }).join('');
  });
  $('#liste').innerHTML = h || '<p class="grau">Nichts gefunden.</p>';
  document.querySelectorAll('[data-mic]').forEach(b => b.onclick = () => nachsprechen(PHR[b.dataset.mic].it, b, document.getElementById('mic-' + b.dataset.mic)));
}

// ---------- Profil ----------
function profilSeite() {
  const stimmen = stimmenLaden();
  const woche = Array.from({ length: 7 }, (_, i) => tagPlus(heute(), i - 6));
  const max = Math.max(st.ziel, ...woche.map(d => st.tage[d] || 0));
  const kal = Array.from({ length: 28 }, (_, i) => tagPlus(heute(), i - 27));
  const wt = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
  $('#inhalt').innerHTML = `<div class="seite"><h1>Profil</h1>
    <div class="karten-reihe">
      <div class="stat-karte orange"><small>Serie</small><b>🔥 ${serieAktiv()}</b></div>
      <div class="stat-karte gelb"><small>Beste Serie</small><b>${st.besteSerie}</b></div>
      <div class="stat-karte blau"><small>XP</small><b>${st.xp}</b></div>
      <div class="stat-karte gruen"><small>Phrasen</small><b>${gelernt()}/${ALLE.length}</b></div>
    </div>
    <h3>Diese Woche</h3>
    <div class="woche">${woche.map(d => { const v = st.tage[d] || 0; const [y, m, t] = d.split('-').map(Number);
      return `<div class="w-tag"><div class="w-balken"><div style="height:${v / max * 100}%" class="${v >= st.ziel ? 'voll' : ''}"></div></div><small>${wt[new Date(y, m - 1, t).getDay()]}</small></div>`; }).join('')}</div>
    <h3>Letzte 4 Wochen</h3>
    <div class="kalender">${kal.map(d => `<div class="k-tag ${(st.tage[d] || 0) >= st.ziel ? 'voll' : st.frost[d] ? 'frost' : (st.tage[d] || 0) > 0 ? 'halb' : ''} ${d === heute() ? 'heute' : ''}" title="${d}">${st.frost[d] ? '🧊' : ''}</div>`).join('')}</div>
    <p class="legende"><span class="k-tag voll"></span> Ziel erreicht <span class="k-tag halb"></span> geübt <span class="k-tag frost"></span> geschützt</p>
    <h3>Abzeichen</h3>
    <div class="abzeichen">${ABZ.map(([id, ic, name]) => `<div class="abz ${st.abz[id] ? '' : 'aus'}"><span>${ic}</span><small>${name}</small></div>`).join('')}</div>
    <h3>Einstellungen</h3>
    <label class="einst">Tagesziel
      <select id="ziel">${[[10, 'Locker (10 XP)'], [20, 'Normal (20 XP)'], [30, 'Ernsthaft (30 XP)'], [50, 'Intensiv (50 XP)']].map(([v, t]) => `<option value="${v}" ${st.ziel === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="einst">Sprechtempo
      <select id="tempo">${[[0.75, 'Langsam'], [1, 'Normal'], [1.15, 'Schnell']].map(([v, t]) => `<option value="${v}" ${st.tempo === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
    <label class="einst">Stimme
      <select id="stimme">${stimmen.length ? stimmen.map(v => `<option ${itStimme && v.name === itStimme.name ? 'selected' : ''}>${esc(v.name)}</option>`).join('') : '<option>Standard</option>'}</select></label>
    <label class="einst">Alle Einheiten freischalten <input type="checkbox" id="frei" ${st.alleFrei ? 'checked' : ''}></label>
    <button class="btn grau breit" onclick="sag('Ciao Ricardo! Come stai?')">🔊 Stimme testen</button>
    <h3>Sicherung</h3>
    <p class="grau">Alles bleibt nur auf diesem Gerät. Mit der Sicherung kannst du den Fortschritt auf ein anderes Gerät mitnehmen.</p>
    <div class="zwei"><button class="btn blau" id="export">Sichern</button><button class="btn grau" id="import">Laden</button></div>
    <input type="file" id="datei" accept="application/json" hidden>
    <button class="btn rot-text breit" id="reset">Fortschritt löschen</button>
    <p class="fuss">Andiamo · ${ALLE.length} Phrasen in ${EINHEITEN.length} Einheiten · ${SR ? 'Spracherkennung verfügbar' : 'Ohne Spracherkennung'}</p>
  </div>`;
  $('#ziel').onchange = e => { st.ziel = +e.target.value; speichern(); kopf(); };
  $('#tempo').onchange = e => { st.tempo = +e.target.value; speichern(); };
  $('#stimme').onchange = e => { st.stimme = e.target.value; speichern(); stimmenLaden(); sag('Buongiorno!'); };
  $('#frei').onchange = e => { st.alleFrei = e.target.checked; speichern(); };
  $('#export').onclick = () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([JSON.stringify(st)], { type: 'application/json' }));
    a.download = 'andiamo-sicherung-' + heute() + '.json'; a.click();
  };
  $('#import').onclick = () => $('#datei').click();
  $('#datei').onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    f.text().then(t => { try { st = Object.assign(neuerZustand(), JSON.parse(t)); speichern(); toast('Sicherung geladen ✅'); render(); } catch (err) { toast('Datei ungültig'); } });
  };
  $('#reset').onclick = () => modal('<h3>Alles löschen?</h3><p>Serie, XP und gelernte Phrasen werden gelöscht.</p>', [['Abbrechen', 'grau'], ['Löschen', 'rot', () => { st = neuerZustand(); st.onboard = true; speichern(); render(); }]]);
}

// ---------- Start ----------
function onboarding() {
  const m = modal(`<div class="feier">🇮🇹</div><h3>Benvenuto, Ricardo!</h3>
    <p>Wie viel willst du pro Tag lernen? Eine Lektion bringt 10 bis 15 XP.</p>
    <div class="ziel-wahl">${[[10, 'Locker', '≈ 5 Min'], [20, 'Normal', '≈ 10 Min'], [30, 'Ernsthaft', '≈ 15 Min'], [50, 'Intensiv', '≈ 25 Min']]
      .map(([v, t, z]) => `<button class="zeile ${v === 20 ? 'gewaehlt' : ''}" data-z="${v}"><span class="z-text"><b>${t}</b><small>${z} am Tag</small></span><span class="z-proz">${v} XP</span></button>`).join('')}</div>`,
    [['Los geht\'s!', 'gruen', () => { st.onboard = true; speichern(); render(); }]]);
  m.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { st.ziel = +b.dataset.z; m.querySelectorAll('[data-z]').forEach(x => x.classList.toggle('gewaehlt', x === b)); });
}
document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { if (lek) { toast('Erst die Übung beenden oder mit ✕ abbrechen'); return; } zeige(b.dataset.tab); });
serieAktualisieren();
render();
if (!st.onboard) onboarding();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
