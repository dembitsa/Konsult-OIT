/* KonsultOIT – tryb A: kroki konsultacji, tryb resuscytacji, bramka końcowa, notatka. */
'use strict';
const ODDZIALY = [ 'Interna', 'Reumatologia', 'Onkologia / hematologia', 'Pulmonologia', 'Torakochirurgia', 'Chirurgia ogólna', 'Urologia', 'Neurologia / udarowy', 'Neurochirurgia',
  'Gastroenterologia', 'Laryngologia', 'Chirurgia naczyniowa', 'Okulistyka', 'Stacja dializ / nefrologia', 'Ortopedia', 'Kardiologia', 'Diabetologia', 'SOR', 'Inny' ];
const TRYBY_TLENU = [ [ 'brak', 'Bez tlenu' ], [ 'wasy', 'Wąsy' ], [ 'maska', 'Maska prosta' ], [ 'rezerwuar', 'Maska z rezerwuarem' ], [ 'venturi', 'Maska Venturiego' ],
  [ 'HFNO', 'HFNO' ], [ 'CPAP', 'CPAP' ], [ 'NIV', 'NIV' ], [ 'inwazyjna', 'Wentylacja inwazyjna' ], [ 'domowa', 'Wentylacja domowa' ] ];
const FIO2_ZNANE = [ 'venturi', 'HFNO', 'CPAP', 'NIV', 'inwazyjna', 'domowa' ];
const LEKI_KRYTYCZNE = [ 'Leki przeciwkrzepliwe', 'Leki przeciwpłytkowe', 'Glikokortykosteroidy', 'Immunosupresja', 'Chemioterapia / immunoterapia', 'Insulina', 'Flozyny', 'Beta-blokery', 'Opioidy i leki sedujące' ];
const LEKI_WLEWU = [ [ 'noradrenalina', 'Noradrenalina' ], [ 'adrenalina', 'Adrenalina' ], [ 'dopamina', 'Dopamina' ], [ 'dobutamina', 'Dobutamina' ], [ 'inny', 'Inny lek wazoaktywny' ] ];
const tak_nie = [ [ 'tak', 'Tak' ], [ 'nie', 'Nie' ] ];
const zamk = (etyk, ok) => [ etyk, !!ok ];
const maV = (k, key) => jest(val(k, key));

// ---------- Definicja kroków ----------
function zaburzeniaSwiadomosci(k) { const a = val(k, 'par.acvpu'); const g = gcsSuma(k); return (a && a !== 'A') || (g != null && g < 15); }
function krokiA(k) {
  const piatka = zaburzeniaSwiadomosci(k) ? [ 'glu', 'gaz', 'diu', 'neuro', 'crt' ] : [ 'gaz', 'glu', 'diu', 'neuro', 'crt' ];
  return [ 'k0', 'wez', 'chory', 'odd', 'krz', ...piatka, 'A', 'B', 'C', 'D', 'E', 'wyw', 'wyn', 'skale', 'kwal', 'zakres', 'dec', 'zw', 'bramka', 'notatka' ].map(id => KROKI[id]);
}

const KROKI = {};
function krok(id, tytul, render, wymagane) { KROKI[id] = { id, tytul, render, wymagane: wymagane || (() => []) }; }

krok('k0', 'Pierwsze 60 sekund', k => {
  const d = daneSkal(k);
  const al = [];
  if (jest(d.spo2) && d.spo2 < prog('spo2Ponizej')) al.push('SpO2 ' + d.spo2 + '%');
  if (jest(d.map) && d.map < prog('mapPonizej')) al.push('MAP ' + d.map + ' mmHg');
  if (d.gcs != null && d.gcs <= prog('gcsDo')) al.push('GCS ' + d.gcs);
  return [
    h('div', { class: 'karta' }, h('h2', null, 'Czy chory wymaga natychmiastowej interwencji?'),
      fWybor(k, 'k0.nzk', 'Zatrzymanie krążenia (NZK)', tak_nie, { po: w => { if (w === 'tak') otworzResus(k); } }),
      fWybor(k, 'k0.drogi', 'Niedrożność dróg oddechowych', tak_nie),
      h('p', { class: 'male' }, 'Progi alarmowe (Ustawienia): SpO2 < ' + prog('spo2Ponizej') + '%, MAP < ' + prog('mapPonizej') + ' mmHg, GCS ≤ ' + prog('gcsDo') + '. Sprawdzane automatycznie przy wpisie.'),
      al.length ? h('div', { class: 'pasek kr' }, '!! Przekroczone progi: ' + al.join(', ')) : null),
    h('button', { class: 'pelny alarm', onclick: () => otworzResus(k) }, k.resus ? 'Tryb resuscytacji (trwa od ' + godz(k.resus.start) + ')' : 'Tryb resuscytacji'),
    k.resus && k.resus.rosc ? h('div', { style: 'margin-top:10px' }, kartaInfo('poROSC')) : null
  ];
}, k => [ zamk('NZK tak/nie', maV(k, 'k0.nzk')), zamk('niedrożność dróg oddechowych tak/nie', maV(k, 'k0.drogi')) ]);

krok('wez', 'Wezwanie', k => [
  h('div', { class: 'karta' },
    h('div', { class: 'pole' }, h('div', { class: 'etyk' }, 'Oddział'),
      h('select', { onchange: e => { if (e.target.value) ustaw(k, 'wez.oddzial', e.target.value); else { delete k.d['wez.oddzial']; zapisz(k); } render(); } },
        h('option', { value: '' }, '— wybierz —'), ODDZIALY.map(o => h('option', { value: o, selected: val(k, 'wez.oddzial') === o }, o)))),
    val(k, 'wez.oddzial') === 'Inny' ? fTekst(k, 'wez.oddzialInny', 'Nazwa oddziału', { wiele: false }) : null,
    fTekst(k, 'wez.sala', 'Sala / łóżko', { wiele: false, ph: 'np. 4/2' }),
    fTekst(k, 'wez.kto', 'Kto wzywa', { wiele: false, ph: 'np. lekarz dyżurny chirurgii' }),
    fCzas(k, 'wez.godz', 'Godzina wezwania'),
    jest(val(k, 'wez.godz')) ? h('p', { class: 'male' }, 'Czas od wezwania: ' + trwanie(Date.now() - val(k, 'wez.godz'))) : null,
    fWielo(k, 'wez.powod', 'Powód wezwania', [ 'Niewydolność oddechowa', 'Wstrząs / hipotensja', 'Zaburzenia świadomości', 'Kwalifikacja do OIT', 'Kwalifikacja do zabiegu / znieczulenia', 'Po NZK', 'Inny' ]),
    fTekst(k, 'wez.powodOpis', 'Opis powodu', { ph: 'Krótko, własnymi słowami' }))
], k => [ zamk('oddział', maV(k, 'wez.oddzial')), zamk('godzina wezwania', maV(k, 'wez.godz')), zamk('powód wezwania', maV(k, 'wez.powod')) ]);

krok('chory', 'Chory', k => {
  const m = masaN(k), b = S.bmi(val(k, 'pac.masa'), val(k, 'pac.wzrost'));
  return [ h('div', { class: 'karta' },
    h('p', { class: 'male' }, 'Bez danych identyfikujących. Wszystkie pola obowiązkowe.'),
    fLiczba(k, 'pac.wiek', 'Wiek', 'lat', { calk: true }),
    fWybor(k, 'pac.plec', 'Płeć', [ [ 'M', 'Mężczyzna' ], [ 'K', 'Kobieta' ] ]),
    fLiczba(k, 'pac.masa', 'Masa ciała', 'kg'),
    fLiczba(k, 'pac.wzrost', 'Wzrost', 'cm', { calk: true }),
    liveBox(() => { const mm = masaN(k), bb = S.bmi(val(k, 'pac.masa'), val(k, 'pac.wzrost'));
      return h('div', { class: 'pasek inf' }, 'Masa należna: ', h('b', null, mm ? fmt(mm, 1) + ' kg' : '– (wzrost i płeć)'), ' · BMI: ', bb ? fmt(bb, 1) : '–',
        h('div', { class: 'male' }, 'Do przeliczeń na kg (ml/kg/h, mcg/kg/min) aplikacja używa masy należnej.')); })) ];
}, k => [ zamk('wiek', maV(k, 'pac.wiek')), zamk('płeć', maV(k, 'pac.plec')), zamk('masa ciała', maV(k, 'pac.masa')), zamk('wzrost', maV(k, 'pac.wzrost')) ]);

krok('odd', 'Parametry: oddech', k => {
  const tryb = val(k, 'par.tlenTryb');
  return [ h('div', { class: 'karta' },
    fLiczba(k, 'par.rr', 'Częstość oddechów', '/min', { calk: true, pomoc: h('button', { class: 'maly', onclick: () => stoperOddechow(k) }, 'Policz stoperem (30 s)') }),
    fLiczba(k, 'par.spo2', 'SpO2', '%', { calk: true }),
    fWybor(k, 'par.tlenTryb', 'Tlenoterapia / wsparcie', TRYBY_TLENU, { bezOdznaczania: true, po: w => { if (w === 'brak') { ustaw(k, 'par.fio2', 21); ustaw(k, 'par.fio2Szac', 'znane'); } else if (FIO2_ZNANE.includes(w)) ustaw(k, 'par.fio2Szac', 'znane'); else ustaw(k, 'par.fio2Szac', 'szacowane'); } }),
    tryb && tryb !== 'brak' ? fLiczba(k, 'par.fio2', 'FiO2' + (val(k, 'par.fio2Szac') === 'szacowane' ? ' (szacunek)' : ''), '%', { calk: true, pomoc: val(k, 'par.fio2Szac') === 'szacowane' ? 'FiO2 szacowane: każdy wskaźnik pochodny dostanie etykietę „szacunek”. Maska z rezerwuarem nie daje FiO2 100%.' : null }) : null,
    tryb && tryb !== 'brak' ? fWybor(k, 'par.fio2Szac', 'FiO2 jest', [ [ 'znane', 'znane' ], [ 'szacowane', 'szacowane' ] ], { bezOdznaczania: true }) : null,
    fWybor(k, 'par.celSpO2', 'Cel SpO2 (ustawia też skalę SpO2 w NEWS2)', [ [ '94-98', '94–98%' ], [ '88-92', '88–92% (ryzyko hiperkapnii)' ] ])) ];
}, k => [ zamk('częstość oddechów', maV(k, 'par.rr')), zamk('SpO2', maV(k, 'par.spo2')), zamk('tlenoterapia', maV(k, 'par.tlenTryb')),
  zamk('FiO2', val(k, 'par.tlenTryb') === 'brak' || maV(k, 'par.fio2')), zamk('cel SpO2', maV(k, 'par.celSpO2')) ]);

krok('krz', 'Parametry: krążenie i świadomość', k => [
  h('div', { class: 'karta' },
    h('div', { class: 'wiersz2' }, fLiczba(k, 'par.sbp', 'SBP', 'mmHg', { calk: true, bezPM: true }), fLiczba(k, 'par.dbp', 'DBP', 'mmHg', { calk: true, bezPM: true })),
    fLiczba(k, 'par.map', 'MAP (z monitora)', 'mmHg', { calk: true }),
    fLiczba(k, 'par.hr', 'Tętno', '/min', { calk: true }),
    fWybor(k, 'par.acvpu', 'Świadomość (ACVPU)', [ [ 'A', 'A – przytomny' ], [ 'C', 'C – nowe splątanie' ], [ 'V', 'V – na głos' ], [ 'P', 'P – na ból' ], [ 'U', 'U – brak reakcji' ] ]),
    fLiczba(k, 'par.temp', 'Temperatura', '°C', { krok: 0.1 })),
  liveBox(() => panelNews2(k))
], k => [ zamk('SBP', maV(k, 'par.sbp')), zamk('MAP', maV(k, 'par.map')), zamk('tętno', maV(k, 'par.hr')), zamk('świadomość (ACVPU)', maV(k, 'par.acvpu')), zamk('temperatura', maV(k, 'par.temp')) ]);

function niedostepnePiatka(k, id) {
  const n = pole(k, 'piatka.' + id);
  if (n && n.niedostepne) return h('div', { class: 'pasek inf' }, 'Oznaczone jako niedostępne: ' + n.powod + '. ', h('button', { class: 'maly', onclick: () => { delete k.d['piatka.' + id]; zapisz(k); render(); } }, 'Cofnij'));
  return h('button', { class: 'pelny', style: 'margin-bottom:10px', onclick: () => {
    let wyb = null; const t = h('input', { placeholder: 'Powód (opcjonalnie dopisz)' });
    const chipy = h('div', { class: 'chipy' }, POWODY.map(r => h('button', { class: 'chip', onclick: e => { wyb = r; chipy.querySelectorAll('.chip').forEach(c => c.classList.remove('wyb')); e.target.classList.add('wyb'); } }, r)));
    okno([ h('h2', null, 'Niedostępne – podaj powód'), chipy, h('div', { style: 'margin:10px 0' }, t),
      h('button', { class: 'pelny glowny', onclick: () => { if (!wyb && !t.value.trim()) return; k.d['piatka.' + id] = { niedostepne: true, powod: [ wyb, t.value.trim() ].filter(Boolean).join(': '), t: Date.now() }; zapisz(k); zamknijOkno(); render(); } }, 'Zapisz') ]);
  } }, 'Niedostępne + powód');
}

krok('gaz', 'GAZ – gazometria', k => {
  const zylna = val(k, 'gaz.probka') && val(k, 'gaz.probka') !== 'tetnicza';
  const ml = val(k, 'gaz.mlecz');
  return [ niedostepnePiatka(k, 'gaz'),
    h('div', { class: 'karta' }, h('h2', null, 'Próbka'),
      fWybor(k, 'gaz.probka', 'Rodzaj próbki', [ [ 'tetnicza', 'Tętnicza' ], [ 'zylna', 'Żylna' ], [ 'wlosniczkowa', 'Włośniczkowa' ] ], { czas: true }),
      fLiczba(k, 'gaz.fio2', 'FiO2 w chwili pobrania', '%', { calk: true }),
      fWybor(k, 'gaz.fio2Szac', 'FiO2 jest', [ [ 'znane', 'znane' ], [ 'szacowane', 'szacowane' ] ]),
      zylna ? h('div', { class: 'pasek inf' }, 'Próbka nietętnicza: PaO2/FiO2 nie jest liczony.') : null),
    h('div', { class: 'karta' }, h('h2', null, 'Wyniki'),
      h('div', { class: 'wiersz2' },
        fLiczba(k, 'gaz.ph', 'pH', '', { krok: 0.01, bezPM: true }), fLiczba(k, 'gaz.pco2', 'pCO2', 'mmHg', { bezPM: true }),
        fLiczba(k, 'gaz.po2', 'pO2', 'mmHg', { bezPM: true }), fLiczba(k, 'gaz.hco3', 'HCO3-', 'mmol/l', { bezPM: true }),
        fLiczba(k, 'gaz.be', 'BE', 'mmol/l', { bezPM: true }), fLiczba(k, 'gaz.mlecz', 'Mleczany', 'mmol/l', { bezPM: true }),
        fLiczba(k, 'gaz.k', 'K+', 'mmol/l', { bezPM: true }), fLiczba(k, 'gaz.glu', 'Glukoza (analizator)', 'mg/dl', { bezPM: true })),
      liveBox(() => {
        const out = []; const d = daneSkal(k); const mm = val(k, 'gaz.mlecz');
        if (jest(mm) && mm > MER.tresc.reguly.mleczany.hipoperfuzjaPowyzej) out.push(h('div', { class: 'pasek uw' }, '! Mleczany > ' + fmt(MER.tresc.reguly.mleczany.hipoperfuzjaPowyzej) + ' mmol/l – sygnał hipoperfuzji.'));
        if (d.probka === 'tetnicza' && jest(d.pao2) && jest(val(k, 'gaz.fio2'))) out.push(h('div', { class: 'pasek inf' }, 'PaO2/FiO2: ', h('b', null, fmt(d.pao2 / fio2Ulamek(val(k, 'gaz.fio2')), 0)), val(k, 'gaz.fio2Szac') === 'szacowane' ? ' (szacunek)' : ''));
        return h('div', null, out);
      }))
  ];
}, k => [ zamk('GAZ (twarda piątka)', piatkaStan(k, 'gaz').stan !== 'p') ]);

krok('glu', 'GLU – glikemia', k => {
  const G = MER.tresc.reguly.glikemia;
  return [ niedostepnePiatka(k, 'glu'),
    h('div', { class: 'karta' },
      fLiczba(k, 'glu.v', 'Glikemia teraz', null, { jednostki: [ 'mg/dl', 'mmol/l' ], bezPM: true }),
      fWybor(k, 'glu.metoda', 'Metoda', [ [ 'glukometr', 'Glukometr' ], [ 'analizator', 'Analizator' ], [ 'laboratorium', 'Laboratorium' ] ]),
      val(k, 'glu.metoda') === 'glukometr' ? h('div', { class: 'pasek uw' }, '! ' + G.ostrzezenie) : null,
      h('h3', null, 'Profil z ostatnich 24 h'),
      h('div', { class: 'wiersz2' }, fLiczba(k, 'glu.min', 'Minimum', 'mg/dl', { bezPM: true }), fLiczba(k, 'glu.max', 'Maksimum', 'mg/dl', { bezPM: true })),
      fWybor(k, 'glu.hipo', 'Epizody < ' + G.hipoglikemiaPonizej + ' mg/dl', [ [ 'tak', 'Tak' ], [ 'nie', 'Nie' ], [ 'nie wiadomo', 'Nie wiadomo' ] ]),
      liveBox(() => { const g = lab(k, 'glu.v', 'glukoza'); if (!jest(g)) return h('span');
        if (g < G.hipoglikemiaPonizej) return h('div', { class: 'pasek kr' }, '!! Hipoglikemia: ' + fmt(g, 0) + ' mg/dl');
        return h('div', { class: 'pasek inf' }, 'Glikemia ' + fmt(g, 0) + ' mg/dl. Oddział (JBDS-IC): cel ' + G.oddzialCel.join('–') + ' mg/dl; chorzy krytycznie chorzy (USA – SCCM 2024): cel ' + G.krytyczniCel.join('–') + ' mg/dl.'); })),
    h('div', { class: 'karta' }, h('h2', null, 'Kwasica ketonowa – podpowiedź'),
      fWybor(k, 'glu.cukrzyca', 'Rozpoznana cukrzyca', tak_nie),
      fLiczba(k, 'glu.ketony', 'β-hydroksymaślan', 'mmol/l', { bezPM: true }),
      liveBox(() => panelDKA(k)))
  ];
}, k => [ zamk('GLU (twarda piątka)', piatkaStan(k, 'glu').stan !== 'p') ]);

function panelDKA(k) {
  const lekiKr = val(k, 'wyw.leki') || [];
  const r = S.kwasicaKetonowa({ glukoza: lab(k, 'glu.v', 'glukoza'), cukrzyca: val(k, 'glu.cukrzyca') === 'tak', ketony: val(k, 'glu.ketony'), ph: val(k, 'gaz.ph'), hco3: val(k, 'gaz.hco3'), flozyna: lekiKr.includes('Flozyny') });
  const zr = h('div', { class: 'male' }, 'INT: konsensus ADA/EASD/JBDS 2024. Potrzebne: ketony oraz pH lub HCO3- z gazometrii.');
  if (!r) return h('div', null, zr);
  if (r.spelnia) return h('div', null, h('div', { class: 'pasek ' + (r.ciezka ? 'kr' : 'uw') }, (r.ciezka ? '!! Kryteria kwasicy ketonowej, postać ciężka – sugerowany poziom opieki OIT.' : '! Spełnione kryteria kwasicy ketonowej.') +
    (r.wariantJBDS != null ? ' Wariant JBDS (HCO3- < 15): ' + (r.wariantJBDS ? 'spełniony' : 'niespełniony') + '.' : '') + (r.flozyna ? ' Chory przyjmuje flozynę.' : '')), zr);
  if (r.euglikemiczna) return h('div', null, h('div', { class: 'pasek uw' }, '! Ketony i kwasica przy glikemii poniżej progu u chorego na flozynie – pomyśl o postaci euglikemicznej.'), zr);
  return h('div', null, h('div', { class: 'pasek inf' }, 'Kryteria kwasicy ketonowej niespełnione.'), zr);
}

krok('diu', 'DIUREZA i bilans', k => {
  const B = (dz, n) => h('div', { class: 'karta' }, h('h2', null, n),
    h('div', { class: 'wiersz2' }, fLiczba(k, 'bil.' + dz + '.iv', 'Podaż dożylna', 'ml', { bezPM: true }), fLiczba(k, 'bil.' + dz + '.po', 'Podaż doustna', 'ml', { bezPM: true }),
      fLiczba(k, 'bil.' + dz + '.diu', 'Diureza', 'ml', { bezPM: true }), fLiczba(k, 'bil.' + dz + '.sonda', 'Sonda', 'ml', { bezPM: true }), fLiczba(k, 'bil.' + dz + '.dreny', 'Dreny', 'ml', { bezPM: true })),
    liveBox(() => panelBilansu(k, dz)));
  return [ niedostepnePiatka(k, 'diu'),
    h('div', { class: 'karta' }, h('h2', null, 'Diureza'),
      h('div', { class: 'wiersz2' }, fLiczba(k, 'diu.ml', 'Objętość', 'ml', { bezPM: true }), fLiczba(k, 'diu.h', 'Czas zbiórki', 'h', { bezPM: true })),
      fWybor(k, 'diu.cewnik', 'Cewnik moczowy', tak_nie),
      liveBox(() => { const d = diureza(k); const m = masaN(k);
        if (!m) return h('div', { class: 'pasek uw' }, 'Uzupełnij wzrost i płeć (krok „Chory”) – ml/kg/h liczone na masę należną.');
        if (!jest(d.mlkgh)) return h('div', { class: 'male' }, 'Wpisz objętość i czas zbiórki. Przy niepełnej zbiórce aplikacja pokazuje brak danych, bez ekstrapolacji.');
        return h('div', { class: 'pasek ' + (d.mlkgh < MER.tresc.reguly['kdigo.inne'].diureza.st1.ponizej ? 'uw' : 'inf') }, 'Diureza: ', h('b', null, fmt(d.mlkgh, 2) + ' ml/kg/h'), ' (masa należna ' + fmt(m, 1) + ' kg, ' + fmt(d.h) + ' h)'); }),
      liveBox(() => panelNerki(k))),
    B('wczoraj', 'Bilans – wczoraj'), B('dzis', 'Bilans – dziś'),
    h('p', { class: 'male' }, 'Doba bilansowa od godz. ' + (UST.dobaOd || '07:00') + ' (Ustawienia).')
  ];
}, k => [ zamk('DIUREZA (twarda piątka)', piatkaStan(k, 'diu').stan !== 'p') ]);

function bilans(k, dz) {
  const g = s => val(k, 'bil.' + dz + '.' + s);
  const sk = [ 'iv', 'po', 'diu', 'sonda', 'dreny' ];
  if (!sk.some(s => jest(g(s)))) return null;
  const pod = (g('iv') || 0) + (g('po') || 0), str = (g('diu') || 0) + (g('sonda') || 0) + (g('dreny') || 0);
  return { pod, str, bil: pod - str, niepelny: sk.some(s => !jest(g(s))) };
}
function panelBilansu(k, dz) {
  const b = bilans(k, dz); if (!b) return h('span');
  return h('div', { class: 'pasek inf' }, 'Podaż ' + fmt(b.pod) + ' ml − straty ' + fmt(b.str) + ' ml = ', h('b', null, (b.bil > 0 ? '+' : '') + fmt(b.bil) + ' ml'), b.niepelny ? ' (niepełny – brak części pozycji)' : '');
}
function panelNerki(k) {
  const d = daneSkal(k); const kd = S.kdigo(d); const e = S.egfr(d.kreatynina, d.wiek, d.plec);
  return h('div', { class: 'male', style: 'margin-top:6px' },
    'KDIGO: ', kd.stopien == null ? 'brak danych (' + kd.brak + ')' : h('b', null, 'stopień ' + kd.stopien), kd.podstawy.length ? ' – ' + kd.podstawy.join('; ') : '', h('br'),
    'eGFR (CKD-EPI 2009): ', e == null ? '– (kreatynina w „Wyniki”)' : h('b', null, fmt(e, 0) + ' ml/min/1,73 m²'), e != null ? h('span', { class: 'uw' }, ' – ' + MER.tresc.reguly.egfr.ostrzezenie) : '');
}

krok('neuro', 'NEURO', k => {
  const A4 = MER.tresc.reguly.at4, R = MER.tresc.reguly.rass;
  const nGcs = () => { alarmGcs(k); };
  return [ niedostepnePiatka(k, 'neuro'),
    h('div', { class: 'karta' }, h('h2', null, 'GCS'),
      fWybor(k, 'neuro.e', 'E – oczy', [ 1, 2, 3, 4 ].map(x => [ x, 'E' + x ]), { po: nGcs, czas: true }),
      fWybor(k, 'neuro.v', 'V – mowa', [ ...[ 1, 2, 3, 4, 5 ].map(x => [ x, 'V' + x ]), [ 'T', 'VT – zaintubowany' ] ], { po: nGcs }),
      fWybor(k, 'neuro.m', 'M – ruch', [ 1, 2, 3, 4, 5, 6 ].map(x => [ x, 'M' + x ]), { po: nGcs }),
      liveBox(() => { const g = gcsSuma(k); return h('div', { class: 'pasek inf' }, 'GCS: ', h('b', null, g == null ? (val(k, 'neuro.v') === 'T' ? 'E' + (val(k, 'neuro.e') || '?') + ' VT M' + (val(k, 'neuro.m') || '?') : '–') : g)); })),
    h('div', { class: 'karta' },
      fTrzy(k, 'neuro.zrenice', 'Źrenice (wielkość, symetria, reakcja)', { ph: 'np. P > L, L sztywna' }),
      fTrzy(k, 'neuro.ognisk', 'Siła kończyn / objawy ogniskowe'),
      fWybor(k, 'neuro.drgawki', 'Drgawki', tak_nie),
      fWybor(k, 'neuro.sed', 'Sedacja', tak_nie),
      val(k, 'neuro.sed') === 'tak' ? [
        h('div', { class: 'pole' }, h('div', { class: 'etyk' }, 'RASS'), h('div', { class: 'chipy' }, R.poziomy.map(([w, n, o]) => h('button', { class: 'chip' + (String(val(k, 'neuro.rass')) === String(w) ? ' wyb' : ''), title: o, onclick: () => { ustaw(k, 'neuro.rass', w); render(); } }, (w > 0 ? '+' : '') + w + ' ' + n))),
          jest(val(k, 'neuro.rass')) ? h('div', { class: 'male', style: 'margin-top:4px' }, (R.poziomy.find(p => String(p[0]) === String(val(k, 'neuro.rass'))) || [])[2]) : null),
        fTekst(k, 'neuro.sedLeki', 'Leki sedujące', { wiele: false }),
        fLiczba(k, 'neuro.gcsPrzed', 'GCS sprzed sedacji (SOFA-2)', 'pkt', { calk: true, bezPM: true })
      ] : null,
      fWybor(k, 'neuro.lekiMaj', 'Leczenie farmakologiczne majaczenia (SOFA-2)', tak_nie)),
    h('details', { class: 'karta', open: !!val(k, 'neuro.at4.przytomnosc') }, h('summary', null, '4AT – majaczenie', h('span', { class: 'region' }, 'EU')),
      A4.pozycje.map(p => fWybor(k, 'neuro.at4.' + p.id, p.nazwa, p.opcje.map(([t, pk]) => [ pk, t + ' (' + pk + ')' ]))),
      liveBox(() => { const odp = {}; A4.pozycje.forEach(p => { odp[p.id] = val(k, 'neuro.at4.' + p.id); }); const r = S.at4(odp);
        return h('div', { class: 'pasek ' + (r.suma >= 4 ? 'uw' : 'inf') }, r.suma == null ? 'Wynik po uzupełnieniu 4 pozycji.' : [ '4AT: ', h('b', null, r.suma + ' pkt'), ' – ' + r.interpretacja ]); }))
  ];
}, k => [ zamk('NEURO (twarda piątka)', piatkaStan(k, 'neuro').stan !== 'p') ]);

krok('crt', 'CRT – nawrót kapilarny', k => [ niedostepnePiatka(k, 'crt'),
  h('div', { class: 'karta' },
    h('p', null, 'Mocny ucisk opuszki palca wskazującego przez 10 s, potem pomiar czasu powrotu koloru. > ' + MER.tresc.reguly.crt.nieprawidlowyPowyzejS + ' s = nieprawidłowy.'),
    h('button', { class: 'pelny glowny', onclick: () => stoperCRT(k) }, 'Stoper CRT'),
    fLiczba(k, 'crt.s', 'CRT', 's', { krok: 0.5 }),
    h('p', { class: 'male' }, 'Zakłócenia: ' + MER.tresc.reguly.crt.zaklocenia)),
  h('div', { class: 'karta' },
    fWybor(k, 'crt.ucieplenie', 'Ucieplenie skóry', [ [ 'ciepla', 'Ciepła' ], [ 'chlodna', 'Chłodna' ], [ 'zimna', 'Zimna' ] ]),
    fWybor(k, 'crt.marm', 'Marmurkowatość (kolano)', MER.tresc.reguly.marmurkowatosc.stopnie.map((s, i) => [ i, s ])))
], k => [ zamk('CRT (twarda piątka)', piatkaStan(k, 'crt').stan !== 'p') ]);

krok('A', 'A – drogi oddechowe', k => [ h('div', { class: 'karta' },
  fTrzy(k, 'a.droznosc', 'Drożność'), fTrzy(k, 'a.stridor', 'Stridor', { norma: 'Brak' }), fTrzy(k, 'a.mowa', 'Mowa pełnymi zdaniami'),
  fTrzy(k, 'a.trudna', 'Predyktory trudnej intubacji', { norma: 'Brak', ph: 'np. Mallampati III, ograniczona ruchomość szyi', pomoc: 'Kalkulator MACOCHA w Etapie 3.' }),
  fWielo(k, 'a.fizjo', '„Fizjologicznie trudne drogi oddechowe”', [ 'Brak', 'Hipoksemia', 'Hipotensja / wstrząs', 'Ciężka kwasica metaboliczna', 'Niewydolność prawej komory', 'Nadciśnienie śródczaszkowe', 'Ciąża', 'Otyłość' ]),
  fTrzy(k, 'a.aspiracja', 'Ryzyko aspiracji', { norma: 'Niskie', odchylenie: 'Zwiększone' }),
  fTrzy(k, 'a.szyja', 'Guz / radioterapia szyi, tracheostomia', { norma: 'Brak', odchylenie: 'Obecne' })),
  kartaInfo('przedIntubacja') ],
k => [ zamk('drożność', trzyZamkniete(k, 'a.droznosc')), zamk('stridor', trzyZamkniete(k, 'a.stridor')), zamk('mowa', trzyZamkniete(k, 'a.mowa')), zamk('predyktory trudnej intubacji', trzyZamkniete(k, 'a.trudna')),
  zamk('fizjologicznie trudne drogi oddechowe', maV(k, 'a.fizjo')), zamk('ryzyko aspiracji', trzyZamkniete(k, 'a.aspiracja')), zamk('guz/RT szyi, tracheostomia', trzyZamkniete(k, 'a.szyja')) ]);

krok('B', 'B – oddychanie', k => {
  const d = daneSkal(k); const tryb = TRYBY_TLENU.find(t => t[0] === d.wsparcie);
  return [ h('div', { class: 'pasek inf' }, 'Z parametrów: oddechy ' + fmt(d.rr) + '/min, SpO2 ' + fmt(d.spo2) + '%, ' + (tryb ? tryb[1] : 'tlenoterapia: brak wpisu') + (jest(val(k, 'par.fio2')) ? ', FiO2 ' + val(k, 'par.fio2') + '%' + (val(k, 'par.fio2Szac') === 'szacowane' ? ' (szacunek)' : '') : '') + '. ',
      h('button', { class: 'maly', onclick: () => idzKrok('odd') }, 'Zmień')),
    h('div', { class: 'karta' }, fTrzy(k, 'b.praca', 'Praca oddechowa'), fTrzy(k, 'b.osluch', 'Osłuchiwanie'), fTrzy(k, 'b.usg', 'USG płuc', { ph: 'np. linie B obustronnie, płyn w opłucnej P' }),
      h('p', { class: 'male' }, 'ROX (tylko HFNO) i HACOR (tylko NIV) w Etapie 3.')),
    kartaInfo('wsparcieOddechowe') ];
}, k => [ zamk('praca oddechowa', trzyZamkniete(k, 'b.praca')), zamk('osłuchiwanie', trzyZamkniete(k, 'b.osluch')), zamk('USG płuc', trzyZamkniete(k, 'b.usg')) ]);

krok('C', 'C – krążenie', k => {
  const d = daneSkal(k); const diu = diureza(k);
  return [ h('div', { class: 'pasek inf' }, 'HR ' + fmt(d.hr) + ', MAP ' + fmt(d.map) + ', CRT ' + fmt(val(k, 'crt.s')) + ' s, marmurkowatość ' + fmt(val(k, 'crt.marm')) + ', mleczany ' + fmt(val(k, 'gaz.mlecz')) + ', diureza ' + (jest(diu.mlkgh) ? fmt(diu.mlkgh, 2) + ' ml/kg/h' : '–')),
    h('div', { class: 'karta' }, fTrzy(k, 'c.rytm', 'Rytm', { norma: 'Miarowy zatokowy', ph: 'np. AF 130/min' }),
      fLiczba(k, 'c.celMap', 'Cel MAP (wpisujesz sam)', 'mmHg', { calk: true, pomoc: 'SSC 2026: początkowo 65 mmHg; ≥ 65 lat sugerowane 60–65 mmHg (warunkowe).' }),
      fWybor(k, 'c.plyny', 'Czy oceniono odpowiedź na płyny przed kolejnym bolusem?', [ [ 'tak', 'Tak' ], [ 'nie', 'Nie' ], [ 'nie dotyczy', 'Nie dotyczy' ] ]),
      fLiczba(k, 'c.plr', 'Bierne uniesienie nóg: wzrost SV lub VTI', '%', { bezPM: true, pomoc: 'Wzrost o 10–15% = odpowiedź na płyny (ESICM 2025). Aplikacja nie podaje objętości płynów.' }),
      fTrzy(k, 'c.ivc', 'USG żyły głównej dolnej (opisowo)', { pomoc: 'Bez automatycznego wniosku.' })),
    edytorWlewow(k),
    kartaInfo('krazenieSepsa') ];
}, k => [ zamk('rytm', trzyZamkniete(k, 'c.rytm')), zamk('katecholaminy (lista albo „brak”)', (k.wlewy && k.wlewy.length) || val(k, 'c.wlewyBrak') === 'brak'), zamk('ocena odpowiedzi na płyny', maV(k, 'c.plyny')) ]);

function edytorWlewow(k) {
  const m = masaN(k);
  const lista = (k.wlewy || []).map((w, i) => {
    const pl = (pole, etyk, jedn) => { const inp = h('input', { class: 'num', inputmode: 'decimal', value: jest(w[pole]) ? fmt(w[pole]) : '' });
      inp.addEventListener('input', () => { w[pole] = liczba(inp.value); zapisz(k); live(); }); return h('div', { class: 'pole' }, h('div', { class: 'etyk' }, etyk), h('div', { class: 'wiersz' }, inp, h('span', { class: 'jedn' }, jedn))); };
    const tx = (pole, etyk) => { const inp = h('input', { value: w[pole] || '' }); inp.addEventListener('input', () => { w[pole] = inp.value; zapisz(k); }); return h('div', { class: 'pole' }, h('div', { class: 'etyk' }, etyk), inp); };
    const chip = (pole, opcje) => h('div', { class: 'chipy', style: 'margin-bottom:10px' }, opcje.map(([v, l]) => h('button', { class: 'chip' + (w[pole] === v ? ' wyb' : ''), onclick: () => { w[pole] = v; zapisz(k); render(); } }, l)));
    const dawka = w.lek && w.lek !== 'inny' ? S.dawka({ mlh: w.mlh, mg: w.mg, ml: w.ml, masa: m, sol: w.lek === 'noradrenalina' && w.sol && w.sol !== 'zasada' ? w.sol : null }) : null;
    const godzInp = h('input', { type: 'time', value: jest(w.startTs) ? godz(w.startTs) : '' });
    godzInp.addEventListener('change', () => { w.startTs = godzInp.value ? czasZGodziny(godzInp.value) : null; zapisz(k); render(); });
    return h('div', { class: 'karta' }, h('div', { class: 'skala' }, h('h2', null, 'Wlew ' + (i + 1)), h('button', { class: 'maly', onclick: () => potwierdz('Usunąć ten wlew?', () => { k.wlewy.splice(i, 1); zapisz(k); render(); }) }, 'Usuń')),
      chip('lek', LEKI_WLEWU),
      w.lek === 'inny' ? tx('nazwa', 'Nazwa leku (np. wazopresyna) – w SOFA-2 liczy się tylko obecność') : null,
      w.lek && w.lek !== 'inny' ? [ pl('mlh', 'Szybkość wlewu', 'ml/h'), h('div', { class: 'wiersz2' }, pl('mg', 'Lek w strzykawce', 'mg'), pl('ml', 'Objętość strzykawki', 'ml')),
        w.lek === 'noradrenalina' ? [ h('div', { class: 'etyk' }, 'Ilość noradrenaliny podana jako'), chip('sol', Object.keys(MER.tresc.reguly['noradrenalina.sole'].mgSoliNaMgZasady).map(s => [ s, s ])) ] : null,
        h('div', { class: 'pasek ' + (dawka == null ? 'uw' : 'inf') }, dawka == null ? (m ? (w.lek === 'noradrenalina' && !w.sol ? 'Wybierz: zasada czy sól.' : 'Uzupełnij ml/h, mg i ml.') : 'Brak masy należnej (wzrost i płeć).') : [ 'Dawka: ', h('b', null, fmt(dawka, 3) + ' mcg/kg/min'), ' (masa należna ' + fmt(m, 1) + ' kg' + (w.lek === 'noradrenalina' ? ', jako zasada' : '') + ')' ]) ] : null,
      h('div', { class: 'pole' }, h('div', { class: 'etyk' }, 'Godzina rozpoczęcia wlewu (SOFA liczy wlewy ≥ 1 h)'), h('div', { class: 'wiersz' }, godzInp, h('button', { onclick: () => { w.startTs = Date.now(); zapisz(k); render(); } }, 'Teraz'))),
      h('div', { class: 'etyk' }, 'Dostęp'), chip('dostep', [ [ 'obwodowy', 'Obwodowy' ], [ 'centralny', 'Centralny' ] ]),
      w.dostep === 'obwodowy' ? [ h('div', { class: 'wiersz2' }, tx('miejsce', 'Miejsce wkłucia'), tx('rozmiar', 'Rozmiar kaniuli')), tx('kontrola', 'Kto i jak często kontroluje wkłucie'), tx('wynacz', 'Plan przy wynaczynieniu'), tx('planCentr', 'Plan dostępu centralnego') ] : null);
  });
  return h('div', null, h('div', { class: 'karta' }, h('h2', null, 'Katecholaminy'),
    !(k.wlewy && k.wlewy.length) ? fWybor(k, 'c.wlewyBrak', null, [ [ 'brak', 'Brak wlewów' ] ]) : null,
    h('button', { class: 'pelny', onclick: () => { k.wlewy = k.wlewy || []; k.wlewy.push({ id: uuid(), startTs: null }); delete k.d['c.wlewyBrak']; zapisz(k); render(); } }, '+ Dodaj wlew')), lista);
}

krok('D', 'D – układ nerwowy', k => {
  const g = gcsSuma(k); const at = {}; MER.tresc.reguly.at4.pozycje.forEach(p => { at[p.id] = val(k, 'neuro.at4.' + p.id); }); const a = S.at4(at);
  return [ h('div', { class: 'pasek inf' }, 'Z twardej piątki: GCS ' + (g == null ? '–' : g) + ', źrenice: ' + trzyTekst(k, 'neuro.zrenice') + ', 4AT: ' + (a.suma == null ? '–' : a.suma) + (val(k, 'neuro.sed') === 'tak' ? ', RASS ' + fmt(val(k, 'neuro.rass')) : '') + '. ',
      h('button', { class: 'maly', onclick: () => idzKrok('neuro') }, 'Zmień')),
    h('div', { class: 'karta' }, fWybor(k, 'd.nrs', 'Ból (NRS 0–10)', [ ...Array(11).keys() ].map(x => [ x, String(x) ]))) ];
}, k => [ zamk('ból (NRS)', maV(k, 'd.nrs')) ]);

krok('E', 'E – ekspozycja', k => [ h('div', { class: 'pasek inf' }, 'Temperatura: ' + fmt(val(k, 'par.temp')) + ' °C'),
  h('div', { class: 'karta' }, fTrzy(k, 'e.skora', 'Skóra, rany, odleżyny'), fTrzy(k, 'e.dreny', 'Dreny (ilość i charakter)', { norma: 'Bez uwag / brak' }), fTrzy(k, 'e.brzuch', 'Brzuch'),
    fTrzy(k, 'e.krwawienie', 'Krwawienie', { norma: 'Brak' }), fTrzy(k, 'e.ognisko', 'Możliwe ognisko zakażenia', { norma: 'Brak' }),
    fWybor(k, 'e.posiewy', 'Posiewy pobrane', [ [ 'tak', 'Tak' ], [ 'nie', 'Nie' ], [ 'nie dotyczy', 'Nie dotyczy' ] ]),
    fCzas(k, 'e.antybiotyk', 'Godzina antybiotyku (jeśli podany)'),
    h('p', { class: 'male' }, 'SSC 2026: antybiotyk ≤ 1 h przy możliwym wstrząsie septycznym i prawdopodobnej sepsie; przy możliwej sepsie bez wstrząsu ≤ 3 h, jeśli podejrzenie się utrzymuje.')) ],
k => [ zamk('skóra/rany', trzyZamkniete(k, 'e.skora')), zamk('dreny', trzyZamkniete(k, 'e.dreny')), zamk('brzuch', trzyZamkniete(k, 'e.brzuch')), zamk('krwawienie', trzyZamkniete(k, 'e.krwawienie')),
  zamk('ognisko zakażenia', trzyZamkniete(k, 'e.ognisko')), zamk('posiewy', maV(k, 'e.posiewy')) ]);

krok('wyw', 'Wywiad celowany', k => {
  const wyb = val(k, 'wyw.leki') || [];
  return [ h('div', { class: 'karta' }, fTekst(k, 'wyw.rozp', 'Rozpoznanie główne'), fTekst(k, 'wyw.zmiany', 'Co się zmieniło w ostatnich 24–72 h')),
    h('div', { class: 'karta' }, h('h2', null, 'Leki krytyczne'),
      fWielo(k, 'wyw.leki', 'Zaznacz przyjmowane', [ 'Żadne z listy', ...LEKI_KRYTYCZNE ]),
      wyb.filter(l => l !== 'Żadne z listy').map(l => fTekst(k, 'wyw.lek.' + l, l + ' – nazwa, ostatnia dawka (godzina)', { wiele: false }))),
    h('div', { class: 'karta' }, fTekst(k, 'wyw.alergie', 'Alergie', { wiele: false, ph: 'albo „brak znanych”' }), fTekst(k, 'wyw.przed', 'Stan sprzed choroby (samodzielność, tolerancja wysiłku)')),
    h('div', { class: 'male' }, 'Moduły oddziałowe (onkologia, dializy, neurologia, chory po zabiegu) w Etapie 3; zdjęcia dokumentacji w Etapie 2.') ];
}, k => [ zamk('rozpoznanie główne', maV(k, 'wyw.rozp')), zamk('zmiany 24–72 h', maV(k, 'wyw.zmiany')), zamk('leki krytyczne', maV(k, 'wyw.leki')), zamk('alergie', maV(k, 'wyw.alergie')), zamk('stan sprzed choroby', maV(k, 'wyw.przed')) ]);

krok('wyn', 'Wyniki', k => {
  const moczMg = lab(k, 'wyn.mocznik', 'mocznik');
  return [ h('div', { class: 'karta' }, h('h2', null, 'Nerki'),
      fLiczba(k, 'wyn.kreat', 'Kreatynina', null, { jednostki: [ 'mg/dl', 'µmol/l' ], bezPM: true }),
      fLiczba(k, 'wyn.kreatWyj', 'Kreatynina wyjściowa', null, { jednostki: [ 'mg/dl', 'µmol/l' ], bezPM: true }),
      fCzas(k, 'wyn.kreatWyjData', 'Data i godzina kreatyniny wyjściowej'),
      fLiczba(k, 'wyn.mocznik', 'Mocznik', null, { jednostki: [ 'mg/dl', 'mmol/l' ], bezPM: true }),
      liveBox(() => { const mm = lab(k, 'wyn.mocznik', 'mocznik'); return jest(mm) ? h('div', { class: 'male' }, 'Mocznik ' + fmt(S.przelicz('mocznik_mgdl_na_mmol', mm), 1) + ' mmol/l · BUN ' + fmt(S.przelicz('bun_z_mocznik_mgdl', mm), 1) + ' mg/dl') : h('span'); }),
      liveBox(() => panelNerki(k))),
    h('div', { class: 'karta' }, h('h2', null, 'Pozostałe'),
      fLiczba(k, 'wyn.bili', 'Bilirubina', null, { jednostki: [ 'mg/dl', 'µmol/l' ], bezPM: true }),
      h('div', { class: 'wiersz2' }, fLiczba(k, 'wyn.plytki', 'Płytki', '×10³/µl', { bezPM: true }), fLiczba(k, 'wyn.wbc', 'Leukocyty', '×10³/µl', { bezPM: true }),
        fLiczba(k, 'wyn.hb', 'Hemoglobina', 'g/dl', { bezPM: true }), fLiczba(k, 'wyn.na', 'Sód', 'mmol/l', { bezPM: true }), fLiczba(k, 'wyn.k', 'Potas (gdy brak w gazometrii)', 'mmol/l', { bezPM: true })),
      fTekst(k, 'wyn.obraz', 'Badania obrazowe, EKG, inne (opis)')),
    h('p', { class: 'male' }, 'Każdy wynik ma godzinę pobrania – dotknij „godz.”, żeby ją zmienić. Wklejanie tekstu z wynikami w Etapie 2.') ];
});

function panelNews2(k) {
  const r = S.news2(daneSkal(k));
  const kol = r.poziom === 'nagla' ? 'kr' : r.poziom === 'pilna' ? 'uw' : 'inf';
  return h('div', { class: 'karta' }, h('div', { class: 'skala' }, h('h2', null, 'NEWS2', h('span', { class: 'region' }, 'EU')), h('span', { class: 'wynik' }, r.suma + ' pkt')),
    h('div', { class: 'male' }, 'Kompletność ' + r.kompletnosc + (r.brak.length ? ' · brak: ' + r.brak.join(', ') : '')),
    r.kompletny ? h('div', { class: 'pasek ' + kol, style: 'margin-top:8px' }, r.reakcja) : h('div', { class: 'male' }, 'Reakcja pokaże się po uzupełnieniu wszystkich 7 parametrów.'),
    h('div', { class: 'male' }, Object.entries(r.skladowe).filter(([, v]) => v).map(([n, v]) => ({ oddechy: 'oddechy', spo2: 'SpO2', tlen: 'tlen', sbp: 'SBP', hr: 'tętno', swiadomosc: 'świadomość', temp: 'temperatura' }[n] || n) + ' ' + v.pkt + (v.luka ? ' (R1)' : '')).join(' · ')),
    h('div', { class: 'male' }, 'Źródło: ' + MER.tresc.tabele['news2.oddechy'].zrodlo + '. Skala SpO2: ' + (daneSkal(k).skalaSpO2 === 2 ? '2' : '1') + '.'));
}
function panelSofa(k, ktora) {
  const d = daneSkal(k); const r = ktora === 2 ? S.sofa2(d) : S.sofa1996(d);
  const nazwy = ktora === 2 ? { mozg: 'Mózg', oddechowy: 'Oddechowy', krazenie: 'Krążenie', watroba: 'Wątroba', nerki: 'Nerki', hemostaza: 'Hemostaza' }
    : { oddechowy: 'Oddechowy', krzepniecie: 'Krzepnięcie', watroba: 'Wątroba', krazenie: 'Krążenie', oun: 'OUN', nerki: 'Nerki' };
  return h('div', { class: 'karta' }, h('div', { class: 'skala' }, h('h2', null, ktora === 2 ? 'SOFA-2' : 'SOFA (1996)', h('span', { class: 'region' }, 'INT')), h('span', { class: 'wynik' }, r.suma + ' pkt')),
    h('div', { class: 'male' }, 'Kompletność ' + r.kompletnosc + (r.uwagaBraki ? ' · ' + r.uwagaBraki : '')),
    h('ul', { class: 'lista' }, Object.entries(r.uklady).map(([u, v]) => h('li', null, h('div', { class: 'skala' }, h('span', null, nazwy[u]),
      h('b', { class: v.pkt == null ? 'szary' : '' }, v.pkt == null ? (v.weryfikacja ? 'czeka na weryfikację' : '–') : v.pkt + ' pkt')),
      h('div', { class: 'male' }, [ v.wsk != null ? v.rodzaj + ' ' + fmt(v.wsk, 0) + (v.szacunek ? ' (szacunek FiO2)' : '') : null, v.info, v.brak ? 'brak: ' + v.brak : null, v.weryfikacja, v.luka ? 'wartość w luce tabeli – reguła R1' : null ].filter(Boolean).join(' · '))))),
    h('div', { class: 'male' }, ktora === 2 ? 'Źródło: Ranzani i wsp., JAMA 2025. Bez przewidywanej śmiertelności (walidacja tylko w OIT).' : 'Źródło: SOFA 1996 (zał. B). Dawki katecholamin jako zasada (decyzja lekarza).'));
}
krok('skale', 'Skale', k => {
  const d = daneSkal(k); const kd = S.kdigo(d); const e = S.egfr(d.kreatynina, d.wiek, d.plec);
  return [ liveBox(() => panelNews2(k)), panelSofa(k, 2), panelSofa(k, 1),
    h('div', { class: 'karta' }, h('h2', null, 'Nerki'), panelNerki(k)),
    h('div', { class: 'karta' }, h('h2', null, 'Dane dodatkowe do SOFA'),
      fWybor(k, 'sofa.rrt', 'Leczenie nerkozastępcze', [ [ 'nie', 'Nie' ], [ 'tak', 'Tak' ], [ 'przewlekla', 'Przewlekła dializoterapia' ] ]),
      fWybor(k, 'sofa.ecmo', 'ECMO', tak_nie), fWybor(k, 'sofa.mech', 'Mechaniczne wspomaganie krążenia', tak_nie),
      fWybor(k, 'sofa.wspWykl', 'Zaawansowane wsparcie oddechowe niedostępne lub wykluczone przez ograniczenie terapii', tak_nie),
      fWybor(k, 'sofa.lekiWykl', 'Leki wazoaktywne niedostępne lub wykluczone przez ograniczenie terapii', tak_nie)),
    h('p', { class: 'male' }, 'SAPS II i APACHE II w Etapie 2 (w Narzędziach, z etykietą ograniczeń).') ];
});

krok('kwal', 'Karta kwalifikacji do OIT', k => {
  const d = daneSkal(k); const n2 = S.news2(d), s2 = S.sofa2(d);
  const odmowa = [ 'oddzial', 'bezWskazan' ].includes(val(k, 'dec.decyzja'));
  const tWez = val(k, 'wez.godz'), tDec = val(k, 'kwal.tDecyzji'), tPrz = val(k, 'kwal.tPrzyjecia');
  const opozn = val(k, 'dec.decyzja') && val(k, 'dec.decyzja').startsWith('oit') && tDec && !tPrz && Date.now() - tDec > 4 * H;
  return [ h('div', { class: 'pasek inf' }, 'Karta porządkuje i dokumentuje decyzję. Nie wylicza „kryterium spełnione”: nie istnieje zwalidowana lista progów przyjęcia.'),
    h('div', { class: 'karta' }, fWielo(k, 'kwal.potrzeby', '1. Czego chory potrzebuje, a czego oddział nie zapewni', [ 'Brak takich potrzeb', 'Wentylacja inwazyjna', 'NIV/HFNO z ciągłym nadzorem', 'Katecholaminy w rosnącej dawce lub > 1 lek', 'Ciągłe leczenie nerkozastępcze', 'Monitorowanie inwazyjne', 'Ścisły nadzór przy dużym ryzyku nagłego pogorszenia', 'Inne' ]),
      fWybor(k, 'kwal.poziom', '2. Wymagany poziom opieki (ESICM)', MER.tresc.karty.poziomOpieki.punkty.map(p => [ p.split(' – ')[0], p ]), { pomoc: MER.tresc.karty.poziomOpieki.uwaga }),
      fWybor(k, 'kwal.priorytet', '3. Priorytet przyjęcia', MER.tresc.karty.priorytetyPrzyjecia.punkty.map(p => [ p[0], p ]), { pomoc: 'Etykieta: USA – ' + MER.tresc.karty.priorytetyPrzyjecia.zrodlo + '. Po wklejeniu wytycznych PTAiIT zastąpimy brzmieniem polskim.' })),
    h('div', { class: 'karta' }, h('h2', null, '4. Spodziewana korzyść'),
      fWybor(k, 'kwal.odwr', 'Odwracalność ostrej przyczyny', [ [ 'odwracalna', 'Odwracalna' ], [ 'niepewna', 'Niepewna' ], [ 'nieodwracalna', 'Nieodwracalna' ] ]),
      fTekst(k, 'kwal.odwrUzas', 'Uzasadnienie'),
      h('div', { class: 'male' }, 'Stan sprzed choroby: ' + (val(k, 'wyw.przed') || '– (wywiad)')),
      fTekst(k, 'kwal.wola', 'Wola chorego (co wiadomo)'),
      h('div', { class: 'pasek inf' }, 'Sam wiek nie jest kryterium odmowy.')),
    h('div', { class: 'karta' }, h('h2', null, '5. Stan obiektywny w chwili oceny'),
      h('div', null, 'NEWS2 ' + n2.suma + ' (' + n2.kompletnosc + ') · SOFA-2 ' + s2.suma + ' (' + s2.kompletnosc + ') · twarda piątka: ' + PIATKA.map(([id, n]) => n + ' ' + piatkaStan(k, id).tekst).join(', '))),
    h('div', { class: 'karta' }, fWybor(k, 'kwal.miejsce', '6. Dostępność miejsca w OIT', [ [ 'jest', 'Jest' ], [ 'brak', 'Brak' ] ]),
      val(k, 'kwal.miejsce') === 'brak' ? [ fWybor(k, 'kwal.planBrak', 'Plan', [ 'Leczenie w miejscu pobytu pod nadzorem AiIT', 'Przekazanie do innego OIT', 'Szukanie miejsca' ]), fTekst(k, 'kwal.ktoSzuka', 'Kto szuka miejsca / szczegóły', { wiele: false }), fCzas(k, 'kwal.tPlanu', 'Godzina') ] : null),
    h('div', { class: 'karta' }, h('h2', null, '7. Oś czasu'),
      h('div', { class: 'male' }, 'Wezwanie ' + godz(tWez) + ' → ocena ' + godz(k.utworzono) + ' → decyzja ' + godz(tDec) + ' → przyjęcie ' + godz(tPrz)),
      fCzas(k, 'kwal.tDecyzji', 'Godzina decyzji'), fCzas(k, 'kwal.tPrzyjecia', 'Godzina przyjęcia do OIT'),
      opozn ? h('div', { class: 'pasek uw' }, '! Od decyzji o przyjęciu minęły ponad 4 h bez przyjęcia.') : null),
    h('div', { class: 'karta' }, fWybor(k, 'kwal.kto', '8. Kto podjął decyzję (obowiązkowe)', [ [ 'specjalista', 'Lekarz specjalista AiIT' ], [ 'rezydent', 'Lekarz w trakcie specjalizacji z AiIT po uzgodnieniu ze specjalistą' ] ]),
      val(k, 'kwal.kto') === 'rezydent' ? fTekst(k, 'kwal.ktoSpec', 'Z kim uzgodniono', { wiele: false }) : null),
    odmowa ? h('div', { class: 'karta' }, h('h2', null, '9. Odmowa przyjęcia (pola obowiązkowe)'),
      fWybor(k, 'kwal.powodOdmowy', 'Powód', [ 'Stan zbyt dobry', 'Brak spodziewanej korzyści', 'Wola chorego', 'Brak miejsca' ]),
      h('p', { class: 'male' }, 'Zalecenia, kryteria ponownego wezwania i termin ponownej oceny uzupełniasz w kroku „Decyzja i zalecenia”.')) : h('p', { class: 'male' }, 'Pole 9 (odmowa przyjęcia) pojawi się, jeśli w decyzji wybierzesz leczenie na oddziale albo brak wskazań do OIT.') ];
}, k => {
  const odmowa = [ 'oddzial', 'bezWskazan' ].includes(val(k, 'dec.decyzja'));
  return [ zamk('potrzeby chorego', maV(k, 'kwal.potrzeby')), zamk('poziom opieki', maV(k, 'kwal.poziom')), zamk('priorytet przyjęcia', maV(k, 'kwal.priorytet')), zamk('odwracalność przyczyny', maV(k, 'kwal.odwr')),
    zamk('dostępność miejsca', maV(k, 'kwal.miejsce')), zamk('kto podjął decyzję', maV(k, 'kwal.kto')), ...(odmowa ? [ zamk('powód odmowy przyjęcia', maV(k, 'kwal.powodOdmowy')) ] : []) ];
});

const INTERWENCJE = [ [ 'rko', 'Resuscytacja krążeniowo-oddechowa' ], [ 'intub', 'Intubacja i wentylacja inwazyjna' ], [ 'niv', 'NIV / HFNO' ], [ 'kat', 'Katecholaminy' ], [ 'rrt', 'Leczenie nerkozastępcze' ], [ 'oit', 'Przyjęcie do OIT' ], [ 'inne', 'Inne' ] ];
krok('zakres', 'Zakres interwencji', k => [ h('div', { class: 'pasek inf' }, 'Skrót trybu C (pełny tryb C w Etapie 2). Aplikacja nie tworzy „zlecenia DNR” ani „protokołu” – tylko opis rozumowania do notatki.'),
  h('div', { class: 'karta' }, INTERWENCJE.map(([id, n]) => [ fWybor(k, 'zak.' + id, n, [ [ 'tak', 'Tak' ], [ 'nie', 'Nie' ], [ 'ustalenia', 'Do ustalenia' ] ]),
    val(k, 'zak.' + id) === 'nie' ? fWybor(k, 'zak.' + id + '.typ', null, [ [ 'niepodjecie', 'Niepodjęcie' ], [ 'odstapienie', 'Odstąpienie od trwającego leczenia' ] ]) : null,
    id === 'inne' && val(k, 'zak.inne') ? fTekst(k, 'zak.inneOpis', 'Jakie', { wiele: false }) : null ]),
    fTekst(k, 'zak.uzas', 'Uzasadnienie'),
    h('div', { class: 'male' }, 'Termin w notatce: „' + (UST.termin || 'ograniczenie terapii podtrzymującej życie') + '” (Ustawienia).')) ],
k => INTERWENCJE.map(([id, n]) => zamk(n, maV(k, 'zak.' + id))));

const DECYZJE = [ [ 'oitPilne', 'Przyjęcie do OIT pilne' ], [ 'oitWarunki', 'Przyjęcie do OIT po spełnieniu warunków' ], [ 'oddzial', 'Leczenie na oddziale z zaleceniami i ponowną oceną' ], [ 'bezWskazan', 'Obecnie bez wskazań do OIT' ], [ 'komfort', 'Opieka nastawiona na komfort' ] ];
const ZALECENIA = [ [ 'spo2', 'Cel SpO2' ], [ 'tlen', 'Tlenoterapia / HFNO / NIV z parametrami' ], [ 'plyny', 'Płyny' ], [ 'map', 'Cel MAP' ], [ 'kat', 'Katecholaminy na oddziale' ], [ 'monit', 'Monitorowanie co … h' ], [ 'bad', 'Badania kontrolne z godziną' ], [ 'kons', 'Konsultacje' ] ];
krok('dec', 'Decyzja i zalecenia', k => {
  const d = daneSkal(k);
  return [ h('div', { class: 'karta' }, fWybor(k, 'dec.decyzja', 'Decyzja (miejsce leczenia)', DECYZJE),
      val(k, 'dec.decyzja') === 'oitWarunki' ? fTekst(k, 'dec.warunki', 'Jakie warunki', { wiele: false }) : null,
      [ 'oddzial', 'bezWskazan' ].includes(val(k, 'dec.decyzja')) ? fTekst(k, 'dec.uzas', 'Uzasadnienie (z karty kwalifikacji)') : null),
    h('div', { class: 'karta' }, h('h2', null, 'Zalecenia'),
      ZALECENIA.map(([id, n]) => [ fWybor(k, 'zal.' + id, null, [ [ 'tak', (val(k, 'zal.' + id) === 'tak' ? '✓ ' : '+ ') + n ] ]),
        val(k, 'zal.' + id) === 'tak' ? fTekst(k, 'zal.' + id + '.t', null, { wiele: false, ph: id === 'kat' ? 'lek, stężenie, zasada/sól, dawka, dostęp, kontrola wkłucia' : 'szczegóły' }) : null ])),
    h('div', { class: 'karta' }, h('h2', null, 'Kryteria ponownego wezwania'),
      h('div', { class: 'pasek inf' }, 'Oddział nie liczy NEWS2 – wpisz konkretne parametry. Pojedynczo 3 pkt w NEWS2 dają: ' + S.news2TrzyPunkty(d.skalaSpO2).join('; ') + '.'),
      h('div', { class: 'wiersz2' }, fLiczba(k, 'kr.spo2', 'SpO2 poniżej', '%', { calk: true, bezPM: true }), fTekst(k, 'kr.spo2mimo', 'mimo (tlenoterapia)', { wiele: false })),
      h('div', { class: 'wiersz2' }, fLiczba(k, 'kr.rr', 'Oddechy powyżej', '/min', { calk: true, bezPM: true }), fLiczba(k, 'kr.sbp', 'SBP poniżej', 'mmHg', { calk: true, bezPM: true }),
        fLiczba(k, 'kr.hr', 'Tętno powyżej', '/min', { calk: true, bezPM: true }), fLiczba(k, 'kr.diuH', 'Diureza < 0,5 ml/kg/h przez', 'h', { calk: true, bezPM: true })),
      fWybor(k, 'kr.swiad', null, [ [ 'tak', 'Nowe zaburzenia świadomości' ] ]),
      fTekst(k, 'kr.inne', 'Inne kryteria', { wiele: false })),
    h('div', { class: 'karta' }, fCzas(k, 'dec.ocena', 'Termin ponownej oceny', { przyszlosc: true }),
      h('p', { class: 'male' }, 'Przypomnienie w Kalendarzu (.ics) w Etapie 2. Odliczanie widać w zakładce „Dyżur”.')) ];
}, k => [ zamk('decyzja', maV(k, 'dec.decyzja')), zamk('kryteria ponownego wezwania', [ 'kr.spo2', 'kr.rr', 'kr.sbp', 'kr.hr', 'kr.diuH', 'kr.swiad', 'kr.inne' ].some(x => maV(k, x))),
  zamk('termin ponownej oceny', val(k, 'dec.decyzja') === 'oitPilne' || maV(k, 'dec.ocena')) ]);

krok('zw', 'Zanim wyjdziesz', k => [ h('div', { class: 'karta' },
  fTrzy(k, 'zw.antykoag', 'Leki przeciwkrzepliwe / profilaktyka przeciwzakrzepowa', { norma: 'Sprawdzone' }),
  fTrzy(k, 'zw.elektrolity', 'Elektrolity (K, Mg, P, Ca)', { norma: 'Sprawdzone' }),
  fTrzy(k, 'zw.ppi', 'Profilaktyka krwawienia z przewodu pokarmowego (tylko przy czynnikach ryzyka)', { norma: 'Sprawdzone', pomoc: 'Ryzyko > 4%: koagulopatia, wstrząs, przewlekła choroba wątroby (BMJ 2020, SSAI).' }),
  fWielo(k, 'zw.rozmowy', 'Z kim rozmawiałem', [ 'Lekarz prowadzący', 'Pielęgniarka', 'Chory', 'Rodzina' ]),
  h('div', { class: 'pole' }, h('div', { class: 'etyk' }, 'Kryteria ponownego wezwania jako konkretne parametry'), [ 'kr.spo2', 'kr.rr', 'kr.sbp', 'kr.hr', 'kr.diuH', 'kr.swiad', 'kr.inne' ].some(x => maV(k, x)) ? h('span', { class: 'ok' }, '✓ zapisane') : h('button', { class: 'maly', onclick: () => idzKrok('dec') }, 'Uzupełnij')),
  h('div', { class: 'pole' }, h('div', { class: 'etyk' }, 'Termin ponownej oceny'), maV(k, 'dec.ocena') ? h('span', { class: 'ok' }, '✓ ' + godz(val(k, 'dec.ocena'))) : h('button', { class: 'maly', onclick: () => idzKrok('dec') }, 'Uzupełnij')),
  fWybor(k, 'zw.cele', 'Cele leczenia omówione', tak_nie)) ],
k => [ zamk('przeciwkrzepliwe/profilaktyka', trzyZamkniete(k, 'zw.antykoag')), zamk('elektrolity', trzyZamkniete(k, 'zw.elektrolity')), zamk('profilaktyka krwawienia z p.pok.', trzyZamkniete(k, 'zw.ppi')),
  zamk('z kim rozmawiałem', maV(k, 'zw.rozmowy')), zamk('cele leczenia omówione', maV(k, 'zw.cele')) ]);

function brakiKonsultacji(k) {
  return krokiA(k).filter(s => s.id !== 'bramka' && s.id !== 'notatka').map(s => ({ s, braki: s.wymagane(k).filter(([, ok]) => !ok).map(([e]) => e) })).filter(x => x.braki.length);
}
krok('bramka', 'Bramka końcowa', k => {
  const br = brakiKonsultacji(k); const p5 = piatkaZamknieta(k);
  return [ h('div', { class: 'karta' }, h('h2', null, 'Twarda piątka'), h('div', null, PIATKA.map(([id, n]) => { const s = piatkaStan(k, id);
      return h('div', { class: 'skala' }, h('span', null, n), h('b', { class: s.stan === 'p' ? 'kr' : 'ok' }, s.stan === 'p' ? '○ brak' : '✓ ' + s.tekst)); })),
      !p5 ? h('div', { class: 'pasek kr', style: 'margin-top:8px' }, 'Bez zamknięcia całej piątki nie da się wygenerować notatki.') : null),
    h('div', { class: 'karta' }, h('h2', null, br.length ? 'Niezamknięte pozycje: ' + br.reduce((a, x) => a + x.braki.length, 0) : 'Wszystkie pozycje zamknięte ✓'),
      h('ul', { class: 'lista' }, br.map(x => h('li', null, h('div', { class: 'skala' }, h('b', null, x.s.tytul), h('button', { class: 'maly', onclick: () => idzKrok(x.s.id) }, 'Przejdź')), h('div', { class: 'male' }, x.braki.join(', '))))),
      br.length ? h('p', { class: 'male' }, 'Pozycje niezamknięte trafią do notatki jako „nie oceniono (brak wpisu)”.') : null),
    h('button', { class: 'pelny glowny', onclick: () => { if (!piatkaZamknieta(k)) komunikat('Uzupełnij twardą piątkę: ' + PIATKA.filter(([id]) => piatkaStan(k, id).stan === 'p').map(x => x[1]).join(', ') + ' – albo oznacz pozycję jako niedostępną z powodem.'); else idzKrok('notatka'); } }, 'Generuj notatkę') ];
});

krok('notatka', 'Notatka', k => {
  if (!piatkaZamknieta(k)) return [ h('div', { class: 'pasek kr' }, 'Najpierw zamknij twardą piątkę.'), h('button', { class: 'pelny', onclick: () => idzKrok('bramka') }, 'Bramka końcowa') ];
  const rodzaj = ui.param || 'pelna';
  const tekst = rodzaj === 'sbar' ? notatkaSBAR(k) : notatkaPelna(k);
  return [ h('div', { class: 'chipy', style: 'margin-bottom:10px' }, h('button', { class: 'chip' + (rodzaj === 'pelna' ? ' wyb' : ''), onclick: () => { ui.param = 'pelna'; render(); } }, 'Pełna'), h('button', { class: 'chip' + (rodzaj === 'sbar' ? ' wyb' : ''), onclick: () => { ui.param = 'sbar'; render(); } }, 'SBAR')),
    h('pre', { class: 'notatka' }, tekst),
    h('div', { class: 'wiersz', style: 'margin-top:10px' }, h('button', { class: 'pelny glowny', onclick: () => kopiuj(tekst) }, 'Kopiuj'), h('button', { class: 'pelny', onclick: () => udostepnij('Notatka konsultacyjna', tekst) }, 'Udostępnij')),
    k.status === 'otwarta' ? h('button', { class: 'pelny', style: 'margin-top:10px', onclick: () => potwierdz('Oznaczyć konsultację jako zakończoną? Zostanie w zakładce „Dyżur” do zakończenia dnia.', () => { k.status = 'zakonczona'; k.zakonczono = Date.now(); zapisz(k); idzDo('dyzur'); }) }, 'Oznacz jako zakończoną') : null,
    h('p', { class: 'male' }, 'PDF z podglądem w Etapie 2.') ];
});

// ---------- Notatka ----------
function etykOdd(k) { const o = val(k, 'wez.oddzial'); return o === 'Inny' ? (val(k, 'wez.oddzialInny') || 'inny oddział') : (o || 'oddział –'); }
function etykChory(k) { const p = val(k, 'pac.plec'); return (p === 'K' ? 'K' : p === 'M' ? 'M' : '?') + ' ' + (val(k, 'pac.wiek') || '?') + ' l.'; }
function wpis(k, key, nazwa, jedn) { const v = val(k, key); return nazwa + ' ' + (jest(v) ? fmt(v) + (jedn ? ' ' + jedn : '') : '–'); }
function tekstPiatki(k) {
  const lin = [];
  const ni = id => { const n = pole(k, 'piatka.' + id); return n && n.niedostepne ? 'nie oceniono (' + n.powod + ')' : null; };
  const pr = { tetnicza: 'tętnicza', zylna: 'żylna', wlosniczkowa: 'włośniczkowa' }[val(k, 'gaz.probka')] || '–';
  lin.push('GAZ: ' + (ni('gaz') || ('próbka ' + pr + ', godz. ' + godz(czasPola(k, 'gaz.probka') || czasPola(k, 'gaz.ph')) + ', FiO2 ' + fmt(val(k, 'gaz.fio2')) + '%' + (val(k, 'gaz.fio2Szac') === 'szacowane' ? ' (szacunek)' : '') + ': ' +
    [ wpis(k, 'gaz.ph', 'pH'), wpis(k, 'gaz.pco2', 'pCO2', 'mmHg'), wpis(k, 'gaz.po2', 'pO2', 'mmHg'), wpis(k, 'gaz.hco3', 'HCO3-', 'mmol/l'), wpis(k, 'gaz.be', 'BE'), wpis(k, 'gaz.mlecz', 'mleczany', 'mmol/l'), wpis(k, 'gaz.k', 'K+', 'mmol/l'), wpis(k, 'gaz.glu', 'glukoza', 'mg/dl') ].join(', '))));
  const g = lab(k, 'glu.v', 'glukoza');
  lin.push('GLU: ' + (ni('glu') || (fmt(g, 0) + ' mg/dl (' + (val(k, 'glu.metoda') || 'metoda –') + ', godz. ' + godz(czasPola(k, 'glu.v')) + '); 24 h: min ' + fmt(val(k, 'glu.min')) + ', maks. ' + fmt(val(k, 'glu.max')) + ', epizody < 70 mg/dl: ' + (val(k, 'glu.hipo') || '–'))));
  const d = diureza(k);
  lin.push('DIUREZA: ' + (ni('diu') || (fmt(d.ml) + ' ml / ' + fmt(d.h) + ' h = ' + fmt(d.mlkgh, 2) + ' ml/kg/h (masa należna ' + fmt(masaN(k), 1) + ' kg), cewnik: ' + (val(k, 'diu.cewnik') || '–'))));
  const gc = gcsSuma(k);
  lin.push('NEURO: ' + (ni('neuro') || ('GCS ' + (gc == null ? 'E' + (val(k, 'neuro.e') || '?') + 'V' + (val(k, 'neuro.v') || '?') + 'M' + (val(k, 'neuro.m') || '?') : gc + ' (E' + val(k, 'neuro.e') + 'V' + val(k, 'neuro.v') + 'M' + val(k, 'neuro.m') + ')') + ', źrenice: ' + trzyTekst(k, 'neuro.zrenice') + ', objawy ogniskowe: ' + trzyTekst(k, 'neuro.ognisk') + ', drgawki: ' + (val(k, 'neuro.drgawki') || '–'))));
  lin.push('CRT: ' + (ni('crt') || (fmt(val(k, 'crt.s')) + ' s, skóra ' + ({ ciepla: 'ciepła', chlodna: 'chłodna', zimna: 'zimna' }[val(k, 'crt.ucieplenie')] || '–') + ', marmurkowatość ' + fmt(val(k, 'crt.marm')))));
  return lin;
}
function tekstWlewow(k) {
  const w = wlewyZDawka(k); if (!w.length) return val(k, 'c.wlewyBrak') === 'brak' ? 'brak wlewów katecholamin' : 'katecholaminy: brak wpisu';
  return w.map(x => (x.lek === 'inny' ? (x.nazwa || 'inny lek wazoaktywny') : x.lek) + (x.lek !== 'inny' ? ' ' + fmt(x.mlh) + ' ml/h (' + fmt(x.mg) + ' mg/' + fmt(x.ml) + ' ml' + (x.lek === 'noradrenalina' ? ', podano jako: ' + (x.sol || '?') : '') + ') = ' + fmt(x.dawka, 3) + ' mcg/kg/min' : '') +
    ', od ' + godz(x.startTs) + ', dostęp ' + (x.dostep || '–') + (x.dostep === 'obwodowy' ? ' (' + [ x.miejsce, x.rozmiar, 'kontrola: ' + (x.kontrola || '–'), 'wynaczynienie: ' + (x.wynacz || '–'), 'plan dostępu centralnego: ' + (x.planCentr || '–') ].filter(Boolean).join(', ') + ')' : '')).join('; ');
}
function liniaSkal(k) {
  const d = daneSkal(k); const n2 = S.news2(d), s2 = S.sofa2(d), s1 = S.sofa1996(d), kd = S.kdigo(d), e = S.egfr(d.kreatynina, d.wiek, d.plec);
  return [ 'NEWS2: ' + n2.suma + ' pkt (' + n2.kompletnosc + ')' + (n2.reakcja ? ' – ' + n2.reakcja : ''),
    'SOFA-2: ' + s2.suma + ' pkt (' + s2.kompletnosc + (s2.brak.length ? '; brak: ' + s2.brak.join(', ') : '') + ')' + (s2.uwagaBraki ? ' – ' + s2.uwagaBraki : ''),
    'SOFA (1996): ' + s1.suma + ' pkt (' + s1.kompletnosc + (s1.weryfikacja.length ? '; czeka na weryfikację: ' + s1.weryfikacja.join(', ') : '') + ')',
    'KDIGO: ' + (kd.stopien == null ? 'brak danych' : 'stopień ' + kd.stopien + (kd.podstawy.length ? ' (' + kd.podstawy.join('; ') + ')' : '')),
    'eGFR (CKD-EPI 2009): ' + (e == null ? '–' : fmt(e, 0) + ' ml/min/1,73 m² – ' + MER.tresc.reguly.egfr.ostrzezenie) ];
}
function notatkaPelna(k) {
  const L = []; const d = daneSkal(k);
  const tryb = TRYBY_TLENU.find(t => t[0] === d.wsparcie);
  L.push('KONSULTACJA ANESTEZJOLOGICZNA (AiIT) – ' + data(k.utworzono) + ', godz. ' + godz(k.utworzono) + (k.demo ? ' [DEMO – dane fikcyjne]' : ''));
  L.push(etykOdd(k) + ', sala/łóżko ' + (val(k, 'wez.sala') || '–') + '. Chory: ' + etykChory(k) + ', masa ciała ' + fmt(val(k, 'pac.masa')) + ' kg, wzrost ' + fmt(val(k, 'pac.wzrost')) + ' cm (masa należna ' + fmt(masaN(k), 1) + ' kg).');
  L.push('Wezwanie: godz. ' + godz(val(k, 'wez.godz')) + ', wzywający: ' + (val(k, 'wez.kto') || '–') + '.');
  L.push('', 'POWÓD KONSULTACJI: ' + [ (val(k, 'wez.powod') || []).join(', '), val(k, 'wez.powodOpis') ].filter(Boolean).join('. '));
  if (k.resus) L.push('Resuscytacja od godz. ' + godz(k.resus.start) + ': ' + (k.resus.stemple || []).map(s => godz(s.t) + ' ' + s.co).join('; ') + (k.resus.rosc ? '; ROSC ' + godz(k.resus.rosc) : ''));
  L.push('', 'WYWIAD:', '- Rozpoznanie główne: ' + (val(k, 'wyw.rozp') || 'brak wpisu'), '- Zmiany w ostatnich 24–72 h: ' + (val(k, 'wyw.zmiany') || 'brak wpisu'));
  const leki = (val(k, 'wyw.leki') || []);
  L.push('- Leki krytyczne: ' + (leki.length ? leki.map(l => l === 'Żadne z listy' ? 'żadne z listy' : l + (val(k, 'wyw.lek.' + l) ? ' (' + val(k, 'wyw.lek.' + l) + ')' : '')).join('; ') : 'brak wpisu'));
  L.push('- Alergie: ' + (val(k, 'wyw.alergie') || 'brak wpisu'), '- Stan sprzed choroby: ' + (val(k, 'wyw.przed') || 'brak wpisu'));
  L.push('', 'BADANIE:');
  L.push('Parametry (godz. ' + godz(czasPola(k, 'par.sbp') || czasPola(k, 'par.rr')) + '): oddechy ' + fmt(d.rr) + '/min, SpO2 ' + fmt(d.spo2) + '% (' + (tryb ? tryb[1] : 'tlenoterapia –') + (jest(val(k, 'par.fio2')) ? ', FiO2 ' + val(k, 'par.fio2') + '%' + (val(k, 'par.fio2Szac') === 'szacowane' ? ' – szacunek' : '') : '') + '), RR ' + fmt(d.sbp) + '/' + fmt(val(k, 'par.dbp')) + ' mmHg, MAP ' + fmt(d.map) + ' mmHg, HR ' + fmt(d.hr) + '/min, ACVPU ' + (d.acvpu || '–') + ', temp. ' + fmt(d.temp) + ' °C. Cel SpO2: ' + ({ '94-98': '94–98%', '88-92': '88–92%' }[val(k, 'par.celSpO2')] || '–') + '.');
  L.push('A – drożność: ' + trzyTekst(k, 'a.droznosc') + '; stridor: ' + trzyTekst(k, 'a.stridor') + '; mowa: ' + trzyTekst(k, 'a.mowa') + '; predyktory trudnej intubacji: ' + trzyTekst(k, 'a.trudna') + '; fizjologicznie trudne drogi oddechowe: ' + ((val(k, 'a.fizjo') || []).join(', ') || 'brak wpisu') + '; ryzyko aspiracji: ' + trzyTekst(k, 'a.aspiracja') + '; guz/RT szyi, tracheostomia: ' + trzyTekst(k, 'a.szyja') + '.');
  L.push('B – praca oddechowa: ' + trzyTekst(k, 'b.praca') + '; osłuchiwanie: ' + trzyTekst(k, 'b.osluch') + '; USG płuc: ' + trzyTekst(k, 'b.usg') + '.');
  L.push('C – rytm: ' + trzyTekst(k, 'c.rytm') + '; ' + tekstWlewow(k) + '; cel MAP: ' + fmt(val(k, 'c.celMap')) + ' mmHg; ocena odpowiedzi na płyny przed bolusem: ' + (val(k, 'c.plyny') || 'brak wpisu') + (jest(val(k, 'c.plr')) ? '; PLR: wzrost ' + fmt(val(k, 'c.plr')) + '%' : '') + '; USG IVC: ' + trzyTekst(k, 'c.ivc') + '.');
  const at = {}; MER.tresc.reguly.at4.pozycje.forEach(p => { at[p.id] = val(k, 'neuro.at4.' + p.id); }); const a4 = S.at4(at);
  L.push('D – ' + (a4.suma != null ? '4AT ' + a4.suma + ' pkt (' + a4.interpretacja + '); ' : '4AT: nie wykonano; ') + (val(k, 'neuro.sed') === 'tak' ? 'sedacja: RASS ' + fmt(val(k, 'neuro.rass')) + ', leki: ' + (val(k, 'neuro.sedLeki') || '–') + (jest(val(k, 'neuro.gcsPrzed')) ? ', GCS sprzed sedacji ' + val(k, 'neuro.gcsPrzed') : '') + '; ' : 'bez sedacji; ') + 'ból NRS ' + fmt(val(k, 'd.nrs')) + '.');
  L.push('E – skóra/rany: ' + trzyTekst(k, 'e.skora') + '; dreny: ' + trzyTekst(k, 'e.dreny') + '; brzuch: ' + trzyTekst(k, 'e.brzuch') + '; krwawienie: ' + trzyTekst(k, 'e.krwawienie') + '; możliwe ognisko zakażenia: ' + trzyTekst(k, 'e.ognisko') + '; posiewy: ' + (val(k, 'e.posiewy') || 'brak wpisu') + '; antybiotyk: ' + (jest(val(k, 'e.antybiotyk')) ? 'godz. ' + godz(val(k, 'e.antybiotyk')) : 'brak wpisu') + '.');
  L.push('Twarda piątka:', ...tekstPiatki(k).map(x => '- ' + x));
  const bw = bilans(k, 'wczoraj'), bd = bilans(k, 'dzis');
  if (bw || bd) L.push('Bilans płynów (doba od ' + (UST.dobaOd || '07:00') + '): ' + [ bw ? 'wczoraj ' + (bw.bil > 0 ? '+' : '') + fmt(bw.bil) + ' ml' + (bw.niepelny ? ' (niepełny)' : '') : null, bd ? 'dziś ' + (bd.bil > 0 ? '+' : '') + fmt(bd.bil) + ' ml' + (bd.niepelny ? ' (niepełny)' : '') : null ].filter(Boolean).join(', ') + '.');
  L.push('', 'WYNIKI:');
  const wy = [ [ 'wyn.kreat', 'kreatynina' ], [ 'wyn.kreatWyj', 'kreatynina wyjściowa' ], [ 'wyn.mocznik', 'mocznik' ], [ 'wyn.bili', 'bilirubina' ], [ 'wyn.plytki', 'płytki', '×10³/µl' ], [ 'wyn.wbc', 'leukocyty', '×10³/µl' ], [ 'wyn.hb', 'Hb', 'g/dl' ], [ 'wyn.na', 'Na', 'mmol/l' ], [ 'wyn.k', 'K', 'mmol/l' ] ]
    .filter(([key]) => maV(k, key)).map(([key, n, j]) => n + ' ' + fmt(val(k, key)) + ' ' + (pole(k, key).u || j || '') + ' (godz. ' + godz(czasPola(k, key)) + ')');
  L.push(wy.length ? wy.join('; ') : 'brak wpisanych wyników');
  if (maV(k, 'wyn.obraz')) L.push('Inne badania: ' + val(k, 'wyn.obraz'));
  L.push('', 'SKALE:', ...liniaSkal(k).map(x => '- ' + x));
  L.push('', 'OCENA – KARTA KWALIFIKACJI DO OIT:');
  L.push('- Potrzeby niedostępne na oddziale: ' + ((val(k, 'kwal.potrzeby') || []).join(', ') || 'brak wpisu'));
  L.push('- Poziom opieki (ESICM): ' + (val(k, 'kwal.poziom') || '–') + '; priorytet przyjęcia: ' + (val(k, 'kwal.priorytet') || '–') + ' (USA – model SCCM 1999, niezwalidowany, opisowy)');
  L.push('- Odwracalność ostrej przyczyny: ' + (val(k, 'kwal.odwr') || '–') + (val(k, 'kwal.odwrUzas') ? ' – ' + val(k, 'kwal.odwrUzas') : '') + '; wola chorego: ' + (val(k, 'kwal.wola') || 'brak wpisu'));
  L.push('- Miejsce w OIT: ' + (val(k, 'kwal.miejsce') || '–') + (val(k, 'kwal.miejsce') === 'brak' ? ' – plan: ' + (val(k, 'kwal.planBrak') || '–') + (val(k, 'kwal.ktoSzuka') ? ', ' + val(k, 'kwal.ktoSzuka') : '') : ''));
  L.push('- Oś czasu: wezwanie ' + godz(val(k, 'wez.godz')) + ' → ocena ' + godz(k.utworzono) + ' → decyzja ' + godz(val(k, 'kwal.tDecyzji')) + ' → przyjęcie ' + godz(val(k, 'kwal.tPrzyjecia')));
  L.push('- Decyzję podjął: ' + ({ specjalista: 'lekarz specjalista AiIT', rezydent: 'lekarz w trakcie specjalizacji z AiIT po uzgodnieniu ze specjalistą' + (val(k, 'kwal.ktoSpec') ? ' (' + val(k, 'kwal.ktoSpec') + ')' : '') }[val(k, 'kwal.kto')] || 'brak wpisu'));
  if (maV(k, 'kwal.powodOdmowy')) L.push('- Powód odmowy przyjęcia: ' + val(k, 'kwal.powodOdmowy'));
  const dec = DECYZJE.find(x => x[0] === val(k, 'dec.decyzja'));
  L.push('', 'DECYZJA: ' + (dec ? dec[1] : 'brak wpisu') + (val(k, 'dec.warunki') ? ' – warunki: ' + val(k, 'dec.warunki') : '') + (val(k, 'dec.uzas') ? '. Uzasadnienie: ' + val(k, 'dec.uzas') : ''));
  const nie = INTERWENCJE.filter(([id]) => val(k, 'zak.' + id) === 'nie');
  L.push('', 'ZAKRES INTERWENCJI' + (nie.length ? ' (' + (UST.termin || 'ograniczenie terapii podtrzymującej życie') + ')' : '') + ': ' + INTERWENCJE.map(([id, n]) => n + ': ' + ({ tak: 'tak', nie: 'nie' + (val(k, 'zak.' + id + '.typ') ? ' – ' + ({ niepodjecie: 'niepodjęcie', odstapienie: 'odstąpienie od trwającego leczenia' }[val(k, 'zak.' + id + '.typ')]) : ''), ustalenia: 'do ustalenia' }[val(k, 'zak.' + id)] || 'brak wpisu') + (id === 'inne' && val(k, 'zak.inneOpis') ? ' (' + val(k, 'zak.inneOpis') + ')' : '')).join('; ') + (val(k, 'zak.uzas') ? '. Uzasadnienie: ' + val(k, 'zak.uzas') : '') + '.');
  const zal = ZALECENIA.filter(([id]) => val(k, 'zal.' + id) === 'tak');
  L.push('', 'ZALECENIA:', ...(zal.length ? zal.map(([id, n]) => '- ' + n + (val(k, 'zal.' + id + '.t') ? ': ' + val(k, 'zal.' + id + '.t') : '')) : [ '- brak wpisanych zaleceń' ]));
  L.push('', 'KRYTERIA PONOWNEGO WEZWANIA: ' + kryteriaTekst(k));
  L.push('', 'ZANIM WYJDZIESZ: leki przeciwkrzepliwe/profilaktyka – ' + trzyTekst(k, 'zw.antykoag') + '; elektrolity – ' + trzyTekst(k, 'zw.elektrolity') + '; profilaktyka krwawienia z p.pok. – ' + trzyTekst(k, 'zw.ppi') + '; cele leczenia omówione – ' + (val(k, 'zw.cele') || 'brak wpisu') + '.');
  L.push('Rozmawiano z: ' + ((val(k, 'zw.rozmowy') || []).join(', ') || 'brak wpisu') + '.');
  L.push('PONOWNA OCENA: ' + (jest(val(k, 'dec.ocena')) ? 'godz. ' + godz(val(k, 'dec.ocena')) + ' (' + data(val(k, 'dec.ocena')) + ')' : 'brak wpisu') + '.');
  if (k.notatki && k.notatki.length) L.push('', 'NOTATKI SZYBKIE:', ...k.notatki.map(n => '- ' + godz(n.t) + (n.sekcja ? ' [' + n.sekcja + ']' : '') + ': ' + n.tekst));
  const br = brakiKonsultacji(k); if (br.length) L.push('', 'Nie oceniono (brak wpisu): ' + br.map(x => x.s.tytul + ' – ' + x.braki.join(', ')).join('; ') + '.');
  L.push('', 'Lekarz konsultujący: ____________________');
  return L.join('\n');
}
function kryteriaTekst(k) {
  const t = [];
  if (maV(k, 'kr.spo2')) t.push('SpO2 < ' + val(k, 'kr.spo2') + '%' + (val(k, 'kr.spo2mimo') ? ' mimo ' + val(k, 'kr.spo2mimo') : ''));
  if (maV(k, 'kr.rr')) t.push('częstość oddechów > ' + val(k, 'kr.rr') + '/min');
  if (maV(k, 'kr.sbp')) t.push('SBP < ' + val(k, 'kr.sbp') + ' mmHg');
  if (maV(k, 'kr.hr')) t.push('HR > ' + val(k, 'kr.hr') + '/min');
  if (val(k, 'kr.swiad') === 'tak') t.push('nowe zaburzenia świadomości');
  if (maV(k, 'kr.diuH')) t.push('diureza < 0,5 ml/kg/h przez ' + val(k, 'kr.diuH') + ' h');
  if (maV(k, 'kr.inne')) t.push(val(k, 'kr.inne'));
  return t.length ? t.join('; ') + '.' : 'brak wpisu.';
}
function notatkaSBAR(k) {
  const d = daneSkal(k); const n2 = S.news2(d), s2 = S.sofa2(d); const dec = DECYZJE.find(x => x[0] === val(k, 'dec.decyzja'));
  return [ 'SBAR – konsultacja AiIT ' + data(k.utworzono) + ' ' + godz(k.utworzono) + (k.demo ? ' [DEMO]' : ''),
    'S: ' + etykOdd(k) + ', s. ' + (val(k, 'wez.sala') || '–') + ', ' + etykChory(k) + '. Powód: ' + ((val(k, 'wez.powod') || []).join(', ') || '–') + '. NEWS2 ' + n2.suma + ' (' + n2.kompletnosc + '). Oddechy ' + fmt(d.rr) + ', SpO2 ' + fmt(d.spo2) + '%, MAP ' + fmt(d.map) + ', HR ' + fmt(d.hr) + ', ACVPU ' + (d.acvpu || '–') + '.',
    'B: ' + (val(k, 'wyw.rozp') || 'rozpoznanie –') + '. Leki krytyczne: ' + ((val(k, 'wyw.leki') || []).join(', ') || '–') + '. Stan sprzed choroby: ' + (val(k, 'wyw.przed') || '–') + '.',
    'A: ' + tekstPiatki(k).join(' | ') + '. SOFA-2 ' + s2.suma + ' (' + s2.kompletnosc + '). ' + tekstWlewow(k) + '.',
    'R: ' + (dec ? dec[1] : 'decyzja –') + '. Zalecenia: ' + (ZALECENIA.filter(([id]) => val(k, 'zal.' + id) === 'tak').map(([id, n]) => n + (val(k, 'zal.' + id + '.t') ? ' – ' + val(k, 'zal.' + id + '.t') : '')).join('; ') || '–') + '. Wezwać ponownie, jeśli: ' + kryteriaTekst(k) + ' Ponowna ocena: ' + godz(val(k, 'dec.ocena')) + '.' ].join('\n');
}

// ---------- Ekran konsultacji ----------
function paskPiatki(k) {
  return h('div', { class: 'piatka', id: 'piatka' }, PIATKA.map(([id, n]) => { const s = piatkaStan(k, id);
    const znak = { p: '○', z: '✓', o: '!', k: '!!', n: '–' }[s.stan];
    return h('button', { class: 'pt ' + (s.stan === 'p' ? '' : s.stan), onclick: () => idzKrok(id), 'aria-label': n + ' ' + s.tekst }, h('b', null, znak + ' ' + n), s.stan === 'p' ? 'brak' : s.tekst); }));
}
function idzKrok(id) { const k = aktualna(); if (!k) return; k.krok = id; ui.ekran = 'krok'; ui.param = null; zapisz(k); render(true); }
EKRANY.konsultacja = function () {
  const k = aktualna();
  if (ui.ekran === 'resus' && k) return ekranResus(k);
  if (ui.ekran === 'wznow' && k) return ekranWznow(k);
  if (ui.ekran === 'tryb') return ekranTrybu();
  if (!k || k.archiwum || ui.ekran !== 'krok') return ekranStartuKonsultacji();
  const kroki = krokiA(k); let i = kroki.findIndex(s => s.id === k.krok); if (i < 0) { i = 0; k.krok = kroki[0].id; }
  const s = kroki[i];
  const naglowek = h('div', { class: 'gora' },
    h('div', { class: 'skala' }, h('div', null, h('h1', null, s.tytul), h('div', { class: 'pod' }, etykOdd(k) + ' · ' + (val(k, 'wez.sala') || 's. –') + ' · ' + etykChory(k), k.demo ? h('span', { class: 'demo' }, 'DEMO') : null)),
      h('button', { class: 'maly', onclick: () => listaKrokow(k) }, (i + 1) + '/' + kroki.length + ' ▾')),
    paskPiatki(k),
    h('div', { class: 'postep' }, kroki.map((x, j) => h('i', { class: j === i ? 'a' : (x.wymagane(k).every(([, ok]) => ok) && j < i ? 'd' : '') }))));
  const tresc = h('div', { class: 'tresc zkrok' }, s.render(k));
  const stopka = h('div', { class: 'stopka' },
    h('button', { onclick: () => { if (i > 0) idzKrok(kroki[i - 1].id); }, 'aria-label': 'Wstecz' }, '◀'),
    h('button', { onclick: () => notatkaSzybka(k) }, '✎ Notatka'),
    i < kroki.length - 1 ? h('button', { class: 'glowny', onclick: () => idzKrok(kroki[i + 1].id) }, 'Dalej ▶') : h('button', { class: 'glowny', onclick: () => idzDo('dyzur') }, 'Do dyżuru'));
  return h('div', null, naglowek, tresc, stopka);
};
function listaKrokow(k) {
  okno([ h('h2', null, 'Kroki konsultacji'), h('ul', { class: 'lista' }, krokiA(k).map(s => { const w = s.wymagane(k); const ok = w.every(([, o]) => o); const n = w.filter(([, o]) => !o).length;
    return h('li', null, h('button', { class: 'pelny', style: 'text-align:left;display:flex;justify-content:space-between', onclick: () => { zamknijOkno(); idzKrok(s.id); } },
      h('span', null, (w.length ? (ok ? '✓ ' : '○ ') : '· ') + s.tytul), n ? h('span', { class: 'uw' }, 'brak ' + n) : h('span'))); })) ]);
}
function notatkaSzybka(k) {
  const t = h('textarea', { placeholder: 'Dyktuj mikrofonem klawiatury albo pisz', style: 'min-height:140px' });
  const sek = h('select', null, h('option', { value: '' }, 'Bez przypisania (przypiszesz później)'), krokiA(k).filter(s => ![ 'bramka', 'notatka' ].includes(s.id)).map(s => h('option', { value: s.tytul, selected: s.id === k.krok }, s.tytul)));
  okno([ h('h2', null, 'Notatka szybka'), t, h('div', { style: 'margin:10px 0' }, sek),
    h('button', { class: 'pelny glowny', onclick: () => { if (t.value.trim()) { k.notatki.push({ t: Date.now(), tekst: t.value.trim(), sekcja: sek.value || null }); zapisz(k); } zamknijOkno(); render(); } }, 'Zapisz'),
    k.notatki.length ? h('div', { style: 'margin-top:12px' }, h('h3', null, 'Zapisane'), h('ul', { class: 'lista' }, k.notatki.map(n => h('li', null, h('div', { class: 'male' }, godz(n.t) + ' · ' + (n.sekcja || 'bez przypisania')), n.tekst)))) : null ]);
  setTimeout(() => t.focus(), 50);
}
function ekranWznow(k) {
  const s = KROKI[k.krok] || KROKI.k0; const br = s.wymagane(k).filter(([, ok]) => !ok).map(([e]) => e);
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Wracasz do konsultacji')), h('div', { class: 'tresc' },
    h('div', { class: 'karta' }, h('div', { class: 'pod' }, etykOdd(k) + ' · ' + (val(k, 'wez.sala') || 's. –') + ' · ' + etykChory(k)),
      h('h2', { style: 'margin-top:8px' }, 'Skończyłeś na: ' + s.tytul), br.length ? h('p', null, 'Brakuje: ' + br.join(', ')) : h('p', { class: 'ok' }, 'Ten krok jest zamknięty.'),
      h('p', { class: 'male' }, 'Twarda piątka: ' + PIATKA.map(([id, n]) => n + (piatkaStan(k, id).stan === 'p' ? ' ○' : ' ✓')).join('  '))),
    h('button', { class: 'pelny glowny', onclick: () => idzKrok(k.krok) }, 'Wróć do konsultacji'),
    h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => idzDo('dyzur') }, 'Przejdź do dyżuru')));
}
function ekranStartuKonsultacji() {
  const otwarte = KONS.filter(k => !k.archiwum && k.status === 'otwarta').sort((a, b) => b.zmieniono - a.zmieniono);
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Konsultacja')), h('div', { class: 'tresc' },
    h('button', { class: 'pelny glowny', onclick: () => idzDo('konsultacja', 'tryb') }, '+ Nowa konsultacja'),
    otwarte.length ? h('div', { class: 'karta', style: 'margin-top:12px' }, h('h2', null, 'Otwarte konsultacje'), h('ul', { class: 'lista' }, otwarte.map(k => h('li', null,
      h('button', { class: 'pelny', style: 'text-align:left', onclick: () => { ui.kid = k.id; idzKrok(k.krok || 'k0'); } }, etykOdd(k) + ' · ' + (val(k, 'wez.sala') || 's. –') + ' · ' + etykChory(k) + (k.demo ? ' · DEMO' : ''),
        h('div', { class: 'male' }, 'Krok: ' + ((KROKI[k.krok] || {}).tytul || '–') + ' · zmieniono ' + godz(k.zmieniono))))))) : null));
}
function ekranTrybu() {
  const nowa = () => { if (!DYZUR.start) { DYZUR.start = Date.now(); zapiszDyzur(); } const k = nowaKonsultacja(); k.krok = 'k0'; KONS.push(k); zapisz(k); ui.kid = k.id; idzKrok('k0'); };
  return h('div', null, h('div', { class: 'gora' }, h('h1', null, 'Nowa konsultacja – tryb')), h('div', { class: 'tresc' },
    h('button', { class: 'pelny glowny', style: 'min-height:72px', onclick: nowa }, 'A. Pogorszenie stanu / kwalifikacja do OIT'),
    h('button', { class: 'pelny', style: 'min-height:72px;margin-top:10px', onclick: () => komunikat('Tryb B (uraz) powstanie w Etapie 3.') }, 'B. Uraz – Etap 3'),
    h('button', { class: 'pelny', style: 'min-height:72px;margin-top:10px', onclick: () => komunikat('Pełny tryb C powstanie w Etapie 2. Skrót (zakres interwencji) jest w trybie A.') }, 'C. Cele leczenia i ograniczenie terapii – Etap 2')));
}

// ---------- Tryb resuscytacji ----------
let resusTimer = null;
function otworzResus(k) { if (!k.resus) { k.resus = { start: Date.now(), stemple: [], rosc: null }; zapisz(k); } ui.kid = k.id; ui.tab = 'konsultacja'; ui.ekran = 'resus'; render(true); }
function ekranResus(k) {
  const r = k.resus; const stoper = h('div', { class: 'stoper', id: 'stoper' }, '00:00');
  clearInterval(resusTimer);
  const tick = () => { const el = document.getElementById('stoper'); if (!el || ui.ekran !== 'resus') { clearInterval(resusTimer); return; } const s = Math.floor((Date.now() - r.start) / 1000); el.textContent = dwa(Math.floor(s / 60)) + ':' + dwa(s % 60); };
  resusTimer = setInterval(tick, 500); setTimeout(tick, 0);
  const stempel = co => { r.stemple.push({ t: Date.now(), co }); zapisz(k); render(); };
  const przyciski = [ 'Adrenalina', 'Wyładowanie', 'Amiodaron', 'Intubacja', 'Dostęp naczyniowy', 'Inny lek' ];
  return h('div', null, h('div', { class: 'gora' }, h('h1', { class: 'kr' }, 'Tryb resuscytacji'), h('div', { class: 'pod' }, 'Start ' + godz(r.start) + ' · ' + etykOdd(k))),
    h('div', { class: 'tresc' }, stoper,
      h('div', { class: 'wiersz2' }, przyciski.map(p => h('button', { style: 'min-height:64px', onclick: () => {
        if (p === 'Inny lek') { const t = h('input', { placeholder: 'Nazwa i dawka' }); okno([ h('h2', null, 'Inny lek'), t, h('button', { class: 'pelny glowny', style: 'margin-top:10px', onclick: () => { zamknijOkno(); if (t.value.trim()) stempel(t.value.trim()); } }, 'Zapisz godzinę') ]); setTimeout(() => t.focus(), 50); }
        else stempel(p); } }, p))),
      h('button', { class: 'pelny glowny', style: 'margin-top:10px;min-height:64px', onclick: () => { r.rosc = Date.now(); r.stemple.push({ t: r.rosc, co: 'ROSC' }); zapisz(k); render(); } }, 'ROSC'),
      r.rosc ? h('div', { style: 'margin-top:10px' }, kartaInfo('poROSC')) : null,
      h('div', { class: 'karta', style: 'margin-top:10px' }, h('h2', null, 'Oś czasu'), h('ul', { class: 'lista' }, r.stemple.slice().reverse().map(s => h('li', null, h('b', null, godz(s.t)), ' · +' + trwanie(s.t - r.start) + ' · ' + s.co)))),
      h('button', { class: 'pelny', onclick: () => { clearInterval(resusTimer); idzKrok(k.krok || 'k0'); } }, 'Wróć do konsultacji')));
}

// ---------- Stopery ----------
function stoperOddechow(k) {
  let licz = 0, start = null, t = null;
  const info = h('div', { class: 'stoper' }, '30'); const lic = h('p', { style: 'text-align:center' }, 'Oddechy: 0');
  const btn = h('button', { class: 'pelny glowny', style: 'min-height:90px;font-size:22px' }, 'Start – potem stukaj przy każdym oddechu');
  btn.onclick = () => {
    if (!start) { start = Date.now(); btn.textContent = 'Oddech'; t = setInterval(() => { const z = 30 - Math.floor((Date.now() - start) / 1000); info.textContent = Math.max(z, 0); if (z <= 0) { clearInterval(t); const w = licz * 2; info.textContent = w + '/min'; btn.textContent = 'Zapisz ' + w + '/min'; btn.onclick = () => { ustaw(k, 'par.rr', w); zamknijOkno(); render(); }; } }, 200); return; }
    licz++; lic.textContent = 'Oddechy: ' + licz;
  };
  okno([ h('h2', null, 'Częstość oddechów – 30 s × 2'), info, lic, btn, h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => { clearInterval(t); zamknijOkno(); } }, 'Anuluj') ]);
}
function stoperCRT(k) {
  const U = MER.tresc.reguly.crt.uciskS; let faza = 0, start = null, t = null;
  const info = h('div', { class: 'stoper' }, '–'); const opis = h('p', { style: 'text-align:center' }, 'Uciśnij opuszkę palca i dotknij „Start ucisku”.');
  const btn = h('button', { class: 'pelny glowny', style: 'min-height:90px;font-size:22px' }, 'Start ucisku (' + U + ' s)');
  btn.onclick = () => {
    if (faza === 0) { faza = 1; start = Date.now(); btn.textContent = 'Uciskaj…'; t = setInterval(() => { const z = U - (Date.now() - start) / 1000; info.textContent = Math.max(0, Math.ceil(z)); if (z <= 0) { clearInterval(t); faza = 2; opis.textContent = 'Puść i dotknij, gdy kolor wróci.'; start = Date.now(); btn.textContent = 'Kolor wrócił'; t = setInterval(() => { info.textContent = ((Date.now() - start) / 1000).toFixed(1).replace('.', ',') + ' s'; }, 100); } }, 100); }
    else if (faza === 2) { clearInterval(t); const s = Math.round((Date.now() - start) / 100) / 10; info.textContent = fmt(s) + ' s'; faza = 3; btn.textContent = 'Zapisz ' + fmt(s) + ' s'; btn.onclick = () => { ustaw(k, 'crt.s', s); zamknijOkno(); render(); }; }
  };
  okno([ h('h2', null, 'Stoper CRT'), info, opis, btn, h('button', { class: 'pelny', style: 'margin-top:8px', onclick: () => { clearInterval(t); zamknijOkno(); } }, 'Anuluj') ]);
}
