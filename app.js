/* KonsultOIT – rdzeń: pamięć, szyfrowanie, PIN, nawigacja, komponenty pól. */
'use strict';
const WERSJA_APP = '1.2.0';
const S = window.Silnik;
const H = 3600e3, MIN = 60e3, DOBA = 24 * H;
let MER = null;                 // cały plik merytoryki (meta + tresc)
let MER_OK = false;             // czy odcisk zgodny
let KLUCZ = null;               // klucz AES z PIN-u (tylko w pamięci)
let KONS = [];                  // odszyfrowane konsultacje
let UST = {};                   // ustawienia (bez danych chorych, nieszyfrowane)
let DYZUR = { start: null };
const ui = { tab: 'dyzur', ekran: null, kid: null, krok: null, param: null };
let ostatniaAktywnosc = Date.now();
let liveFns = [];
let swCzeka = null;

// ---------- Narzędzia ----------
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  if (props) for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'style') el.style.cssText = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
    if (k === 'value') el.value = v;
  }
  for (const c of kids.flat(Infinity)) { if (c == null || c === false) continue; el.append(c.nodeType ? c : document.createTextNode(String(c))); }
  return el;
}
const jest = v => v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && isNaN(v));
const liczba = s => { if (s == null) return null; const t = String(s).trim().replace(',', '.'); if (t === '' || t === '-' ) return null; const v = Number(t); return isFinite(v) ? v : null; };
function fmt(x, dec) { if (!jest(x)) return '–'; let s = dec == null ? String(S.czysc(x)) : Number(x).toFixed(dec); if (dec != null && s.includes('.')) s = s.replace(/\.?0+$/, ''); return s.replace('.', ','); }
const dwa = n => String(n).padStart(2, '0');
function godz(ts) { if (!jest(ts)) return '–'; const d = new Date(ts); return dwa(d.getHours()) + ':' + dwa(d.getMinutes()); }
function data(ts) { const d = new Date(ts); return dwa(d.getDate()) + '.' + dwa(d.getMonth() + 1) + '.' + d.getFullYear(); }
function trwanie(ms) { const m = Math.round(ms / MIN); if (m < 60) return m + ' min'; return Math.floor(m / 60) + ' h ' + (m % 60) + ' min'; }
function uuid() { const a = crypto.getRandomValues(new Uint8Array(16)); return Array.from(a, b => b.toString(16).padStart(2, '0')).join(''); }
function czasZGodziny(hhmm, odniesienie) {
  const [g, m] = hhmm.split(':').map(Number); const d = new Date(odniesienie || Date.now()); d.setHours(g, m, 0, 0);
  let ts = d.getTime(); if (ts > Date.now() + 5 * MIN) ts -= DOBA; return ts;
}

// ---------- IndexedDB ----------
const DB = {
  db: null,
  open() { return new Promise((res, rej) => { const r = indexedDB.open('konsultoit', 1); r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('dane'); }; r.onsuccess = () => { DB.db = r.result; res(); }; r.onerror = () => rej(r.error); }); },
  req(store, mode, fn) { return new Promise((res, rej) => { const t = DB.db.transaction(store, mode); const r = fn(t.objectStore(store)); t.oncomplete = () => res(r && 'result' in r ? r.result : undefined); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); }); },
  get(s, k) { return DB.req(s, 'readonly', o => o.get(k)); },
  put(s, k, v) { return DB.req(s, 'readwrite', o => o.put(v, k)); },
  del(s, k) { return DB.req(s, 'readwrite', o => o.delete(k)); },
  clear(s) { return DB.req(s, 'readwrite', o => o.clear()); },
  all(s) { return new Promise((res, rej) => { const out = []; const r = DB.db.transaction(s).objectStore(s).openCursor(); r.onsuccess = () => { const c = r.result; if (c) { out.push([c.key, c.value]); c.continue(); } else res(out); }; r.onerror = () => rej(r.error); }); }
};

// ---------- Szyfrowanie ----------
const Krypto = {
  async klucz(pin, salt) {
    const baza = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, [ 'deriveKey' ]);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: 250000, hash: 'SHA-256' }, baza, { name: 'AES-GCM', length: 256 }, false, [ 'encrypt', 'decrypt' ]);
  },
  async szyfruj(k, obj) { const iv = crypto.getRandomValues(new Uint8Array(12)); const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(obj))); return { iv, ct: new Uint8Array(ct) }; },
  async deszyfruj(k, rec) { const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: rec.iv }, k, rec.ct); return JSON.parse(new TextDecoder().decode(pt)); }
};

// ---------- Zapis ----------
// Zapis po każdym dotknięciu: najpóźniej 0,6 s od pierwszej niezapisanej zmiany, zawsze przy chowaniu aplikacji.
const doZapisu = new Set(); let zapisTimer = null, pierwszaZmiana = null;
function zapisz(k) {
  if (!k || k.id === 'narzedzia') return; k.zmieniono = Date.now(); doZapisu.add(k.id);
  // Zmiany w konsultacji zakończonej, przekazanej albo z archiwum są odnotowywane w notatce.
  const koniec = Math.max(k.zakonczono || 0, (k.przekazanie && k.przekazanie.t) || 0, k.archiwizowano || 0);
  if (k.id === ui.kid && ui.ekran === 'krok' && (k.status !== 'otwarta' || k.archiwum) && Date.now() - koniec > 60e3) {
    k.edycje = k.edycje || []; const ost = k.edycje[k.edycje.length - 1];
    if (!ost || Date.now() - ost > 10 * MIN) k.edycje.push(Date.now());
  }
  if (!pierwszaZmiana) pierwszaZmiana = Date.now();
  clearTimeout(zapisTimer); zapisTimer = setTimeout(zapiszTeraz, Date.now() - pierwszaZmiana > 600 ? 0 : 150);
}
async function zapiszTeraz() {
  clearTimeout(zapisTimer); pierwszaZmiana = null;
  if (!KLUCZ || !doZapisu.size) return;
  const ids = [ ...doZapisu ]; doZapisu.clear();
  for (const id of ids) { const k = KONS.find(x => x.id === id); if (k) await DB.put('dane', id, await Krypto.szyfruj(KLUCZ, k)); else await DB.del('dane', id); }
}
async function usunKonsultacje(id) { KONS = KONS.filter(k => k.id !== id); await DB.del('dane', id); }
async function zapiszUstawienia() { await DB.put('kv', 'ustawienia', UST); }
async function zapiszDyzur() { await DB.put('kv', 'dyzur', DYZUR); }

// ---------- Merytoryka ----------
async function wczytajMerytoryke() {
  const r = await fetch('merytoryka.json', { cache: 'no-cache' }).catch(() => fetch('merytoryka.json'));
  MER = await r.json();
  S.init(MER.tresc);
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(MER.tresc)));
  const hex = Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
  MER_OK = hex === MER.meta.odcisk;
}
function prog(nazwa) { // progi alarmowe: ustawienia lekarza albo wartości startowe z merytoryki
  const d = MER.tresc.reguly.progiAlarmowe; const u = UST.progi || {};
  return jest(u[nazwa]) ? u[nazwa] : d[nazwa];
}

// ---------- Model konsultacji ----------
function nowaKonsultacja() {
  return { id: uuid(), tryb: 'A', utworzono: Date.now(), zmieniono: Date.now(), status: 'otwarta', archiwum: false, archiwizowano: null,
    demo: false, krok: null, d: {}, wlewy: [], notatki: [], resus: null, przekazanie: null, alarmy: {} };
}
const pole = (k, key) => k.d[key] || null;
const val = (k, key) => (k.d[key] && jest(k.d[key].v)) ? k.d[key].v : null;
function ustaw(k, key, v, extra) { const old = k.d[key] || {}; k.d[key] = Object.assign({}, old, { v }, extra || {}); if (old.t == null && k.d[key].t == null) k.d[key].t = Date.now(); zapisz(k); }
function czasPola(k, key) { return k.d[key] ? k.d[key].t : null; }
function aktualna() { return KONS.find(k => k.id === ui.kid) || null; }

// Wartości laboratoryjne w jednostkach używanych przez skale (mg/dl).
function lab(k, key, rodzaj) {
  const p = pole(k, key); if (!p || !jest(p.v)) return null;
  if (!p.u || p.u === 'mg/dl') return p.v;
  if (rodzaj === 'kreatynina' && p.u === 'µmol/l') return S.przelicz('kreatynina_umol_na_mgdl', p.v);
  if (rodzaj === 'bilirubina' && p.u === 'µmol/l') return S.przelicz('bilirubina_umol_na_mgdl', p.v);
  if (rodzaj === 'glukoza' && p.u === 'mmol/l') return S.przelicz('glukoza_mmol_na_mgdl', p.v);
  if (rodzaj === 'mocznik' && p.u === 'mmol/l') return S.przelicz('mocznik_mmol_na_mgdl', p.v);
  return p.v;
}
function masaN(k) { return S.masaNalezna(val(k, 'pac.wzrost'), val(k, 'pac.plec')); }
function gcsSuma(k) { const e = val(k, 'neuro.e'), v = val(k, 'neuro.v'), m = val(k, 'neuro.m'); if (!jest(e) || !jest(v) || !jest(m) || v === 'T') return null; return Number(e) + Number(v) + Number(m); }
function fio2Ulamek(proc) { return jest(proc) ? S.czysc(proc / 100) : null; }
function wlewyZDawka(k) {
  const m = masaN(k);
  return (k.wlewy || []).map(w => {
    const dawka = w.lek === 'inny' ? null : S.dawka({ mlh: w.mlh, mg: w.mg, ml: w.ml, masa: m, sol: w.lek === 'noradrenalina' && w.sol && w.sol !== 'zasada' ? w.sol : null });
    return Object.assign({}, w, { dawka });
  });
}
function diureza(k) {
  const ml = val(k, 'diu.ml'), hh = val(k, 'diu.h'), m = masaN(k);
  const mlkgh = jest(ml) && jest(hh) && hh > 0 && m ? S.czysc(ml / m / hh) : null;
  return { ml, h: hh, mlkgh };
}
function daneSkal(k) {
  const tryb = val(k, 'par.tlenTryb');
  const tetnicza = val(k, 'gaz.probka') === 'tetnicza';
  const fio2gaz = fio2Ulamek(val(k, 'gaz.fio2')), fio2par = fio2Ulamek(val(k, 'par.fio2'));
  const uzyjGaz = tetnicza && jest(val(k, 'gaz.po2')) && jest(fio2gaz);
  const diu = diureza(k);
  return {
    teraz: Date.now(), wiek: val(k, 'pac.wiek'), plec: val(k, 'pac.plec'), masa: masaN(k),
    rr: val(k, 'par.rr'), spo2: val(k, 'par.spo2'), skalaSpO2: val(k, 'par.celSpO2') === '88-92' ? 2 : 1,
    tlen: tryb == null ? null : tryb !== 'brak', sbp: val(k, 'par.sbp'), hr: val(k, 'par.hr'), acvpu: val(k, 'par.acvpu'), temp: val(k, 'par.temp'), map: val(k, 'par.map'),
    probka: val(k, 'gaz.probka'), pao2: val(k, 'gaz.po2'), fio2: uzyjGaz ? fio2gaz : fio2par,
    fio2Szacowane: uzyjGaz ? val(k, 'gaz.fio2Szac') === 'szacowane' : val(k, 'par.fio2Szac') === 'szacowane',
    wsparcie: tryb, ecmo: val(k, 'sofa.ecmo') === 'tak', wsparcieWykluczone: val(k, 'sofa.wspWykl') === 'tak', lekiWykluczone: val(k, 'sofa.lekiWykl') === 'tak',
    mechWspomaganie: val(k, 'sofa.mech') === 'tak', lekiMajaczenia: val(k, 'neuro.lekiMaj') === 'tak', rrt: val(k, 'sofa.rrt'),
    plytki: val(k, 'wyn.plytki'), bilirubina: lab(k, 'wyn.bili', 'bilirubina'),
    kreatynina: lab(k, 'wyn.kreat', 'kreatynina'), kreatyninaTs: czasPola(k, 'wyn.kreat'),
    kreatyninaWyj: lab(k, 'wyn.kreatWyj', 'kreatynina'), kreatyninaWyjTs: val(k, 'wyn.kreatWyjData'),
    gcs: gcsSuma(k), gcsNieocenialny: val(k, 'neuro.v') === 'T', sedacja: val(k, 'neuro.sed') === 'tak', gcsPrzedSedacja: val(k, 'neuro.gcsPrzed'),
    wlewy: wlewyZDawka(k), diurezaMl: diu.ml, diurezaH: diu.h, diurezaMlKgH: diu.mlkgh,
    k: jest(val(k, 'gaz.k')) ? val(k, 'gaz.k') : val(k, 'wyn.k'), ph: val(k, 'gaz.ph'), hco3: val(k, 'gaz.hco3'),
    paco2: val(k, 'gaz.pco2'), sod: val(k, 'wyn.na'), ht: val(k, 'wyn.ht'), wbc: val(k, 'wyn.wbc'),
    mocznikMmol: S.przelicz('mocznik_mgdl_na_mmol', lab(k, 'wyn.mocznik', 'mocznik')),
    bilirubinaUmol: (pole(k, 'wyn.bili') && pole(k, 'wyn.bili').u === 'µmol/l') ? val(k, 'wyn.bili') : S.przelicz('bilirubina_mgdl_na_umol', lab(k, 'wyn.bili', 'bilirubina')),
    arf: val(k, 'kalk.arf') == null ? null : val(k, 'kalk.arf') === 'tak', przewlekla: val(k, 'kalk.przewl'), typApache: val(k, 'kalk.typApache'),
    chorobySaps: val(k, 'kalk.chorobySaps'), przyjecieSaps: val(k, 'kalk.przyjecieSaps')
  };
}

// ---------- Twarda piątka ----------
const PIATKA = [ [ 'gaz', 'GAZ' ], [ 'glu', 'GLU' ], [ 'diu', 'DIUREZA' ], [ 'neuro', 'NEURO' ], [ 'crt', 'CRT' ] ];
function piatkaStan(k, id) {
  const n = pole(k, 'piatka.' + id);
  if (n && n.niedostepne) return { stan: 'n', tekst: 'nie oceniono' };
  const R = MER.tresc.reguly;
  switch (id) {
    case 'gaz': { const ph = val(k, 'gaz.ph'); if (!jest(ph) || !val(k, 'gaz.probka')) return { stan: 'p', tekst: 'brak' };
      const ml = val(k, 'gaz.mlecz'); return { stan: jest(ml) && ml > R.mleczany.hipoperfuzjaPowyzej ? 'o' : 'z', tekst: 'pH ' + fmt(ph, 2) }; }
    case 'glu': { const g = lab(k, 'glu.v', 'glukoza'); if (!jest(g)) return { stan: 'p', tekst: 'brak' };
      return { stan: g < R.glikemia.hipoglikemiaPonizej ? 'k' : g >= R.glikemia.krytyczniLeczenieOd ? 'o' : 'z', tekst: fmt(g, 0) }; }
    case 'diu': { const d = diureza(k); if (!jest(d.mlkgh)) return { stan: 'p', tekst: 'brak' };
      return { stan: d.mlkgh < MER.tresc.reguly['kdigo.inne'].diureza.st1.ponizej ? 'o' : 'z', tekst: fmt(d.mlkgh, 2) }; }
    case 'neuro': { const e = val(k, 'neuro.e'), v = val(k, 'neuro.v'), m = val(k, 'neuro.m'); if (!jest(e) || !jest(v) || !jest(m)) return { stan: 'p', tekst: 'brak' };
      const g = gcsSuma(k); if (g == null) return { stan: 'o', tekst: 'GCS ' + e + 'T' + m };
      return { stan: g <= prog('gcsDo') ? 'k' : g < 15 ? 'o' : 'z', tekst: 'GCS ' + g }; }
    case 'crt': { const c = val(k, 'crt.s'); if (!jest(c)) return { stan: 'p', tekst: 'brak' };
      return { stan: c > R.crt.nieprawidlowyPowyzejS ? 'o' : 'z', tekst: fmt(c, 1) + ' s' }; }
  }
}
const piatkaZamknieta = k => PIATKA.every(([id]) => piatkaStan(k, id).stan !== 'p');

// ---------- Interfejs: okna ----------
function okno(tresc, opt = {}) {
  zamknijOkno();
  const nak = h('div', { class: 'nakladka', id: 'nakladka', onclick: e => { if (e.target.id === 'nakladka' && !opt.wymagane) zamknijOkno(); } },
    h('div', { class: 'okno' + (opt.alarm ? ' alarmowe' : '') }, tresc));
  document.body.append(nak);
}
function zamknijOkno() { const n = document.getElementById('nakladka'); if (n) n.remove(); }
function potwierdz(tekst, tak, opt = {}) {
  okno([ h('p', null, tekst), h('div', { class: 'wiersz' },
    h('button', { class: 'pelny', onclick: zamknijOkno }, opt.nie || 'Anuluj'),
    h('button', { class: 'pelny ' + (opt.klasa || 'glowny'), onclick: () => { zamknijOkno(); tak(); } }, opt.tak || 'Tak')) ]);
}
function komunikat(tekst) { okno([ h('p', null, tekst), h('button', { class: 'pelny glowny', onclick: zamknijOkno }, 'OK') ]); }
async function kopiuj(tekst) {
  try { await navigator.clipboard.writeText(tekst); komunikat('Skopiowano do schowka.'); }
  catch (e) { const t = h('textarea', { value: tekst, style: 'min-height:40vh' }); okno([ h('p', null, 'Zaznacz tekst i skopiuj ręcznie:'), t, h('button', { class: 'pelny', onclick: zamknijOkno }, 'Zamknij') ]); t.select(); }
}
async function udostepnij(tytul, tekst) {
  potwierdz('Treść zawiera dane pacjenta (inicjały, numer historii choroby, ID). Wysyłaj ją wyłącznie służbową pocztą szpitala, zgodnie z zasadami inspektora ochrony danych. Kontynuować?', async () => {
    if (navigator.share) { try { await navigator.share({ title: tytul, text: tekst }); } catch (e) { /* anulowane */ } }
    else kopiuj(tekst);
  }, { tak: 'Udostępnij' });
}

// ---------- Interfejs: pola formularza ----------
const ZAKRESY = { // kontrola wiarygodności wpisu (literówki, przecinek), nie progi kliniczne
  'par.rr': [ 3, 80 ], 'par.spo2': [ 40, 100 ], 'par.sbp': [ 30, 300 ], 'par.dbp': [ 10, 200 ], 'par.map': [ 20, 220 ], 'par.hr': [ 15, 260 ], 'par.temp': [ 25, 44 ],
  'par.fio2': [ 21, 100 ], 'gaz.fio2': [ 21, 100 ], 'gaz.ph': [ 6.5, 8.0 ], 'gaz.pco2': [ 5, 200 ], 'gaz.po2': [ 10, 700 ], 'gaz.hco3': [ 1, 60 ], 'gaz.be': [ -40, 40 ], 'gaz.mlecz': [ 0, 40 ], 'gaz.k': [ 1, 10 ], 'gaz.glu': [ 5, 2000 ],
  'pac.wiek': [ 16, 115 ], 'wyn.ht': [ 5, 80 ], 'wyn.wbc': [ 0.05, 300 ], 'wyn.mocznik': [ 1, 500 ], 'pac.masa': [ 25, 350 ], 'pac.wzrost': [ 100, 230 ], 'wyn.k': [ 1, 10 ], 'wyn.na': [ 90, 200 ], 'wyn.plytki': [ 1, 2000 ], 'crt.s': [ 0, 15 ]
};
function sprawdzWiarygodnosc(key, v, popraw) {
  const z = ZAKRESY[key]; if (!z || !jest(v) || (v >= z[0] && v <= z[1])) return;
  const prop = [ v / 10, v / 100, v * 10 ].find(x => x >= z[0] && x <= z[1]);
  okno([ h('p', null, 'Wartość ' + fmt(v) + ' wygląda nietypowo.' + (prop != null ? ' Czy chodziło o ' + fmt(prop) + '?' : '')),
    h('div', { class: 'wiersz' },
      h('button', { class: 'pelny', onclick: zamknijOkno }, 'Zostaw ' + fmt(v)),
      prop != null ? h('button', { class: 'pelny glowny', onclick: () => { zamknijOkno(); popraw(S.czysc(prop)); } }, 'Popraw na ' + fmt(prop)) : null) ]);
}
function przyciskCzasu(k, key) {
  const t = czasPola(k, key);
  if (!jest(val(k, key)) && !(k.d[key] && k.d[key].s)) return null;
  return h('button', { class: 'czas', onclick: () => {
    const inp = h('input', { type: 'time', value: godz(t) });
    okno([ h('p', null, 'Godzina pomiaru lub oceny'), inp, h('div', { class: 'wiersz', style: 'margin-top:10px' },
      h('button', { class: 'pelny', onclick: zamknijOkno }, 'Anuluj'),
      h('button', { class: 'pelny glowny', onclick: () => { if (inp.value) { k.d[key].t = czasZGodziny(inp.value); k.d[key].tReczny = true; zapisz(k); } zamknijOkno(); render(); } }, 'Zapisz')) ]);
  } }, 'godz. ' + godz(t) + (k.d[key] && k.d[key].tReczny ? ' ✎' : ''));
}
function fLiczba(k, key, etykieta, jedn, opt = {}) {
  const p = pole(k, key);
  const inp = h('input', { class: 'num', inputmode: opt.calk ? 'numeric' : 'decimal', value: p && jest(p.v) ? fmt(p.v) : '', placeholder: opt.ph || '', 'aria-label': etykieta });
  const ustawWart = v => { if (v == null) { delete k.d[key]; zapisz(k); } else { const stary = k.d[key]; k.d[key] = { v, t: stary && jest(stary.v) ? stary.t : Date.now(), u: (stary && stary.u) || (opt.jednostki ? opt.jednostki[0] : undefined), tReczny: stary && stary.tReczny }; zapisz(k); } };
  inp.addEventListener('input', () => { ustawWart(liczba(inp.value)); live(); });
  inp.addEventListener('change', () => { const v = liczba(inp.value); if (v != null) { sprawdzWiarygodnosc(key, v, nv => { ustawWart(nv); render(); }); sprawdzAlarm(k, key, v); } render(); });
  const krok = opt.krok || 1;
  const zm = d => { const v = (liczba(inp.value) || opt.start || 0) + d; ustawWart(S.czysc(v)); render(); };
  let jednEl = jedn ? h('span', { class: 'jedn' }, jedn) : null;
  if (opt.jednostki) {
    const u = (p && p.u) || opt.jednostki[0];
    jednEl = h('select', { style: 'width:auto;min-width:96px', onchange: e => { k.d[key] = Object.assign({}, k.d[key] || {}, { u: e.target.value }); zapisz(k); render(); } },
      opt.jednostki.map(j => h('option', { value: j, selected: j === u }, j)));
  }
  return h('div', { class: 'pole' }, h('div', { class: 'etyk' }, h('span', null, etykieta), przyciskCzasu(k, key)),
    h('div', { class: 'wiersz' }, opt.bezPM ? null : h('button', { class: 'pm', onclick: () => zm(-krok), 'aria-label': 'mniej' }, '−'), inp,
      opt.bezPM ? null : h('button', { class: 'pm', onclick: () => zm(krok), 'aria-label': 'więcej' }, '+'), jednEl),
    opt.pomoc ? h('div', { class: 'male', style: 'margin-top:4px' }, opt.pomoc) : null);
}
function fWybor(k, key, etykieta, opcje, opt = {}) {
  const v = val(k, key);
  return h('div', { class: 'pole' }, etykieta ? h('div', { class: 'etyk' }, h('span', null, etykieta), opt.czas ? przyciskCzasu(k, key) : null) : null,
    h('div', { class: 'chipy' }, opcje.map(o => { const [w, l] = Array.isArray(o) ? o : [ o, o ];
      return h('button', { class: 'chip' + (String(v) === String(w) ? ' wyb' : ''), onclick: () => {
        if (String(v) === String(w) && !opt.bezOdznaczania) delete k.d[key]; else ustaw(k, key, w);
        zapisz(k); if (opt.po) opt.po(w); render(); } }, l); })),
    opt.pomoc ? h('div', { class: 'male', style: 'margin-top:4px' }, opt.pomoc) : null);
}
function fWielo(k, key, etykieta, opcje) {
  const v = val(k, key) || [];
  return h('div', { class: 'pole' }, h('div', { class: 'etyk' }, etykieta),
    h('div', { class: 'chipy' }, opcje.map(o => h('button', { class: 'chip' + (v.includes(o) ? ' wyb' : ''), onclick: () => {
      const n = v.includes(o) ? v.filter(x => x !== o) : [ ...v, o ]; if (n.length) ustaw(k, key, n); else delete k.d[key]; zapisz(k); render(); } }, o))));
}
function fTekst(k, key, etykieta, opt = {}) {
  const p = pole(k, key);
  const el = h(opt.wiele === false ? 'input' : 'textarea', { value: p && p.v ? p.v : '', placeholder: opt.ph || '', 'aria-label': etykieta });
  el.addEventListener('input', () => { if (el.value.trim()) ustaw(k, key, el.value); else { delete k.d[key]; zapisz(k); } });
  return h('div', { class: 'pole' }, etykieta ? h('div', { class: 'etyk' }, etykieta) : null, el, opt.pomoc ? h('div', { class: 'male', style: 'margin-top:4px' }, opt.pomoc) : null);
}
function fCzas(k, key, etykieta, opt = {}) {
  const v = val(k, key);
  const inp = h('input', { type: 'time', value: jest(v) ? godz(v) : '', style: 'flex:1' });
  inp.addEventListener('change', () => { if (inp.value) ustaw(k, key, opt.przyszlosc ? czasPrzyszly(inp.value) : czasZGodziny(inp.value)); else { delete k.d[key]; zapisz(k); } render(); });
  return h('div', { class: 'pole' }, h('div', { class: 'etyk' }, etykieta, jest(v) ? h('span', { class: 'male' }, data(v)) : null),
    h('div', { class: 'wiersz' }, inp, h('button', { onclick: () => { ustaw(k, key, Date.now()); render(); } }, 'Teraz')));
}
function czasPrzyszly(hhmm) { const [g, m] = hhmm.split(':').map(Number); const d = new Date(); d.setHours(g, m, 0, 0); let ts = d.getTime(); if (ts < Date.now() - 30 * MIN) ts += DOBA; return ts; }
const POWODY = [ 'brak dostępu / sprzętu', 'chory nie współpracuje', 'nie dotyczy', 'brak czasu – stan nagły', 'inny' ];
function fTrzy(k, key, etykieta, opt = {}) {
  const p = pole(k, key) || {};
  const ust = (s) => { const n = Object.assign({}, p, { s, t: p.t || Date.now() }); if (p.s === s) { delete k.d[key]; } else k.d[key] = n; zapisz(k); render(); };
  const chip = (s, txt, kl) => h('button', { class: 'chip' + (p.s === s ? ' wyb ' + kl : ''), onclick: () => ust(s) }, (p.s === s ? (kl === 'n' ? '✓ ' : kl === 'o' ? '! ' : '– ') : '') + txt);
  const szczeg = [];
  if (p.s === 'odchylenie') {
    const t = h('textarea', { value: p.opis || '', placeholder: opt.ph || 'Opis odchylenia' });
    t.addEventListener('input', () => { k.d[key].opis = t.value; zapisz(k); });
    szczeg.push(t);
  }
  if (p.s === 'nieoceniono') {
    szczeg.push(h('div', { class: 'chipy', style: 'margin-top:6px' }, POWODY.map(r => h('button', { class: 'chip' + (p.powod === r ? ' wyb x' : ''), onclick: () => { k.d[key].powod = r; zapisz(k); render(); } }, r))));
    if (p.powod === 'inny') { const t = h('input', { value: p.powodTekst || '', placeholder: 'Powód' }); t.addEventListener('input', () => { k.d[key].powodTekst = t.value; zapisz(k); }); szczeg.push(h('div', { style: 'margin-top:6px' }, t)); }
  }
  return h('div', { class: 'pole' }, h('div', { class: 'etyk' }, h('span', null, etykieta), przyciskCzasu(k, key)),
    h('div', { class: 'chipy' }, chip('norma', opt.norma || 'Norma', 'n'), chip('odchylenie', opt.odchylenie || 'Odchylenie', 'o'), chip('nieoceniono', 'Nie oceniono', 'x')),
    szczeg.length ? h('div', { style: 'margin-top:8px' }, szczeg) : null,
    opt.pomoc ? h('div', { class: 'male', style: 'margin-top:4px' }, opt.pomoc) : null);
}
function trzyZamkniete(k, key) { const p = pole(k, key); return !!(p && p.s && (p.s !== 'nieoceniono' || p.powod)); }
function trzyTekst(k, key) {
  const p = pole(k, key); if (!p || !p.s) return 'nie oceniono (brak wpisu)';
  if (p.s === 'norma') return 'norma';
  if (p.s === 'odchylenie') return 'odchylenie' + (p.opis ? ' – ' + p.opis.trim() : '');
  return 'nie oceniono (' + (p.powod === 'inny' ? (p.powodTekst || 'inny powód') : (p.powod || 'brak powodu')) + ')';
}
function kartaInfo(id) {
  const c = MER.tresc.karty[id];
  return h('details', { class: 'karta' }, h('summary', null, 'Karta: ' + c.tytul, h('span', { class: 'region' }, c.region)),
    h('ul', null, c.punkty.map(p => h('li', null, p))), c.uwaga ? h('p', { class: 'male' }, c.uwaga) : null, h('p', { class: 'male' }, 'Źródło: ' + c.zrodlo));
}
function liveBox(fn) { const el = h('div'); liveFns.push([ el, fn ]); el.append(fn()); return el; }
function live() { liveFns.forEach(([el, fn]) => { el.replaceChildren(fn()); }); const g = document.getElementById('piatka'); if (g && ui.ekran === 'krok') g.replaceWith(paskPiatki(aktualna())); }

// ---------- Alarmy (tylko wartości zagrażające życiu) ----------
function sprawdzAlarm(k, key, v) {
  if (!k) return;
  let tekst = null;
  if (key === 'par.spo2' && v < prog('spo2Ponizej')) tekst = 'SpO2 ' + fmt(v) + '% (próg: < ' + prog('spo2Ponizej') + '%)';
  if (key === 'par.map' && v < prog('mapPonizej')) tekst = 'MAP ' + fmt(v) + ' mmHg (próg: < ' + prog('mapPonizej') + ' mmHg)';
  if (!tekst) return;
  const sygn = key + ':' + v; if (k.alarmy[sygn]) return; k.alarmy[sygn] = Date.now(); zapisz(k);
  setTimeout(() => okno([ h('h2', { class: 'kr' }, '!! Wartość zagrażająca życiu'), h('p', null, tekst),
    h('button', { class: 'pelny alarm', onclick: () => { zamknijOkno(); otworzResus(k); } }, 'Tryb resuscytacji'),
    h('button', { class: 'pelny', style: 'margin-top:8px', onclick: zamknijOkno }, 'Rozumiem, kontynuuj') ], { alarm: true }), 50);
}
function alarmGcs(k) {
  const g = gcsSuma(k); if (g == null || g > prog('gcsDo')) return;
  const sygn = 'gcs:' + g; if (k.alarmy[sygn]) return; k.alarmy[sygn] = Date.now(); zapisz(k);
  setTimeout(() => okno([ h('h2', { class: 'kr' }, '!! Wartość zagrażająca życiu'), h('p', null, 'GCS ' + g + ' (próg: ≤ ' + prog('gcsDo') + ')'),
    h('button', { class: 'pelny alarm', onclick: () => { zamknijOkno(); otworzResus(k); } }, 'Tryb resuscytacji'),
    h('button', { class: 'pelny', style: 'margin-top:8px', onclick: zamknijOkno }, 'Rozumiem, kontynuuj') ], { alarm: true }), 50);
}

// ---------- PIN, blokada ----------
async function ekranPin(tryb) {
  // tryb: 'nowy' (ustaw), 'otworz'
  let wpis = '', pierwszy = null, czekaj = 0;
  const proby = (await DB.get('kv', 'proby')) || 0;
  const app = document.getElementById('app'); app.replaceChildren();
  const kropki = h('div', { class: 'kropki' });
  const info = h('p', { class: 'pod' });
  const reset = h('div');
  const tytul = h('h1', null, 'KonsultOIT');
  const odswiez = () => { kropki.textContent = '●'.repeat(wpis.length) + '○'.repeat(6 - wpis.length); };
  const pokazReset = n => { reset.replaceChildren(n >= 3 ? h('button', { class: 'pelny', style: 'margin-top:18px', onclick: resetPin }, 'Resetuj PIN') : null); };
  if (tryb === 'nowy') info.textContent = 'Ustaw 6-cyfrowy kod PIN. Szyfruje on dane chorych w telefonie.';
  else { info.textContent = 'Wpisz kod PIN'; pokazReset(proby); }
  const nacisnij = async c => {
    if (Date.now() < czekaj) { info.textContent = 'Poczekaj ' + Math.ceil((czekaj - Date.now()) / 1000) + ' s'; return; }
    if (c === '⌫') wpis = wpis.slice(0, -1); else if (wpis.length < 6) wpis += c;
    odswiez();
    if (wpis.length < 6) return;
    if (tryb === 'nowy') {
      if (!pierwszy) { pierwszy = wpis; wpis = ''; info.textContent = 'Powtórz kod PIN'; odswiez(); return; }
      if (pierwszy !== wpis) { pierwszy = null; wpis = ''; info.textContent = 'Kody różnią się. Ustaw PIN jeszcze raz.'; odswiez(); return; }
      info.textContent = 'Zapisuję…';
      await ustawNowyPin(wpis); await poOdblokowaniu(); return;
    }
    info.textContent = 'Sprawdzam…';
    const ok = await odblokuj(wpis);
    if (ok) { await DB.put('kv', 'proby', 0); await poOdblokowaniu(); return; }
    const n = ((await DB.get('kv', 'proby')) || 0) + 1; await DB.put('kv', 'proby', n);
    wpis = ''; odswiez();
    if (n >= 3) { czekaj = Date.now() + 30e3; info.textContent = 'Błędny PIN (' + n + '). Kolejna próba za 30 s albo „Resetuj PIN”.'; }
    else info.textContent = 'Błędny PIN. Pozostałe próby przed opcją resetu: ' + (3 - n);
    pokazReset(n);
  };
  const klaw = h('div', { class: 'klaw' }, [ '1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', '⌫' ].map(c => c ? h('button', { onclick: () => nacisnij(c) }, c) : h('span')));
  app.append(h('div', { class: 'pin' }, tytul, info, kropki, klaw, reset));
  odswiez();
}
async function ustawNowyPin(pin) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  KLUCZ = await Krypto.klucz(pin, salt);
  const ver = await Krypto.szyfruj(KLUCZ, { ok: 'konsultoit' });
  await DB.put('kv', 'pin', { salt, ver });
  await DB.put('kv', 'proby', 0);
}
async function odblokuj(pin) {
  const p = await DB.get('kv', 'pin'); if (!p) return false;
  try { const k = await Krypto.klucz(pin, p.salt); const v = await Krypto.deszyfruj(k, p.ver); if (v.ok !== 'konsultoit') return false; KLUCZ = k; } catch (e) { return false; }
  const rek = await DB.all('dane');
  KONS = [];
  for (const [, r] of rek) { try { KONS.push(await Krypto.deszyfruj(KLUCZ, r)); } catch (e) { /* uszkodzony rekord */ } }
  return true;
}
function resetPin() {
  potwierdz('Reset PIN usunie wszystkie dane chorych: konsultacje i całe archiwum. Wytyczne, progi i pozostałe ustawienia zostaną. Kontynuować?', async () => {
    await DB.clear('dane'); await DB.del('kv', 'pin'); await DB.put('kv', 'proby', 0); DYZUR = { start: null }; await zapiszDyzur();
    KONS = []; KLUCZ = null; ekranPin('nowy');
  }, { tak: 'Usuń dane i ustaw nowy PIN', klasa: 'alarm' });
}
async function zablokuj() { await zapiszTeraz(); KLUCZ = null; KONS = []; zamknijOkno(); ekranPin('otworz'); }
function aktywnosc() { ostatniaAktywnosc = Date.now(); }
function sprawdzBlokade() { if (KLUCZ && Date.now() - ostatniaAktywnosc > 2 * MIN && !blokadaWylaczona()) zablokuj(); }
function blokadaWylaczona() { const k = aktualna(); return ui.ekran === 'resus' && !!(k && k.resus && !k.resus.koniec); /* Etap 3: także fazy B0–B3 */ }

async function poOdblokowaniu() {
  aktywnosc();
  porzadkujArchiwum();
  const k = KONS.filter(x => x.status === 'otwarta' && !x.archiwum && x.krok && x.krok !== 'notatka' && Date.now() - x.zmieniono < 12 * H).sort((a, b) => b.zmieniono - a.zmieniono)[0];
  if (k) { ui.tab = 'konsultacja'; ui.ekran = 'wznow'; ui.kid = k.id; } else if (!ui.tab) ui.tab = 'dyzur';
  render();
  pytajO30Dni();
}

// ---------- Archiwum: 48 h i 30 dni ----------
function porzadkujArchiwum() {
  KONS.forEach(k => { if (doArchiwum(k)) { k.archiwum = true; k.archiwizowano = Date.now(); k.powodArchiwum = 'automatycznie po 48 h'; zapisz(k); } });
}
function pytajO30Dni() {
  const stare = KONS.filter(k => k.archiwum && Date.now() - k.utworzono >= 30 * DOBA && (!k.zachowajDo || Date.now() > k.zachowajDo));
  if (!stare.length) return;
  okno([ h('h2', null, 'Archiwum starsze niż 30 dni'), h('p', null, 'Konsultacji do decyzji: ' + stare.length + '. Usunąć je z telefonu?'),
    h('button', { class: 'pelny alarm', onclick: async () => { for (const k of stare) await usunKonsultacje(k.id); zamknijOkno(); render(); } }, 'Usuń'),
    h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => { stare.forEach(k => { k.zachowajDo = Date.now() + 30 * DOBA; zapisz(k); }); zamknijOkno(); } }, 'Zachowaj kolejne 30 dni') ], { wymagane: true });
}

// ---------- Nawigacja ----------
function idzDo(tab, ekran, extra) { ui.tab = tab; ui.ekran = ekran || null; Object.assign(ui, extra || {}); render(true); }
function dolnyPasek() {
  const b = (id, ikona, tekst) => h('button', { class: ui.tab === id ? 'akt' : '', onclick: () => idzDo(id, id === 'konsultacja' && aktualna() && !aktualna().archiwum ? 'krok' : null) }, h('b', null, ikona), tekst);
  return h('nav', { class: 'dol' }, b('dyzur', '☰', 'Dyżur'), b('konsultacja', '✚', 'Konsultacja'), b('archiwum', '▤', 'Archiwum'), b('narzedzia', '⚒', 'Narzędzia'), b('ustawienia', '⚙', 'Ustawienia'));
}
function render(naGore) {
  if (!KLUCZ) return;
  const y = window.scrollY;
  liveFns = [];
  const app = document.getElementById('app');
  let widok;
  try { widok = EKRANY[ui.tab](); } catch (e) { console.error(e); widok = h('div', { class: 'tresc' }, h('div', { class: 'pasek kr' }, 'Błąd ekranu: ' + e.message)); }
  const dol = [];
  if (swCzeka && ui.ekran !== 'krok' && ui.ekran !== 'resus') dol.push(h('div', { class: 'tresc' }, h('div', { class: 'pasek inf' }, 'Dostępna nowa wersja aplikacji. ', h('button', { class: 'maly glowny', onclick: () => swCzeka.postMessage('aktualizuj') }, 'Zainstaluj'))));
  // W trakcie resuscytacji dolny pasek jest ukryty, żeby przypadkowe dotknięcie nie zamknęło ekranu z czasomierzami.
  app.replaceChildren(widok, ...dol, ui.ekran === 'resus' ? h('div', { style: 'height:20px' }) : dolnyPasek());
  window.scrollTo(0, naGore ? 0 : y);
}
const EKRANY = {}; // uzupełniane w kroki.js i ekrany.js

// ---------- Start ----------
async function start() {
  document.documentElement.dataset.motyw = 'ciemny';
  try {
    await DB.open();
    UST = (await DB.get('kv', 'ustawienia')) || {};
    DYZUR = (await DB.get('kv', 'dyzur')) || { start: null };
    ustawMotyw();
    await wczytajMerytoryke();
  } catch (e) {
    document.getElementById('app').replaceChildren(h('div', { class: 'pin' }, h('h1', null, 'KonsultOIT'), h('p', { class: 'kr' }, 'Nie udało się uruchomić aplikacji: ' + e.message)));
    return;
  }
  [ 'pointerdown', 'keydown', 'input' ].forEach(ev => document.addEventListener(ev, aktywnosc, { passive: true }));
  setInterval(sprawdzBlokade, 15e3);
  setInterval(() => { if (KLUCZ && document.visibilityState === 'visible' && !document.querySelector('input:focus,textarea:focus')) live(); }, 30e3);
  let ukryto = null;
  window.addEventListener('pagehide', () => { zapiszTeraz(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { ukryto = Date.now(); zapiszTeraz(); }
    else if (ukryto && Date.now() - ukryto > 2 * MIN && KLUCZ && !blokadaWylaczona()) zablokuj();
    else if (KLUCZ) render();
  });
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    navigator.serviceWorker.register('sw.js').then(reg => {
      const sprawdz = () => { if (reg.waiting && navigator.serviceWorker.controller) { swCzeka = reg.waiting; render(); } };
      sprawdz(); reg.addEventListener('updatefound', () => { const n = reg.installing; n && n.addEventListener('statechange', sprawdz); });
    }).catch(() => {});
    let przeladowano = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (!przeladowano) { przeladowano = true; location.reload(); } });
  }
  const pin = await DB.get('kv', 'pin');
  ekranPin(pin ? 'otworz' : 'nowy');
}
function ustawMotyw() {
  const m = UST.motyw || 'ciemny';
  document.documentElement.dataset.motyw = m === 'auto' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'jasny' : 'ciemny') : m;
}
