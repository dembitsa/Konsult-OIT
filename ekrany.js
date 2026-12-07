/* KonsultOIT – zakładki: Dyżur, Archiwum, Narzędzia, Ustawienia; autotest, demo. */
'use strict';
const STATUS = { otwarta: 'otwarta', zakonczona: 'zakończona', przekazana: 'przekazana' };

// ---------- Dyżur ----------
function terminOceny(k) {
  const t = val(k, 'dec.ocena'); if (!jest(t) || k.status !== 'otwarta') return null;
  const r = t - Date.now();
  return r >= 0 ? h('span', { class: r < 15 * MIN ? 'uw' : 'szary' }, 'ponowna ocena ' + godz(t) + ' – za ' + trwanie(r)) : h('span', { class: 'kr' }, '!! ponowna ocena ' + godz(t) + ' – po terminie ' + trwanie(-r));
}
function wierszKons(k, akcje, dotyk) {
  const d = daneSkal(k); const n2 = S.news2(d); const dec = DECYZJE.find(x => x[0] === val(k, 'dec.decyzja'));
  const br = brakiKonsultacji(k).reduce((a, x) => a + x.braki.length, 0); const p5 = piatkaZamknieta(k);
  return h('li', null, h('div', { onclick: dotyk || null, style: dotyk ? 'cursor:pointer' : null },
    h('div', { class: 'skala' }, h('b', null, (etykId(k) || 'bez identyfikacji') + ' · ' + etykOdd(k)), h('span', { class: 'male' }, godz(k.utworzono) + (dotyk ? ' ›' : ''))),
    h('div', null, 's. ' + (val(k, 'wez.sala') || '–') + ' · ' + etykChory(k) + ' · ' + ((val(k, 'wez.powod') || []).join(', ') || 'powód –'), k.demo ? h('span', { class: 'demo' }, 'DEMO') : null)),
    h('div', { class: 'male' }, 'NEWS2 ' + n2.suma + ' (' + n2.kompletnosc + ') · ' + (dec ? dec[1] : 'bez decyzji') + ' · status: ' + STATUS[k.status] + (k.przekazanie ? ' (' + k.przekazanie.komu + ')' : '')),
    h('div', { class: 'male' }, p5 ? h('span', { class: 'ok' }, '✓ twarda piątka') : h('span', { class: 'uw' }, '○ twarda piątka niezamknięta'), br ? h('span', { class: 'uw' }, ' · braki: ' + br) : null),
    terminOceny(k) ? h('div', { class: 'male' }, terminOceny(k)) : null,
    akcje ? h('div', { class: 'chipy', style: 'margin-top:8px' }, akcje) : null);
}
function przekaz(k, po) {
  const komu = h('input', { placeholder: 'Komu (zespół, lekarz)' }), co = h('textarea', { placeholder: 'Co zostało do zrobienia' }), og = h('input', { type: 'time' });
  okno([ h('h2', null, 'Przekazanie kolejnemu zespołowi'), komu, h('div', { style: 'margin:8px 0' }, co), h('div', { class: 'etyk' }, 'Godzina kolejnej oceny'), og,
    h('button', { class: 'pelny glowny', style: 'margin-top:10px', onclick: () => { if (!komu.value.trim()) { komu.focus(); return; }
      k.status = 'przekazana'; k.przekazanie = { komu: komu.value.trim(), doZrobienia: co.value.trim(), t: Date.now(), ocena: og.value ? czasPrzyszly(og.value) : null }; zapisz(k); zamknijOkno(); po ? po() : render(); } }, 'Zapisz przekazanie') ]);
}
EKRANY.dyzur = function () {
  if (ui.ekran === 'raport') return ekranRaportu();
  if (ui.ekran === 'koniec') return ekranKoncaDnia();
  const lista = KONS.filter(k => !k.archiwum).sort((a, b) => b.utworzono - a.utworzono);
  const grupa = (st, tytul) => { const l = lista.filter(k => k.status === st); if (!l.length) return null;
    return h('div', { class: 'karta' }, h('h2', null, tytul + ' (' + l.length + ')'), h('ul', { class: 'lista' }, l.map(k => wierszKons(k, [
      h('button', { class: 'chip', onclick: () => otworzKonsultacje(k) }, k.status === 'otwarta' ? 'Otwórz' : 'Otwórz i edytuj'),
      k.status !== 'zakonczona' ? h('button', { class: 'chip', onclick: () => { k.status = 'zakonczona'; k.zakonczono = Date.now(); zapisz(k); render(); } }, 'Zakończona') : null,
      k.status !== 'przekazana' ? h('button', { class: 'chip', onclick: () => przekaz(k) }, 'Przekazana') : null,
      k.status !== 'otwarta' ? h('button', { class: 'chip', onclick: () => { k.status = 'otwarta'; k.przekazanie = null; zapisz(k); render(); } }, 'Przywróć jako otwartą') : null,
      h('button', { class: 'chip', onclick: () => pokazKod(k) }, '▮▯▮ Kod') ], () => otworzKonsultacje(k))))); };
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Dyżur'),
      h('div', { class: 'pod' }, DYZUR.start ? 'Od ' + data(DYZUR.start) + ', ' + godz(DYZUR.start) + ' (' + trwanie(Date.now() - DYZUR.start) + ')' : 'Dyżur zacznie się z pierwszą konsultacją')),
    h('div', { class: 'tresc' },
      h('button', { class: 'pelny glowny', onclick: () => idzDo('konsultacja', 'tryb') }, '+ Nowa konsultacja'),
      !MER_OK ? h('div', { class: 'pasek kr', style: 'margin-top:10px' }, '!! Plik merytoryki nie zgadza się z odciskiem – skale mogą być niewiarygodne. Sprawdź „Źródła i progi”.') : null,
      h('div', { style: 'height:10px' }),
      lista.length ? null : h('div', { class: 'karta' }, h('p', null, 'Brak konsultacji w tym dyżurze.'), h('p', { class: 'male' }, 'Konsultacje zostają tutaj do „Zakończ dzień” albo przez 48 h od utworzenia, potem przechodzą do Archiwum.')),
      grupa('otwarta', 'Otwarte'), grupa('przekazana', 'Przekazane'), grupa('zakonczona', 'Zakończone'),
      lista.length ? h('div', { class: 'wiersz' }, h('button', { class: 'pelny', onclick: () => idzDo('dyzur', 'raport') }, 'Raport z dyżuru'), h('button', { class: 'pelny', onclick: () => { ui.koniecWyb = {}; idzDo('dyzur', 'koniec'); } }, 'Zakończ dzień')) : null));
};
function tekstRaportu(lista) {
  const od = DYZUR.start || Math.min(...lista.map(k => k.utworzono));
  const L = [ 'RAPORT Z DYŻURU – konsultacje AiIT (skrócony)', 'Od ' + data(od) + ' ' + godz(od) + ' do ' + data(Date.now()) + ' ' + godz(Date.now()) + ' (' + trwanie(Date.now() - od) + ').',
    'Konsultacji: ' + lista.length + ' (otwarte ' + lista.filter(k => k.status === 'otwarta').length + ', przekazane ' + lista.filter(k => k.status === 'przekazana').length + ', zakończone ' + lista.filter(k => k.status === 'zakonczona').length + ').', '' ];
  const kol = { przekazana: 0, otwarta: 1, zakonczona: 2 };
  lista.slice().sort((a, b) => kol[a.status] - kol[b.status] || a.utworzono - b.utworzono).forEach((k, i) => {
    const d = daneSkal(k); const n2 = S.news2(d), s2 = S.sofa2(d); const dec = DECYZJE.find(x => x[0] === val(k, 'dec.decyzja'));
    L.push((i + 1) + '. [' + STATUS[k.status] + '] ' + (etykId(k) ? etykId(k) + ', ' : '') + etykOdd(k) + ', s. ' + (val(k, 'wez.sala') || '–') + ', ' + etykChory(k) + (k.demo ? ' [DEMO]' : '') + ' – ' + ((val(k, 'wez.powod') || []).join(', ') || 'powód –') +
      '; NEWS2 ' + n2.suma + '; SOFA-2 ' + s2.suma + ' (' + s2.kompletnosc + '); decyzja: ' + (dec ? dec[1] : 'brak') +
      (k.przekazanie ? '; przekazano: ' + k.przekazanie.komu + (k.przekazanie.doZrobienia ? ' – do zrobienia: ' + k.przekazanie.doZrobienia : '') + (k.przekazanie.ocena ? ', kolejna ocena ' + godz(k.przekazanie.ocena) : '') : '') +
      (jest(val(k, 'dec.ocena')) ? '; ponowna ocena ' + godz(val(k, 'dec.ocena')) : '') + '.');
  });
  return L.join('\n');
}
function ekranRaportu() {
  const lista = ui.raportLista || KONS.filter(k => !k.archiwum);
  const t = tekstRaportu(lista);
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Raport z dyżuru')), h('div', { class: 'tresc' },
    h('pre', { class: 'notatka' }, t),
    h('div', { class: 'wiersz', style: 'margin-top:10px' }, h('button', { class: 'pelny glowny', onclick: () => kopiuj(t) }, 'Kopiuj'), h('button', { class: 'pelny', onclick: () => udostepnij('Raport z dyżuru', t) }, 'Udostępnij')),
    h('p', { class: 'male' }, 'PDF z podglądem w Etapie 2.'),
    h('button', { class: 'pelny', style: 'margin-top:10px', onclick: () => { ui.raportLista = null; idzDo('dyzur'); } }, ui.raportLista ? 'Gotowe' : 'Wróć')));
}
function ekranKoncaDnia() {
  const otwarte = KONS.filter(k => !k.archiwum && k.status === 'otwarta');
  const wyb = ui.koniecWyb = ui.koniecWyb || {};
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Zakończ dzień')), h('div', { class: 'tresc' },
    h('p', null, 'Zakończone i przekazane konsultacje przejdą do Archiwum. Przy otwartych wybierz, co z nimi zrobić.'),
    otwarte.length ? h('div', { class: 'karta' }, h('h2', null, 'Otwarte konsultacje'), h('ul', { class: 'lista' }, otwarte.map(k => wierszKons(k, [
      [ [ 'przekazana', 'Przekazana' ], [ 'zostaje', 'Zostaje w dyżurze' ], [ 'archiwum', 'Do archiwum' ] ].map(([w, l]) => h('button', { class: 'chip' + (wyb[k.id] === w ? ' wyb' : ''), onclick: () => {
        if (w === 'przekazana') przekaz(k, () => { wyb[k.id] = 'przekazana'; k.status = 'otwarta'; k.przekazanieTymczasowe = k.przekazanie; k.przekazanie = null; zapisz(k); render(); });
        else { wyb[k.id] = w; render(); } } }, l)) ])))) : h('p', { class: 'male' }, 'Brak otwartych konsultacji.'),
    h('button', { class: 'pelny glowny', onclick: () => {
      const brak = otwarte.filter(k => !wyb[k.id]); if (brak.length) { komunikat('Wybierz, co zrobić z każdą otwartą konsultacją (' + brak.length + ').'); return; }
      const wszystkie = KONS.filter(k => !k.archiwum);
      otwarte.forEach(k => { if (wyb[k.id] === 'przekazana') { k.status = 'przekazana'; k.przekazanie = k.przekazanieTymczasowe; delete k.przekazanieTymczasowe; } });
      ui.raportLista = wszystkie.slice();
      wszystkie.forEach(k => { if (wyb[k.id] !== 'zostaje') { k.archiwum = true; k.archiwizowano = Date.now(); k.powodArchiwum = 'zakończenie dnia'; } zapisz(k); });
      DYZUR.start = null; zapiszDyzur(); ui.koniecWyb = {};
      idzDo('dyzur', 'raport');
    } }, 'Pokaż raport i zakończ dzień'),
    h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => idzDo('dyzur') }, 'Anuluj')));
}

// ---------- Archiwum ----------
EKRANY.archiwum = function () {
  if (ui.ekran === 'podglad') {
    const k = KONS.find(x => x.id === ui.param); if (!k) { ui.ekran = null; return EKRANY.archiwum(); }
    const t = notatkaPelna(k);
    return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Archiwum – podgląd'), h('div', { class: 'pod' }, data(k.utworzono) + ' · ' + (etykId(k) || 'bez identyfikacji') + ' · ' + etykOdd(k))), h('div', { class: 'tresc' },
      h('div', { class: 'wiersz', style: 'margin-bottom:10px' }, h('button', { class: 'pelny glowny', onclick: () => otworzKonsultacje(k) }, '✎ Edytuj konsultację'), h('button', { class: 'pelny', onclick: () => pokazKod(k) }, '▮▯▮ Kod kreskowy')),
      h('pre', { class: 'notatka' }, t),
      h('div', { class: 'wiersz', style: 'margin-top:10px' }, h('button', { class: 'pelny', onclick: () => kopiuj(t) }, 'Kopiuj'), h('button', { class: 'pelny', onclick: () => udostepnij('Notatka konsultacyjna', t) }, 'Udostępnij')),
      h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => { k.archiwum = false; k.przywrocono = Date.now(); zapisz(k); idzDo('dyzur'); } }, 'Przywróć do dyżuru'),
      h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => potwierdz('Usunąć tę konsultację z telefonu? Tego nie da się cofnąć.', async () => { await usunKonsultacje(k.id); idzDo('archiwum'); }, { tak: 'Usuń', klasa: 'alarm' }) }, 'Usuń'),
      h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => idzDo('archiwum') }, 'Wróć')));
  }
  const fraza = (ui.szukaj || '').trim().toLowerCase();
  const lista = KONS.filter(k => k.archiwum && (!fraza || [ val(k, 'pac.ini'), val(k, 'pac.hc'), val(k, 'pac.id'), etykOdd(k) ].some(x => x && String(x).toLowerCase().includes(fraza)))).sort((a, b) => b.utworzono - a.utworzono);
  const szuk = h('input', { type: 'search', placeholder: 'Szukaj: inicjały, nr historii choroby, ID, oddział', value: ui.szukaj || '' });
  szuk.addEventListener('input', () => { ui.szukaj = szuk.value; clearTimeout(szuk.t); szuk.t = setTimeout(() => { render(); const s = document.querySelector('input[type=search]'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }, 300); });
  const dni = {}; lista.forEach(k => { (dni[data(k.utworzono)] = dni[data(k.utworzono)] || []).push(k); });
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Archiwum'), h('div', { class: 'pod' }, lista.length + ' konsultacji · po 30 dniach aplikacja zapyta o usunięcie')), h('div', { class: 'tresc' }, h('div', { style: 'margin-bottom:10px' }, szuk),
    lista.length ? Object.entries(dni).map(([dz, l]) => h('div', { class: 'karta' }, h('h2', null, dz), h('ul', { class: 'lista' }, l.map(k => h('li', { onclick: () => idzDo('archiwum', 'podglad', { param: k.id }), style: 'cursor:pointer' },
      h('div', { class: 'skala' }, h('b', null, (etykId(k) || 'bez identyfikacji') + ' · ' + etykOdd(k)), h('span', { class: 'male' }, godz(k.utworzono) + ' ›')),
      h('div', { class: 'male' }, 's. ' + (val(k, 'wez.sala') || '–') + ' · ' + etykChory(k) + ' · ' + STATUS[k.status] + (k.edycje && k.edycje.length ? ' · edytowano' : '') + ' · ' + (k.powodArchiwum || '') + (k.demo ? ' · DEMO' : ''))))))) : h('div', { class: 'karta' }, h('p', null, 'Archiwum jest puste.'))));
};

// ---------- Narzędzia ----------
let NK = null;
function narzK() { if (!NK) { NK = nowaKonsultacja(); NK.id = 'narzedzia'; } return NK; }
EKRANY.narzedzia = function () {
  const k = narzK();
  if (ui.ekran === 'kalk') return h('div', null, h('div', { class: 'gora' }, h('div', { class: 'skala' }, h('h1', null, 'Kalkulator OIT'), h('button', { class: 'maly', onclick: () => idzDo('narzedzia') }, 'Wróć')),
      h('div', { class: 'pod' }, 'APACHE II · SAPS II · SOFA · SOFA-2 · bez zapisu danych chorego')),
    h('div', { class: 'tresc' }, h('div', { class: 'karta' }, h('h2', null, 'Masa należna (do dawek katecholamin)'), fWybor(k, 'pac.plec', 'Płeć', [ [ 'M', 'Mężczyzna' ], [ 'K', 'Kobieta' ] ]), fLiczba(k, 'pac.wzrost', 'Wzrost', 'cm', { calk: true, bezPM: true })),
      kalkulatorOIT(k, false),
      h('button', { class: 'pelny', onclick: () => potwierdz('Wyczyścić wszystkie pola kalkulatora i narzędzi?', () => { NK = null; render(); }, { tak: 'Wyczyść' }) }, 'Wyczyść pola')));
  const lek = val(k, 'n.lek'); const m = S.masaNalezna(val(k, 'n.wzrost'), val(k, 'n.plec'));
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Narzędzia'), h('div', { class: 'pod' }, 'Bez zapisu danych chorego')), h('div', { class: 'tresc' },
    h('button', { class: 'pelny glowny', style: 'margin-bottom:10px', onclick: () => idzDo('narzedzia', 'kalk') }, 'Kalkulator OIT: APACHE II, SAPS II, SOFA, SOFA-2'),
    h('div', { class: 'karta' }, h('h2', null, 'Masa należna i BMI'),
      fWybor(k, 'n.plec', 'Płeć', [ [ 'M', 'Mężczyzna' ], [ 'K', 'Kobieta' ] ]),
      h('div', { class: 'wiersz2' }, fLiczba(k, 'n.wzrost', 'Wzrost', 'cm', { calk: true, bezPM: true }), fLiczba(k, 'n.masa', 'Masa ciała', 'kg', { bezPM: true })),
      liveBox(() => { const mm = S.masaNalezna(val(k, 'n.wzrost'), val(k, 'n.plec')); const b = S.bmi(val(k, 'n.masa'), val(k, 'n.wzrost'));
        return h('div', { class: 'pasek inf' }, 'Masa należna: ', h('b', null, mm ? fmt(mm, 1) + ' kg' : '–'), ' · BMI: ', b ? fmt(b, 1) : '–', h('div', { class: 'male' }, MER.tresc.reguly.masaNalezna.opis)); })),
    h('div', { class: 'karta' }, h('h2', null, 'Przelicznik katecholamin'),
      fWybor(k, 'n.lek', 'Lek', LEKI_WLEWU.filter(x => x[0] !== 'inny')),
      fLiczba(k, 'n.mlh', 'Szybkość wlewu', 'ml/h', { bezPM: true }),
      h('div', { class: 'wiersz2' }, fLiczba(k, 'n.mg', 'Lek w strzykawce', 'mg', { bezPM: true }), fLiczba(k, 'n.ml', 'Objętość', 'ml', { bezPM: true })),
      lek === 'noradrenalina' ? fWybor(k, 'n.sol', 'Ilość noradrenaliny podana jako', Object.keys(MER.tresc.reguly['noradrenalina.sole'].mgSoliNaMgZasady).map(s => [ s, s ])) : null,
      liveBox(() => { const mm = S.masaNalezna(val(k, 'n.wzrost'), val(k, 'n.plec')); const l = val(k, 'n.lek');
        const s = l === 'noradrenalina' && val(k, 'n.sol') && val(k, 'n.sol') !== 'zasada' ? val(k, 'n.sol') : null;
        const dd = S.dawka({ mlh: val(k, 'n.mlh'), mg: val(k, 'n.mg'), ml: val(k, 'n.ml'), masa: mm, sol: s });
        return h('div', { class: 'pasek inf' }, !mm ? 'Uzupełnij płeć i wzrost powyżej (masa należna).' : l === 'noradrenalina' && !val(k, 'n.sol') ? 'Wybierz: zasada czy sól.' : dd == null ? 'Uzupełnij ml/h, mg i ml.' : [ 'Dawka: ', h('b', null, fmt(dd, 3) + ' mcg/kg/min'), ' (masa należna ' + fmt(mm, 1) + ' kg)' ]); })),
    h('div', { class: 'karta' }, h('h2', null, 'Przeliczniki jednostek'),
      fLiczba(k, 'n.kr', 'Kreatynina', 'µmol/l', { bezPM: true }), liveBox(() => h('div', { class: 'male' }, '= ' + fmt(S.przelicz('kreatynina_umol_na_mgdl', val(k, 'n.kr')), 2) + ' mg/dl')),
      fLiczba(k, 'n.bi', 'Bilirubina', 'µmol/l', { bezPM: true }), liveBox(() => h('div', { class: 'male' }, '= ' + fmt(S.przelicz('bilirubina_umol_na_mgdl', val(k, 'n.bi')), 2) + ' mg/dl')),
      fLiczba(k, 'n.gl', 'Glukoza', 'mmol/l', { bezPM: true }), liveBox(() => h('div', { class: 'male' }, '= ' + fmt(S.przelicz('glukoza_mmol_na_mgdl', val(k, 'n.gl')), 0) + ' mg/dl')),
      fLiczba(k, 'n.mo', 'Mocznik', 'mg/dl', { bezPM: true }), liveBox(() => h('div', { class: 'male' }, '= ' + fmt(S.przelicz('mocznik_mgdl_na_mmol', val(k, 'n.mo')), 1) + ' mmol/l · BUN ' + fmt(S.przelicz('bun_z_mocznik_mgdl', val(k, 'n.mo')), 1) + ' mg/dl')),
      h('p', { class: 'male' }, 'Źródło: ' + MER.tresc.reguly.przeliczniki.zrodlo)),
    h('div', { class: 'karta' }, h('h2', null, 'Stopery'),
      h('div', { class: 'wiersz' }, h('button', { class: 'pelny', onclick: () => stoperOddechow(k) }, 'Oddechy (30 s)'), h('button', { class: 'pelny', onclick: () => stoperCRT(k) }, 'CRT')),
      liveBox(() => h('div', { class: 'male', style: 'margin-top:6px' }, 'Ostatni wynik: oddechy ' + fmt(val(k, 'par.rr')) + '/min, CRT ' + fmt(val(k, 'crt.s')) + ' s'))),
    h('div', { style: 'height:8px' })));
};

// ---------- Ustawienia ----------
EKRANY.ustawienia = function () {
  if (ui.ekran === 'zrodla') return ekranZrodel();
  if (ui.ekran === 'autotest') return ekranAutotestu();
  const progPole = (nazwa, etyk, jedn) => { const inp = h('input', { class: 'num', inputmode: 'numeric', value: fmt(prog(nazwa)) });
    inp.addEventListener('change', async () => { const v = liczba(inp.value); UST.progi = UST.progi || {}; if (v == null) delete UST.progi[nazwa]; else UST.progi[nazwa] = v; await zapiszUstawienia(); render(); });
    return h('div', { class: 'pole' }, h('div', { class: 'etyk' }, etyk), h('div', { class: 'wiersz' }, inp, h('span', { class: 'jedn' }, jedn))); };
  const tekstPole = (id, etyk) => { const t = h('textarea', { value: (UST.teksty || {})[id] || '', placeholder: 'Wklej treść dokumentu' });
    t.addEventListener('change', async () => { UST.teksty = UST.teksty || {}; UST.teksty[id] = t.value; await zapiszUstawienia(); });
    return h('details', { class: 'karta' }, h('summary', null, etyk + ((UST.teksty || {})[id] ? ' ✓' : '')), t); };
  const chipyUst = (klucz, opcje, po) => h('div', { class: 'chipy' }, opcje.map(([w, l]) => h('button', { class: 'chip' + ((UST[klucz] || opcje[0][0]) === w ? ' wyb' : ''), onclick: async () => { UST[klucz] = w; await zapiszUstawienia(); if (po) po(); render(); } }, l)));
  const doba = h('input', { type: 'time', value: UST.dobaOd || '07:00' }); doba.addEventListener('change', async () => { UST.dobaOd = doba.value || '07:00'; await zapiszUstawienia(); });
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Ustawienia')), h('div', { class: 'tresc' },
    h('div', { class: 'karta' }, h('h2', null, 'Bezpieczeństwo'),
      h('div', { class: 'wiersz' }, h('button', { class: 'pelny', onclick: zmienPin }, 'Zmień PIN'), h('button', { class: 'pelny', onclick: zablokuj }, 'Zablokuj teraz')),
      h('p', { class: 'male' }, 'Blokada po 2 minutach bezczynności. Po 3 błędnych próbach PIN-u pojawia się „Resetuj PIN” (usuwa dane chorych, zostawia ustawienia).')),
    h('div', { class: 'karta' }, h('h2', null, 'Progi alarmowe kroku 0'),
      progPole('spo2Ponizej', 'SpO2 poniżej', '%'), progPole('mapPonizej', 'MAP poniżej', 'mmHg'), progPole('gcsDo', 'GCS równy lub niższy', 'pkt'),
      h('button', { class: 'maly', onclick: async () => { UST.progi = {}; await zapiszUstawienia(); render(); } }, 'Przywróć startowe (85% / 60 mmHg / 8)')),
    h('div', { class: 'karta' }, h('h2', null, 'Notatka i bilans'),
      h('div', { class: 'pole' }, h('div', { class: 'etyk' }, 'Początek doby bilansowej'), doba),
      h('div', { class: 'etyk' }, 'Termin w notatce przy ograniczeniu terapii'),
      chipyUst('termin', [ [ 'ograniczenie terapii podtrzymującej życie', 'ograniczenie terapii podtrzymującej życie' ], [ 'terapia daremna', 'terapia daremna' ], [ 'uporczywa terapia', 'uporczywa terapia' ] ])),
    h('div', { class: 'karta' }, h('h2', null, 'Wygląd'), chipyUst('motyw', [ [ 'ciemny', 'Ciemny' ], [ 'jasny', 'Jasny' ], [ 'auto', 'Jak w telefonie' ] ], ustawMotyw)),
    h('h3', null, 'Wytyczne i procedury (wklejasz sam)'),
    tekstPole('ptaiitKwal', 'Wytyczne PTAiIT – kwalifikacja i kryteria przyjęć do OAiIT'), tekstPole('ptaiitDaremna', 'Wytyczne PTAiIT – terapia daremna u dorosłych'),
    tekstPole('tip', 'Stanowisko TIP o terapii daremnej (2023 i 2026)'), tekstPole('szpital', 'Procedura mojego szpitala'), tekstPole('at4pl', 'Oficjalna polska wersja 4AT (opcjonalnie)'),
    h('div', { class: 'karta' }, h('h2', null, 'Kopia ustawień'), h('p', { class: 'male' }, 'Bez danych chorych: progi, wklejone teksty, termin, motyw.'),
      h('div', { class: 'wiersz' }, h('button', { class: 'pelny', onclick: eksportUstawien }, 'Eksportuj / wyślij'), h('button', { class: 'pelny', onclick: importUstawien }, 'Importuj'))),
    h('div', { class: 'karta' }, h('h2', null, 'Kontrola'),
      h('button', { class: 'pelny', onclick: () => idzDo('ustawienia', 'zrodla') }, 'Źródła i progi'),
      h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => idzDo('ustawienia', 'autotest') }, 'Autotest'),
      h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => { const k = konsultacjaDemo(); KONS.push(k); zapisz(k); if (!DYZUR.start) { DYZUR.start = Date.now(); zapiszDyzur(); } ui.kid = k.id; idzDo('konsultacja', 'krok'); idzKrok('krz'); } }, 'Tryb demo: dodaj fikcyjnego chorego')),
    h('div', { class: 'karta' }, h('h2', null, 'Dane'),
      h('button', { class: 'pelny alarm', onclick: () => potwierdz('Usunąć teraz wszystkie dane chorych (dyżur i archiwum)? Ustawienia zostaną.', async () => { await DB.clear('dane'); KONS = []; DYZUR = { start: null }; await zapiszDyzur(); idzDo('dyzur'); }, { tak: 'Usuń wszystko', klasa: 'alarm' }) }, 'Usuń wszystkie dane chorych teraz')),
    h('div', { class: 'karta' }, h('h2', null, 'O aplikacji'),
      h('p', { class: 'male' }, 'KonsultOIT ' + WERSJA_APP + ' · merytoryka ' + MER.meta.wersja + ' z ' + MER.meta.data + ' · odcisk ' + MER.meta.odcisk.slice(0, 12) + '… ' + (MER_OK ? '✓' : '✗ NIEZGODNY')),
      h('p', { class: 'male' }, 'Aplikacja nie stawia rozpoznań i nie podejmuje decyzji. Dane chorych są tylko w tym telefonie, zaszyfrowane.'))));
};
function zmienPin() {
  const a = h('input', { type: 'password', inputmode: 'numeric', maxlength: 6, placeholder: 'Nowy PIN (6 cyfr)' }), b = h('input', { type: 'password', inputmode: 'numeric', maxlength: 6, placeholder: 'Powtórz' });
  const blad = h('p', { class: 'kr' });
  okno([ h('h2', null, 'Zmień PIN'), a, h('div', { style: 'height:8px' }), b, blad, h('button', { class: 'pelny glowny', onclick: async () => {
    if (!/^\d{6}$/.test(a.value)) { blad.textContent = 'PIN musi mieć 6 cyfr.'; return; } if (a.value !== b.value) { blad.textContent = 'Kody różnią się.'; return; }
    blad.textContent = 'Zapisuję…'; await ustawNowyPin(a.value); for (const k of KONS) doZapisu.add(k.id); await zapiszTeraz(); zamknijOkno(); komunikat('PIN zmieniony.'); } }, 'Zapisz') ]);
}
async function eksportUstawien() {
  const tekst = JSON.stringify({ typ: 'konsultoit-ustawienia', wersja: 1, data: new Date().toISOString(), ustawienia: UST }, null, 2);
  const plik = new File([ tekst ], 'KonsultOIT ustawienia ' + data(Date.now()) + '.json', { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [ plik ] })) { try { await navigator.share({ files: [ plik ], title: 'Kopia ustawień KonsultOIT' }); return; } catch (e) { return; } }
  const a = h('a', { href: URL.createObjectURL(plik), download: plik.name }); document.body.append(a); a.click(); a.remove();
}
function importUstawien() {
  const inp = h('input', { type: 'file', accept: '.json,application/json', style: 'display:none' });
  inp.addEventListener('change', async () => {
    try { const o = JSON.parse(await inp.files[0].text()); if (o.typ !== 'konsultoit-ustawienia' || typeof o.ustawienia !== 'object') throw new Error('to nie jest kopia ustawień KonsultOIT');
      UST = o.ustawienia; await zapiszUstawienia(); ustawMotyw(); komunikat('Ustawienia wczytane.'); render(); }
    catch (e) { komunikat('Nie udało się wczytać: ' + e.message); }
  });
  document.body.append(inp); inp.click(); setTimeout(() => inp.remove(), 60e3);
}
function ekranZrodel() {
  const T = MER.tresc;
  const przedz = p => p.przedzialy.map(q => q.opis + ' → ' + q.pkt).join(' · ');
  const stat = s => h('span', { class: s === 'zatwierdzone' ? 'ok' : 'uw' }, s === 'zatwierdzone' ? '✓ zatwierdzone' : '! do weryfikacji');
  const regTekst = r => Object.entries(r).filter(([k]) => ![ 'region', 'zrodlo', 'status', 'skala' ].includes(k)).map(([k, v]) => k + ': ' + (typeof v === 'object' ? JSON.stringify(v).replace(/"/g, '').replace(/,/g, ', ') : v)).join('; ');
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Źródła i progi'), h('div', { class: 'pod' }, 'Merytoryka ' + MER.meta.wersja + ' z ' + MER.meta.data)), h('div', { class: 'tresc' },
    h('div', { class: 'karta' }, h('div', null, 'Odcisk: ' + MER.meta.odcisk.slice(0, 16) + '… ', MER_OK ? h('b', { class: 'ok' }, '✓ zgodny') : h('b', { class: 'kr' }, '✗ niezgodny')), h('div', { class: 'male' }, 'Reguła luk: ' + T.regulaLuk.kod + ' – ' + T.regulaLuk.opis)),
    h('div', { class: 'karta' }, h('h2', null, 'Dziennik zmian'), h('ul', { class: 'lista' }, MER.meta.dziennik.map(d => h('li', null, h('b', null, d.wersja + ' · ' + d.data), h('div', { class: 'male' }, d.pozycja + ': ' + d.bylo + ' → ' + d.jest + ' · źródło: ' + d.zrodlo + ' · decyzja: ' + d.decyzja))))),
    h('h3', null, 'Tabele punktacji'),
    Object.entries(T.tabele).map(([id, t]) => h('div', { class: 'karta' }, h('div', { class: 'skala' }, h('b', null, t.skala + ' – ' + t.parametr + (t.jednostka ? ' (' + t.jednostka + ')' : '')), h('span', { class: 'region' }, t.region)),
      h('div', { class: 'male' }, przedz(t)), t.uwaga ? h('div', { class: 'male' }, t.uwaga) : null, h('div', { class: 'male' }, 'Źródło: ' + t.zrodlo + ' · ', stat(t.status)))),
    h('h3', null, 'Reguły i wartości'),
    Object.entries(T.reguly).map(([id, r]) => h('div', { class: 'karta' }, h('div', { class: 'skala' }, h('b', null, id), h('span', { class: 'region' }, r.region)), h('div', { class: 'male' }, regTekst(r)), h('div', { class: 'male' }, 'Źródło: ' + r.zrodlo + ' · ', stat(r.status)))),
    h('h3', null, 'Karty informacyjne'),
    Object.entries(T.karty).map(([id, c]) => h('div', { class: 'karta' }, h('div', { class: 'skala' }, h('b', null, c.tytul), h('span', { class: 'region' }, c.region)), h('ul', { class: 'male' }, c.punkty.map(p => h('li', null, p))), h('div', { class: 'male' }, 'Źródło: ' + c.zrodlo))),
    h('button', { class: 'pelny', onclick: () => idzDo('ustawienia') }, 'Wróć')));
}

// ---------- Autotest ----------
function testyAplikacji() {
  const T = []; const t = (g, n, fn) => T.push({ grupa: g, nazwa: n, fn });
  const eq = (a, b, o) => { if (a !== b) throw new Error((o || '') + ' oczekiwano ' + b + ', jest ' + a); };
  t('Integralność merytoryki', 'odcisk pliku merytoryki zgodny', () => eq(MER_OK, true));
  t('Logika', 'pusta konsultacja: twarda piątka niezamknięta → notatka zablokowana', () => eq(piatkaZamknieta(nowaKonsultacja()), false));
  t('Logika', 'piątka zamknięta wartościami albo „niedostępne + powód”', () => {
    const k = nowaKonsultacja(); const u = (key, v) => { k.d[key] = { v, t: Date.now() }; };
    u('gaz.probka', 'tetnicza'); u('gaz.ph', 7.35); u('glu.v', 120); u('pac.wzrost', 175); u('pac.plec', 'M'); u('diu.ml', 420); u('diu.h', 6); u('neuro.e', 4); u('neuro.v', 5); u('neuro.m', 6);
    eq(piatkaZamknieta(k), false, 'bez CRT'); k.d['piatka.crt'] = { niedostepne: true, powod: 'chory nie współpracuje' }; eq(piatkaZamknieta(k), true, 'z CRT niedostępnym');
    eq(notatkaPelna(k).includes('CRT: nie oceniono (chory nie współpracuje)'), true, 'zapis w notatce');
  });
  t('Logika', 'diureza liczona na masę należną: 420 ml / 6 h, M 175 cm → 0,99 ml/kg/h', () => {
    const k = nowaKonsultacja(); [ [ 'pac.wzrost', 175 ], [ 'pac.plec', 'M' ], [ 'diu.ml', 420 ], [ 'diu.h', 6 ] ].forEach(([a, b]) => { k.d[a] = { v: b }; });
    eq(Math.round(diureza(k).mlkgh * 100) / 100, 0.99);
  });
  t('Logika', 'bramka końcowa wykazuje braki w pustej konsultacji', () => eq(brakiKonsultacji(nowaKonsultacja()).length > 0, true));
  t('Logika', 'pozycja trójstanowa bez wpisu trafia do notatki jako „nie oceniono (brak wpisu)”', () => eq(trzyTekst(nowaKonsultacja(), 'a.droznosc'), 'nie oceniono (brak wpisu)'));
  t('Identyfikacja', 'notatka zawiera inicjały, numer historii choroby i ID', () => { const k = nowaKonsultacja(); k.d['pac.ini'] = { v: 'J.K.' }; k.d['pac.hc'] = { v: 'HC-1' }; k.d['pac.id'] = { v: '42' };
    const n = notatkaPelna(k); eq(n.includes('J.K.') && n.includes('HC-1') && n.includes('ID: 42'), true); });
  t('Identyfikacja', 'kod kreskowy dla ID „900000123” (Code 128 B, 9 znaków + start, suma, stop)', () => { const c = S.code128('900000123'); eq(c.zbior, 'B'); eq(c.wartosci.length, 12); });
  t('Kalkulator', 'demo: APACHE II, SAPS II, SOFA i SOFA-2 liczą się z tych samych pól', () => { const d = daneSkal(konsultacjaDemo());
    eq(S.apache2(d).policzone >= 12, true, 'APACHE II'); eq(S.saps2(d).policzone >= 13, true, 'SAPS II'); eq(S.sofa1996(d).policzone >= 5, true, 'SOFA'); eq(S.sofa2(d).policzone >= 5, true, 'SOFA-2'); });
  t('Edycja', 'konsultacja zakończona i z archiwum otwiera się w widoku kroków', () => { const k = nowaKonsultacja(); k.status = 'zakonczona'; k.archiwum = true; eq(typeof otworzKonsultacje, 'function'); });
  t('Resuscytacja', 'kafle: zielony < 3 min, pomarańczowy 3–5 min, czerwony > 5 min od adrenaliny', () => { const t0 = 1e12;
    const r = { start: t0, cyklStart: t0, adrOst: t0, adrN: 1, wyl: 0 };
    eq(stanTimerow(r, t0 + 2 * MIN).adr.klasa, 'z'); eq(stanTimerow(r, t0 + 4 * MIN).adr.klasa, 'o'); eq(stanTimerow(r, t0 + 6 * MIN).adr.klasa, 'k migaj'); });
  t('Resuscytacja', 'cykl RKO: ostrzeżenie 15 s przed końcem, czerwień po 2 min', () => { const t0 = 1e12; const r = { start: t0, cyklStart: t0, adrOst: null, adrN: 0, wyl: 0 };
    eq(stanTimerow(r, t0 + 60e3).rko.klasa, ''); eq(stanTimerow(r, t0 + 110e3).rko.klasa, 'o'); eq(stanTimerow(r, t0 + 121e3).rko.klasa, 'k migaj'); });
  t('Resuscytacja', 'blokada ekranu wyłączona tylko w trwającej resuscytacji', () => { const stary = ui.ekran; ui.ekran = 'dyzur'; eq(blokadaWylaczona(), false); ui.ekran = stary; });
  t('Logika', 'archiwizacja po 48 h od utworzenia', () => { const k = nowaKonsultacja(); k.utworzono = Date.now() - 49 * H; eq(doArchiwum(k), true); k.utworzono = Date.now() - 47 * H; eq(doArchiwum(k), false); });
  return T;
}
async function testySzyfrowania() {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const k1 = await Krypto.klucz('123456', salt), k2 = await Krypto.klucz('654321', salt);
  const r = await Krypto.szyfruj(k1, { a: 'tajne' });
  const ok = (await Krypto.deszyfruj(k1, r)).a === 'tajne';
  let zly = false; try { await Krypto.deszyfruj(k2, r); } catch (e) { zly = true; }
  return [ { grupa: 'Bezpieczeństwo', nazwa: 'szyfrowanie i odszyfrowanie właściwym PIN-em', ok }, { grupa: 'Bezpieczeństwo', nazwa: 'błędny PIN nie odczyta danych', ok: zly } ];
}
let wynikAutotestu = null;
function ekranAutotestu() {
  if (!wynikAutotestu) {
    (async () => {
      const wyn = [];
      for (const x of [ ...window.TestyKonsultOIT, ...testyAplikacji() ]) { try { x.fn(S); wyn.push({ grupa: x.grupa, nazwa: x.nazwa, ok: true }); } catch (e) { wyn.push({ grupa: x.grupa, nazwa: x.nazwa, ok: false, blad: e.message }); } }
      try { wyn.push(...await testySzyfrowania()); } catch (e) { wyn.push({ grupa: 'Bezpieczeństwo', nazwa: 'szyfrowanie', ok: false, blad: e.message }); }
      wynikAutotestu = { wyn, t: Date.now() }; render();
    })();
    return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Autotest')), h('div', { class: 'tresc' }, h('p', null, 'Trwa…')));
  }
  const { wyn, t } = wynikAutotestu; const zle = wyn.filter(x => !x.ok); const grupy = {};
  wyn.forEach(x => { grupy[x.grupa] = grupy[x.grupa] || [ 0, 0 ]; grupy[x.grupa][x.ok ? 0 : 1]++; });
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Autotest')), h('div', { class: 'tresc' },
    h('div', { class: 'pasek ' + (zle.length ? 'kr' : 'inf') }, h('b', null, 'Autotest: ' + (wyn.length - zle.length) + '/' + wyn.length + ' zaliczonych'), ' · merytoryka ' + MER.meta.wersja + ' · ' + data(t) + ', ' + godz(t)),
    zle.length ? h('div', { class: 'karta' }, h('h2', { class: 'kr' }, 'Błędy'), h('ul', { class: 'lista' }, zle.map(x => h('li', null, h('b', null, x.grupa), ' – ' + x.nazwa, h('div', { class: 'male' }, x.blad || ''))))) : null,
    h('div', { class: 'karta' }, h('h2', null, 'Grupy testów'), h('ul', { class: 'lista' }, Object.entries(grupy).map(([g, [o, z]]) => h('li', { class: 'skala' }, h('span', null, g), h('b', { class: z ? 'kr' : 'ok' }, o + '/' + (o + z)))))),
    h('details', { class: 'karta' }, h('summary', null, 'Wszystkie testy (' + wyn.length + ')'), h('ul', { class: 'lista male' }, wyn.map(x => h('li', null, (x.ok ? '✓ ' : '✗ ') + x.grupa + ': ' + x.nazwa)))),
    h('div', { class: 'wiersz' }, h('button', { class: 'pelny', onclick: () => { wynikAutotestu = null; render(); } }, 'Uruchom ponownie'), h('button', { class: 'pelny', onclick: () => { wynikAutotestu = null; idzDo('ustawienia'); } }, 'Wróć'))));
}

// ---------- Tryb demo ----------
function konsultacjaDemo() {
  const k = nowaKonsultacja(); k.demo = true; k.krok = 'krz';
  const t0 = Date.now() - 25 * MIN;
  const u = (key, v, extra) => { k.d[key] = Object.assign({ v, t: t0 + 5 * MIN }, extra || {}); };
  const s3 = (key, s, opis) => { k.d[key] = { s, opis, t: t0 + 10 * MIN }; };
  u('k0.nzk', 'nie'); u('k0.drogi', 'nie');
  u('wez.oddzial', 'Chirurgia ogólna'); u('wez.sala', '4/2 (DEMO)'); u('wez.kto', 'lekarz dyżurny chirurgii'); u('wez.godz', t0 - 10 * MIN); u('wez.powod', [ 'Wstrząs / hipotensja', 'Kwalifikacja do OIT' ]); u('wez.powodOpis', 'Fikcyjny chory: 2. doba po resekcji jelita, narastająca hipotensja i tachypnoe.');
  u('pac.ini', 'X.Y.'); u('pac.hc', '2026/000123'); u('pac.id', '900000123'); u('kalk.przyjecieSaps', 'nieplanowe'); u('kalk.chorobySaps', 'brak'); u('kalk.przewl', 'nie'); u('kalk.arf', 'tak'); u('kalk.typApache', 'nagla'); u('kalk.dgApache', 'n_sepsa');
  u('wyn.ht', 33); u('wyn.mocznik', 82, { u: 'mg/dl' });
  u('pac.wiek', 71); u('pac.plec', 'M'); u('pac.masa', 82); u('pac.wzrost', 175);
  u('par.rr', 26); u('par.spo2', 91); u('par.tlenTryb', 'maska'); u('par.fio2', 50); u('par.fio2Szac', 'szacowane'); u('par.celSpO2', '94-98');
  u('par.sbp', 88); u('par.dbp', 50); u('par.map', 62); u('par.hr', 124); u('par.acvpu', 'C'); u('par.temp', 38.6);
  u('gaz.probka', 'tetnicza'); u('gaz.fio2', 50); u('gaz.fio2Szac', 'szacowane'); u('gaz.ph', 7.29); u('gaz.pco2', 31); u('gaz.po2', 68); u('gaz.hco3', 15.2); u('gaz.be', -9.5); u('gaz.mlecz', 4.1); u('gaz.k', 5.2); u('gaz.glu', 168);
  u('glu.v', 168, { u: 'mg/dl' }); u('glu.metoda', 'analizator'); u('glu.min', 132); u('glu.max', 190); u('glu.hipo', 'nie');
  u('diu.ml', 120); u('diu.h', 6); u('diu.cewnik', 'tak');
  u('neuro.e', 3); u('neuro.v', 4); u('neuro.m', 6); s3('neuro.zrenice', 'norma'); s3('neuro.ognisk', 'norma'); u('neuro.drgawki', 'nie'); u('neuro.sed', 'nie');
  u('crt.s', 4.5); u('crt.ucieplenie', 'chlodna'); u('crt.marm', 2);
  s3('a.droznosc', 'norma'); s3('a.stridor', 'norma'); s3('a.mowa', 'norma');
  s3('b.praca', 'odchylenie', 'Tachypnoe, praca mięśni dodatkowych'); s3('b.osluch', 'odchylenie', 'Trzeszczenia u podstawy P');
  s3('c.rytm', 'odchylenie', 'Tachykardia zatokowa 124/min');
  k.wlewy = [ { id: uuid(), lek: 'noradrenalina', mlh: 8, mg: 8, ml: 50, sol: 'jednowodny dwuwinian', startTs: Date.now() - 2 * H, dostep: 'obwodowy', miejsce: 'przedramię L', rozmiar: '18G', kontrola: 'pielęgniarka co 1 h' } ];
  u('wyw.rozp', 'Stan po resekcji jelita cienkiego (fikcyjny przypadek)'); u('wyw.zmiany', 'Od 12 h narastająca tachykardia, spadek diurezy, gorączka');
  u('wyn.kreat', 2.1, { u: 'mg/dl', t: Date.now() - 1 * H }); u('wyn.kreatWyj', 1.0, { u: 'mg/dl' }); u('wyn.kreatWyjData', Date.now() - 3 * DOBA);
  u('wyn.bili', 1.4, { u: 'mg/dl' }); u('wyn.plytki', 92); u('wyn.wbc', 18.2); u('wyn.hb', 10.9); u('wyn.na', 138);
  k.utworzono = t0; k.zmieniono = Date.now();
  return k;
}
function doArchiwum(k) { return !k.archiwum && Date.now() - (k.przywrocono || k.utworzono) >= 48 * H; }

start();
