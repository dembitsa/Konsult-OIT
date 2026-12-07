/* KonsultOIT – autotest. Wartości oczekiwane wpisane ręcznie z załączników promptu
   (niezależnie od pliku merytoryki), żeby test wykrył błąd w którymkolwiek z nich. */
(function (root) {
  'use strict';
  const T = [];
  const t = (grupa, nazwa, fn) => T.push({ grupa, nazwa, fn });
  const eq = (a, b, opis) => { if (a !== b) throw new Error((opis || '') + ' oczekiwano ' + b + ', jest ' + a); };
  const blisko = (a, b, tol, opis) => { if (a == null || Math.abs(a - b) > tol) throw new Error((opis || '') + ' oczekiwano ≈' + b + ', jest ' + a); };
  const H = 3600e3;
  const TERAZ = Date.UTC(2026, 11, 6, 12, 0);

  function seria(grupa, id, przypadki) {
    przypadki.forEach(([v, pkt]) => t(grupa, id + ': ' + String(v).replace('.', ',') + ' → ' + pkt, S => eq(S.przedzial(id, v).pkt, pkt)));
  }

  // ---------- NEWS2 ----------
  seria('NEWS2', 'news2.oddechy', [ [5, 3], [8, 3], [9, 1], [11, 1], [12, 0], [20, 0], [21, 2], [24, 2], [25, 3], [40, 3] ]);
  seria('NEWS2', 'news2.spo2_skala1', [ [85, 3], [91, 3], [92, 2], [93, 2], [94, 1], [95, 1], [96, 0], [100, 0] ]);
  seria('NEWS2', 'news2.spo2_skala2_powietrze', [ [83, 3], [84, 2], [85, 2], [86, 1], [87, 1], [88, 0], [92, 0], [93, 0], [99, 0] ]);
  seria('NEWS2', 'news2.spo2_skala2_tlen', [ [83, 3], [84, 2], [86, 1], [88, 0], [92, 0], [93, 1], [94, 1], [95, 2], [96, 2], [97, 3], [100, 3] ]);
  seria('NEWS2', 'news2.sbp', [ [80, 3], [90, 3], [91, 2], [100, 2], [101, 1], [110, 1], [111, 0], [219, 0], [220, 3] ]);
  seria('NEWS2', 'news2.hr', [ [40, 3], [41, 1], [50, 1], [51, 0], [90, 0], [91, 1], [110, 1], [111, 2], [130, 2], [131, 3] ]);
  seria('NEWS2', 'news2.temp', [ [34.0, 3], [35.0, 3], [35.1, 1], [36.0, 1], [36.1, 0], [38.0, 0], [38.1, 1], [39.0, 1], [39.1, 2] ]);
  seria('Reguła R1 (luki)', 'news2.temp', [ [35.05, 3], [36.05, 1], [38.05, 0], [39.05, 1] ]);

  const norma = { rr: 16, spo2: 97, skalaSpO2: 1, tlen: false, sbp: 125, hr: 75, acvpu: 'A', temp: 36.8 };
  t('NEWS2', 'wszystko w normie → 0, obserwacja co 12 h', S => { const r = S.news2(norma); eq(r.suma, 0); eq(r.poziom, 'zero'); });
  t('NEWS2', 'tlenoterapia = 2 pkt', S => eq(S.news2(Object.assign({}, norma, { tlen: true })).suma, 2));
  t('NEWS2', 'pojedynczy parametr 3 pkt → pilna ocena', S => { const r = S.news2(Object.assign({}, norma, { rr: 25 })); eq(r.suma, 3); eq(r.poziom, 'pilna'); });
  t('NEWS2', 'nowe splątanie (C) = 3 pkt', S => eq(S.news2(Object.assign({}, norma, { acvpu: 'C' })).suma, 3));
  t('NEWS2', 'suma 4 bez trójki → co 4–6 h', S => { const r = S.news2(Object.assign({}, norma, { rr: 22, hr: 95, sbp: 105 })); eq(r.suma, 4); eq(r.poziom, 'niska'); });
  t('NEWS2', 'suma 5 → pilna', S => { const r = S.news2(Object.assign({}, norma, { rr: 22, hr: 115, sbp: 105 })); eq(r.suma, 5); eq(r.poziom, 'pilna'); });
  t('NEWS2', 'suma 7 → tryb nagły', S => { const r = S.news2(Object.assign({}, norma, { rr: 22, hr: 115, sbp: 105, tlen: true })); eq(r.suma, 7); eq(r.poziom, 'nagla'); });
  t('NEWS2', 'brak temperatury → niekompletny, bez reakcji', S => { const r = S.news2(Object.assign({}, norma, { temp: null })); eq(r.kompletny, false); eq(r.poziom, null); eq(r.kompletnosc, '6/7'); });
  t('NEWS2', 'skala 2, SpO2 95% na tlenie → 2 pkt za SpO2', S => eq(S.news2(Object.assign({}, norma, { skalaSpO2: 2, spo2: 95, tlen: true })).skladowe.spo2.pkt, 2));
  t('NEWS2', 'skala 2, SpO2 95% bez tlenu → 0 pkt za SpO2', S => eq(S.news2(Object.assign({}, norma, { skalaSpO2: 2, spo2: 95, tlen: false })).skladowe.spo2.pkt, 0));

  // ---------- SOFA (1996) ----------
  seria('SOFA (1996)', 'sofa1996.plytki', [ [150, 0], [149, 1], [100, 1], [99, 2], [50, 2], [49, 3], [20, 3], [19, 4] ]);
  seria('SOFA (1996)', 'sofa1996.bilirubina', [ [1.1, 0], [1.2, 1], [1.9, 1], [2.0, 2], [5.9, 2], [6.0, 3], [11.9, 3], [12.0, 4] ]);
  seria('SOFA (1996)', 'sofa1996.gcs', [ [15, 0], [14, 1], [13, 1], [12, 2], [10, 2], [9, 3], [6, 3], [5, 4], [3, 4] ]);
  seria('SOFA (1996)', 'sofa1996.kreatynina', [ [1.1, 0], [1.2, 1], [1.9, 1], [2.0, 2], [3.4, 2], [3.5, 3], [4.9, 3], [5.0, 4] ]);
  seria('SOFA (1996)', 'sofa1996.diureza_dobowa', [ [199, 4], [200, 3], [499, 3], [500, 0] ]);
  seria('Reguła R1 (luki)', 'sofa1996.bilirubina', [ [1.95, 1], [5.95, 2], [11.95, 3] ]);
  seria('Reguła R1 (luki)', 'sofa1996.kreatynina', [ [1.95, 1], [3.45, 2], [4.95, 3] ]);

  const art = (pao2, fio2, wsparcie) => ({ probka: 'tetnicza', pao2, fio2, wsparcie });
  t('SOFA (1996)', 'PaO2/FiO2 400 → 0', S => eq(S.sofa1996oddech(art(84, 0.21)).pkt, 0));
  t('SOFA (1996)', 'PaO2/FiO2 399 → 1', S => eq(S.sofa1996oddech(art(119.7, 0.3)).pkt, 1));
  t('SOFA (1996)', 'PaO2/FiO2 300 → 1', S => eq(S.sofa1996oddech(art(90, 0.3)).pkt, 1));
  t('SOFA (1996)', 'PaO2/FiO2 299 → 2', S => eq(S.sofa1996oddech(art(89.7, 0.3)).pkt, 2));
  t('SOFA (1996)', 'PaO2/FiO2 150, wentylacja inwazyjna → 3', S => eq(S.sofa1996oddech(art(75, 0.5, 'inwazyjna')).pkt, 3));
  t('SOFA (1996)', 'PaO2/FiO2 150, maska → maks. 2', S => eq(S.sofa1996oddech(art(75, 0.5, 'maska')).pkt, 2));
  t('SOFA (1996)', 'PaO2/FiO2 90, wentylacja inwazyjna → 4', S => eq(S.sofa1996oddech(art(54, 0.6, 'inwazyjna')).pkt, 4));
  t('SOFA (1996)', 'PaO2/FiO2 150 na HFNO → czeka na weryfikację', S => eq(S.sofa1996oddech(art(75, 0.5, 'HFNO')).pkt, null));
  t('SOFA (1996)', 'krew żylna → brak danych', S => eq(S.sofa1996oddech({ probka: 'zylna', pao2: 40, fio2: 0.21 }).pkt, null));

  const wl = (lek, dawka, h) => ({ lek, dawka, startTs: h == null ? null : TERAZ - h * H });
  const kr = (wlewy, map) => ({ teraz: TERAZ, wlewy, map });
  t('SOFA (1996)', 'MAP 70 bez leków → 0', S => eq(S.sofa1996krazenie(kr([], 70)).pkt, 0));
  t('SOFA (1996)', 'MAP 69 bez leków → 1', S => eq(S.sofa1996krazenie(kr([], 69)).pkt, 1));
  t('SOFA (1996)', 'dobutamina (dowolna dawka) → 2', S => eq(S.sofa1996krazenie(kr([ wl('dobutamina', 3, 2) ], 75)).pkt, 2));
  t('SOFA (1996)', 'dopamina 5 → 2', S => eq(S.sofa1996krazenie(kr([ wl('dopamina', 5, 2) ], 75)).pkt, 2));
  t('SOFA (1996)', 'dopamina 5,1 → 3', S => eq(S.sofa1996krazenie(kr([ wl('dopamina', 5.1, 2) ], 75)).pkt, 3));
  t('SOFA (1996)', 'dopamina 15 → 3', S => eq(S.sofa1996krazenie(kr([ wl('dopamina', 15, 2) ], 75)).pkt, 3));
  t('SOFA (1996)', 'dopamina 15,1 → 4', S => eq(S.sofa1996krazenie(kr([ wl('dopamina', 15.1, 2) ], 75)).pkt, 4));
  t('SOFA (1996)', 'noradrenalina 0,1 → 3', S => eq(S.sofa1996krazenie(kr([ wl('noradrenalina', 0.1, 2) ], 75)).pkt, 3));
  t('SOFA (1996)', 'noradrenalina 0,11 → 4', S => eq(S.sofa1996krazenie(kr([ wl('noradrenalina', 0.11, 2) ], 75)).pkt, 4));
  t('SOFA (1996)', 'adrenalina 0,1 → 3', S => eq(S.sofa1996krazenie(kr([ wl('adrenalina', 0.1, 2) ], 75)).pkt, 3));
  t('SOFA (1996)', 'wlew krótszy niż 1 h nie liczy się', S => eq(S.sofa1996krazenie(kr([ wl('noradrenalina', 0.5, 0.5) ], 75)).pkt, 0));
  t('SOFA (1996)', 'brak godziny rozpoczęcia wlewu → brak danych', S => eq(S.sofa1996krazenie(kr([ wl('noradrenalina', 0.05, null) ], 75)).pkt, null));
  t('SOFA (1996)', 'nerki: zbiórka 12 h nie daje diurezy dobowej', S => eq(S.sofa1996nerki({ diurezaMl: 100, diurezaH: 12 }).pkt, null));
  t('SOFA (1996)', 'nerki: 24 h, 150 ml → 4', S => eq(S.sofa1996nerki({ diurezaMl: 150, diurezaH: 24 }).pkt, 4));

  // ---------- SOFA-2 ----------
  seria('SOFA-2', 'sofa2.mozg', [ [15, 0], [14, 1], [13, 1], [12, 2], [9, 2], [8, 3], [6, 3], [5, 4], [3, 4] ]);
  seria('SOFA-2', 'sofa2.pf', [ [301, 0], [300, 1], [226, 1], [225, 2], [151, 2], [150, 3], [76, 3], [75, 4] ]);
  seria('SOFA-2', 'sofa2.sf', [ [301, 0], [300, 1], [251, 1], [250, 2], [201, 2], [200, 3], [121, 3], [120, 4] ]);
  seria('SOFA-2', 'sofa2.watroba', [ [1.2, 0], [1.21, 1], [3.0, 1], [3.01, 2], [6.0, 2], [6.1, 3], [12.0, 3], [12.1, 4] ]);
  seria('SOFA-2', 'sofa2.kreatynina', [ [1.2, 0], [1.3, 1], [2.0, 1], [2.1, 2], [3.5, 2], [3.6, 3] ]);
  seria('SOFA-2', 'sofa2.plytki', [ [151, 0], [150, 1], [101, 1], [100, 2], [81, 2], [80, 3], [51, 3], [50, 4] ]);
  seria('SOFA-2', 'sofa2.krazenie_map', [ [70, 0], [69, 1], [60, 1], [59, 2], [50, 2], [49, 3], [40, 3], [39, 4] ]);
  seria('Reguła R1 (luki)', 'sofa2.krazenie_map', [ [69.5, 1], [59.5, 2], [49.5, 3] ]);

  t('SOFA-2', 'mózg: leczenie majaczenia przy GCS 15 → 1', S => eq(S.sofa2mozg({ gcs: 15, lekiMajaczenia: true }).pkt, 1));
  t('SOFA-2', 'mózg: sedacja, GCS sprzed sedacji 12 → 2', S => eq(S.sofa2mozg({ gcs: 3, sedacja: true, gcsPrzedSedacja: 12 }).pkt, 2));
  t('SOFA-2', 'mózg: sedacja, GCS sprzed sedacji nieznany → 0', S => eq(S.sofa2mozg({ gcs: 3, sedacja: true }).pkt, 0));
  t('SOFA-2', 'oddech: PaO2/FiO2 150 bez zaawansowanego wsparcia → 2', S => eq(S.sofa2oddech(art(75, 0.5, 'maska')).pkt, 2));
  t('SOFA-2', 'oddech: PaO2/FiO2 150 na HFNO → 3', S => eq(S.sofa2oddech(art(75, 0.5, 'HFNO')).pkt, 3));
  t('SOFA-2', 'oddech: PaO2/FiO2 75 na NIV → 4', S => eq(S.sofa2oddech(art(75, 1.0, 'NIV')).pkt, 4));
  t('SOFA-2', 'oddech: 75 bez wsparcia, wsparcie wykluczone → 4', S => eq(S.sofa2oddech(Object.assign(art(75, 1.0, 'maska'), { wsparcieWykluczone: true })).pkt, 4));
  t('SOFA-2', 'oddech: ECMO → 4', S => eq(S.sofa2oddech({ ecmo: true }).pkt, 4));
  t('SOFA-2', 'oddech: SpO2/FiO2 = 300 (90% / 0,3) → 1', S => eq(S.sofa2oddech({ spo2: 90, fio2: 0.3 }).pkt, 1));
  t('SOFA-2', 'oddech: SpO2 98% bez PaO2 → brak danych', S => eq(S.sofa2oddech({ spo2: 98, fio2: 0.21 }).pkt, null));

  t('SOFA-2', 'krążenie: MAP 70 bez leków → 0', S => eq(S.sofa2krazenie(kr([], 70)).pkt, 0));
  t('SOFA-2', 'krążenie: MAP 69 bez leków → 1', S => eq(S.sofa2krazenie(kr([], 69)).pkt, 1));
  t('SOFA-2', 'krążenie: noradrenalina 0,2 → 2', S => eq(S.sofa2krazenie(kr([ wl('noradrenalina', 0.2, 2) ], 65)).pkt, 2));
  t('SOFA-2', 'krążenie: noradrenalina 0,21 → 3', S => eq(S.sofa2krazenie(kr([ wl('noradrenalina', 0.21, 2) ], 65)).pkt, 3));
  t('SOFA-2', 'krążenie: noradrenalina 0,4 → 3', S => eq(S.sofa2krazenie(kr([ wl('noradrenalina', 0.4, 2) ], 65)).pkt, 3));
  t('SOFA-2', 'krążenie: noradrenalina 0,41 → 4', S => eq(S.sofa2krazenie(kr([ wl('noradrenalina', 0.41, 2) ], 65)).pkt, 4));
  t('SOFA-2', 'krążenie: noradrenalina 0,1 + adrenalina 0,15 (łącznie 0,25) → 3', S => eq(S.sofa2krazenie(kr([ wl('noradrenalina', 0.1, 2), wl('adrenalina', 0.15, 2) ], 65)).pkt, 3));
  t('SOFA-2', 'krążenie: noradrenalina 0,1 + dobutamina → 3', S => eq(S.sofa2krazenie(kr([ wl('noradrenalina', 0.1, 2), wl('dobutamina', 5, 2) ], 65)).pkt, 3));
  t('SOFA-2', 'krążenie: noradrenalina 0,3 + dobutamina → 4', S => eq(S.sofa2krazenie(kr([ wl('noradrenalina', 0.3, 2), wl('dobutamina', 5, 2) ], 65)).pkt, 4));
  t('SOFA-2', 'krążenie: sama dobutamina → 2', S => eq(S.sofa2krazenie(kr([ wl('dobutamina', 5, 2) ], 65)).pkt, 2));
  t('SOFA-2', 'krążenie: inny lek bez dawki (np. wazopresyna) → 2', S => eq(S.sofa2krazenie(kr([ wl('inny', null, 2) ], 65)).pkt, 2));
  [ [20, 2], [20.1, 3], [40, 3], [40.1, 4] ].forEach(([d, p]) => t('SOFA-2', 'krążenie: sama dopamina ' + String(d).replace('.', ',') + ' → ' + p, S => eq(S.sofa2krazenie(kr([ wl('dopamina', d, 2) ], 65)).pkt, p)));
  t('SOFA-2', 'krążenie: mechaniczne wspomaganie → 4', S => eq(S.sofa2krazenie({ mechWspomaganie: true }).pkt, 4));
  t('SOFA-2', 'krążenie: leki wykluczone, MAP 49 → 3', S => eq(S.sofa2krazenie({ lekiWykluczone: true, map: 49 }).pkt, 3));

  const ne = o => Object.assign({ teraz: TERAZ }, o);
  t('SOFA-2', 'nerki: leczenie nerkozastępcze → 4', S => eq(S.sofa2nerki(ne({ rrt: 'tak' })).pkt, 4));
  t('SOFA-2', 'nerki: przewlekła dializoterapia → 4', S => eq(S.sofa2nerki(ne({ rrt: 'przewlekla' })).pkt, 4));
  t('SOFA-2', 'nerki: kreatynina 1,5 + K 6,0 → 4 (kryteria RRT)', S => eq(S.sofa2nerki(ne({ kreatynina: 1.5, k: 6.0 })).pkt, 4));
  t('SOFA-2', 'nerki: kreatynina 1,5 + K 5,9 → 1', S => eq(S.sofa2nerki(ne({ kreatynina: 1.5, k: 5.9 })).pkt, 1));
  t('SOFA-2', 'nerki: kreatynina 1,5 + pH 7,20 i HCO3 12 → 4', S => eq(S.sofa2nerki(ne({ kreatynina: 1.5, ph: 7.20, hco3: 12 })).pkt, 4));
  t('SOFA-2', 'nerki: kreatynina 1,5 + pH 7,21 i HCO3 12 → 1', S => eq(S.sofa2nerki(ne({ kreatynina: 1.5, ph: 7.21, hco3: 12 })).pkt, 1));
  t('SOFA-2', 'nerki: diureza 0,4 ml/kg/h przez 6 h → 1', S => eq(S.sofa2nerki(ne({ diurezaMlKgH: 0.4, diurezaH: 6, diurezaMl: 168 })).pkt, 1));
  t('SOFA-2', 'nerki: diureza 0,4 ml/kg/h przez 12 h → 2', S => eq(S.sofa2nerki(ne({ diurezaMlKgH: 0.4, diurezaH: 12, diurezaMl: 336 })).pkt, 2));
  t('SOFA-2', 'nerki: diureza 0,29 ml/kg/h przez 24 h → 3', S => eq(S.sofa2nerki(ne({ diurezaMlKgH: 0.29, diurezaH: 24, diurezaMl: 487 })).pkt, 3));
  t('SOFA-2', 'nerki: anuria 12 h → 3', S => eq(S.sofa2nerki(ne({ diurezaMlKgH: 0, diurezaH: 12, diurezaMl: 0 })).pkt, 3));
  t('SOFA-2', 'nerki: diureza 0,25 przez 7 h + K 6,1 → 4', S => eq(S.sofa2nerki(ne({ kreatynina: 1.0, diurezaMlKgH: 0.25, diurezaH: 7, diurezaMl: 120, k: 6.1 })).pkt, 4));
  t('SOFA-2', 'suma z brakami: brakujące układy = 0 i kompletność 2/6', S => {
    const r = S.sofa2({ teraz: TERAZ, bilirubina: 3.5, plytki: 70 });
    eq(r.suma, 5); eq(r.policzone, 2);
  });

  // ---------- KDIGO ----------
  seria('KDIGO', 'kdigo.stosunek', [ [1.49, 0], [1.5, 1], [1.9, 1], [2.0, 2], [2.9, 2], [3.0, 3] ]);
  seria('Reguła R1 (luki)', 'kdigo.stosunek', [ [1.95, 1], [2.95, 2] ]);
  t('KDIGO', 'kreatynina 3,6 / wyjściowa 1,2 (= ×3) → stopień 3', S => eq(S.kdigo({ kreatynina: 3.6, kreatyninaWyj: 1.2 }).stopien, 3));
  t('KDIGO', 'wzrost o 0,3 mg/dl w 48 h → stopień 1', S => eq(S.kdigo({ kreatynina: 1.3, kreatyninaWyj: 1.0, kreatyninaTs: TERAZ, kreatyninaWyjTs: TERAZ - 40 * H }).stopien, 1));
  t('KDIGO', 'wzrost o 0,3 mg/dl w 72 h → stopień 0', S => eq(S.kdigo({ kreatynina: 1.3, kreatyninaWyj: 1.0, kreatyninaTs: TERAZ, kreatyninaWyjTs: TERAZ - 72 * H }).stopien, 0));
  t('KDIGO', 'kreatynina ≥ 4,0 mg/dl → stopień 3', S => eq(S.kdigo({ kreatynina: 4.0 }).stopien, 3));
  t('KDIGO', 'diureza 0,4 ml/kg/h przez 12 h → stopień 2', S => eq(S.kdigo({ diurezaMlKgH: 0.4, diurezaH: 12, diurezaMl: 300 }).stopien, 2));
  t('KDIGO', 'brak kreatyniny wyjściowej i diurezy → nieocenione', S => eq(S.kdigo({ kreatynina: 1.5 }).stopien, null));

  // ---------- Masa należna, eGFR, dawki, przeliczniki ----------
  t('Obliczenia', 'masa należna: mężczyzna 175 cm → 70,566 kg', S => blisko(S.masaNalezna(175, 'M'), 70.566, 0.001));
  t('Obliczenia', 'masa należna: kobieta 160 cm → 52,416 kg', S => blisko(S.masaNalezna(160, 'K'), 52.416, 0.001));
  t('Obliczenia', 'masa należna: mężczyzna 150 cm → minimum 50 kg', S => eq(S.masaNalezna(150, 'M'), 50));
  t('Obliczenia', 'masa należna: kobieta 140 cm → minimum 45,5 kg', S => eq(S.masaNalezna(140, 'K'), 45.5));
  t('Obliczenia', 'eGFR: M, 60 lat, kreatynina 1,0 → 81,44', S => blisko(S.egfr(1.0, 60, 'M'), 81.4429, 0.01));
  t('Obliczenia', 'eGFR: K, 50 lat, kreatynina 0,6 → 106,28', S => blisko(S.egfr(0.6, 50, 'K'), 106.2808, 0.01));
  t('Obliczenia', 'eGFR: K, 75 lat, kreatynina 2,5 → 18,19', S => blisko(S.egfr(2.5, 75, 'K'), 18.1876, 0.01));
  t('Obliczenia', 'eGFR: M, 40 lat, kreatynina 0,9 → 106,46', S => blisko(S.egfr(0.9, 40, 'M'), 106.4606, 0.01));
  t('Obliczenia', 'dawka: 10 ml/h, 4 mg/50 ml, 70 kg → 0,1905 mcg/kg/min', S => blisko(S.dawka({ mlh: 10, mg: 4, ml: 50, masa: 70 }), 0.19048, 0.0001));
  t('Obliczenia', 'dawka: noradrenalina 8 mg jednowodnego dwuwinianu = 4 mg zasady', S => blisko(S.dawka({ mlh: 10, mg: 8, ml: 50, masa: 70, sol: 'jednowodny dwuwinian' }), 0.19048, 0.0001));
  t('Obliczenia', 'dawka: chlorowodorek 1,22 mg = 1 mg zasady', S => blisko(S.dawka({ mlh: 6, mg: 1.22, ml: 1, masa: 100 }) / S.dawka({ mlh: 6, mg: 1.22, ml: 1, masa: 100, sol: 'chlorowodorek' }), 1.22, 0.0001));
  t('Obliczenia', 'dawka: 5 ml/h, 1 mg/50 ml, 60 kg → 0,0278 mcg/kg/min', S => blisko(S.dawka({ mlh: 5, mg: 1, ml: 50, masa: 60 }), 0.027778, 0.00001));
  t('Obliczenia', 'dawka: brak objętości → brak wyniku', S => eq(S.dawka({ mlh: 5, mg: 1, ml: null, masa: 60 }), null));
  t('Przeliczniki', 'kreatynina 88,4 µmol/l → 1,0 mg/dl', S => blisko(S.przelicz('kreatynina_umol_na_mgdl', 88.4), 1.0, 1e-9));
  t('Przeliczniki', 'bilirubina 17,1 µmol/l → 1,0 mg/dl', S => blisko(S.przelicz('bilirubina_umol_na_mgdl', 17.1), 1.0, 1e-9));
  t('Przeliczniki', 'glukoza 5,5 mmol/l → 99 mg/dl', S => blisko(S.przelicz('glukoza_mmol_na_mgdl', 5.5), 99, 1e-9));
  t('Przeliczniki', 'mocznik 60 mg/dl → 10 mmol/l', S => blisko(S.przelicz('mocznik_mgdl_na_mmol', 60), 10, 1e-9));
  t('Przeliczniki', 'BUN z mocznika 60 mg/dl → 28,02 mg/dl', S => blisko(S.przelicz('bun_z_mocznik_mgdl', 60), 28.02, 1e-9));
  t('Przeliczniki', 'BUN z mocznika 10 mmol/l → 28 mg/dl', S => blisko(S.przelicz('bun_z_mocznik_mmol', 10), 28, 1e-9));

  // ---------- 4AT, kwasica ketonowa ----------
  t('4AT', '0 pkt → majaczenie mało prawdopodobne', S => { const r = S.at4({ przytomnosc: 0, amt4: 0, uwaga: 0, zmiana: 0 }); eq(r.suma, 0); eq(r.interpretacja.startsWith('Majaczenie'), true); });
  t('4AT', '1 pkt → możliwe zaburzenia poznawcze', S => eq(S.at4({ przytomnosc: 0, amt4: 1, uwaga: 0, zmiana: 0 }).interpretacja, 'Możliwe zaburzenia poznawcze'));
  t('4AT', '3 pkt → możliwe zaburzenia poznawcze', S => eq(S.at4({ przytomnosc: 0, amt4: 2, uwaga: 1, zmiana: 0 }).interpretacja, 'Możliwe zaburzenia poznawcze'));
  t('4AT', '4 pkt (dwa razy „niemożliwe do oceny”) → możliwe majaczenie', S => eq(S.at4({ przytomnosc: 0, amt4: 2, uwaga: 2, zmiana: 0 }).suma, 4));
  t('4AT', 'brak pozycji → brak wyniku', S => eq(S.at4({ przytomnosc: 0 }).suma, null));
  t('Kwasica ketonowa', 'glukoza 250, ketony 3,5, pH 7,25 → spełnia, nie ciężka', S => { const r = S.kwasicaKetonowa({ glukoza: 250, ketony: 3.5, ph: 7.25, hco3: 16 }); eq(r.spelnia, true); eq(r.ciezka, false); });
  t('Kwasica ketonowa', 'pH 6,95 → postać ciężka', S => eq(S.kwasicaKetonowa({ glukoza: 400, ketony: 5, ph: 6.95 }).ciezka, true));
  t('Kwasica ketonowa', 'flozyna, glukoza 150, ketony 4, pH 7,2 → podpowiedź postaci euglikemicznej', S => eq(S.kwasicaKetonowa({ glukoza: 150, ketony: 4, ph: 7.2, flozyna: true }).euglikemiczna, true));
  t('Kwasica ketonowa', 'ketony 2,9 → nie spełnia', S => eq(S.kwasicaKetonowa({ glukoza: 300, ketony: 2.9, ph: 7.1 }).spelnia, false));

  // ---------- SAPS II (zał. C) ----------
  seria('SAPS II', 'saps2.wiek', [ [39, 0], [40, 7], [59, 7], [60, 12], [69, 12], [70, 15], [74, 15], [75, 16], [79, 16], [80, 18] ]);
  seria('SAPS II', 'saps2.hr', [ [39, 11], [40, 2], [69, 2], [70, 0], [119, 0], [120, 4], [159, 4], [160, 7] ]);
  seria('SAPS II', 'saps2.sbp', [ [69, 13], [70, 5], [99, 5], [100, 0], [199, 0], [200, 2] ]);
  seria('SAPS II', 'saps2.temp', [ [38.9, 0], [39, 3] ]);
  seria('SAPS II', 'saps2.gcs', [ [15, 0], [14, 0], [13, 5], [11, 5], [10, 7], [9, 7], [8, 13], [6, 13], [5, 26], [3, 26] ]);
  seria('SAPS II', 'saps2.pf', [ [99, 11], [100, 9], [199, 9], [200, 6] ]);
  seria('SAPS II', 'saps2.mocznik', [ [9.9, 0], [10, 6], [29.9, 6], [30, 10] ]);
  seria('SAPS II', 'saps2.diureza', [ [0.49, 11], [0.5, 4], [0.999, 4], [1.0, 0] ]);
  seria('SAPS II', 'saps2.sod', [ [124, 5], [125, 0], [144, 0], [145, 1] ]);
  seria('SAPS II', 'saps2.potas', [ [2.9, 3], [3.0, 0], [4.9, 0], [5.0, 3] ]);
  seria('SAPS II', 'saps2.hco3', [ [14, 6], [15, 3], [19, 3], [20, 0] ]);
  seria('SAPS II', 'saps2.bilirubina', [ [68.3, 0], [68.4, 4], [102.5, 4], [102.6, 9] ]);
  seria('SAPS II', 'saps2.wbc', [ [0.9, 12], [1.0, 0], [19.9, 0], [20, 3] ]);
  seria('Reguła R1 (luki)', 'saps2.sod', [ [144.5, 0] ]);
  seria('Reguła R1 (luki)', 'saps2.potas', [ [4.95, 0] ]);
  seria('Reguła R1 (luki)', 'saps2.hco3', [ [19.5, 3] ]);
  const sapsPrzyp = { wiek: 71, hr: 124, sbp: 88, temp: 38.6, gcs: 13, wsparcie: 'maska', mocznikMmol: 15, diurezaMl: 600, diurezaH: 24, sod: 138, k: 5.2, hco3: 15.2, bilirubinaUmol: 23.94, wbc: 18.2, chorobySaps: 'brak', przyjecieSaps: 'nieplanowe' };
  t('SAPS II', 'pełny przypadek: suma 53 pkt', S => eq(S.saps2(sapsPrzyp).suma, 53));
  t('SAPS II', 'przewidywana śmiertelność przy 53 pkt = 53,0%', S => blisko(S.saps2(sapsPrzyp).ryzyko, 0.530068, 0.00001));
  t('SAPS II', 'bez wentylacji/CPAP PaO2/FiO2 = 0 pkt', S => eq(S.saps2(sapsPrzyp).uklady.pf.pkt, 0));
  t('SAPS II', 'wentylacja inwazyjna, PaO2/FiO2 150 → 9 pkt', S => eq(S.saps2(Object.assign({}, sapsPrzyp, { wsparcie: 'inwazyjna', probka: 'tetnicza', pao2: 75, fio2: 0.5 })).uklady.pf.pkt, 9));
  t('SAPS II', 'zbiórka 12 h → diureza dobowa nieoceniona, bez ryzyka', S => { const r = S.saps2(Object.assign({}, sapsPrzyp, { diurezaH: 12 })); eq(r.uklady.diureza.pkt, null); eq(r.ryzyko, undefined); });
  t('SAPS II', 'AIDS = 17 pkt, przyjęcie planowe chirurgiczne = 0', S => { const r = S.saps2(Object.assign({}, sapsPrzyp, { chorobySaps: 'aids', przyjecieSaps: 'planowe' })); eq(r.uklady.choroby.pkt, 17); eq(r.uklady.przyjecie.pkt, 0); });

  // ---------- APACHE II (zał. H) ----------
  seria('APACHE II', 'apache2.temp', [ [41, 4], [40.9, 3], [39, 3], [38.9, 1], [38.5, 1], [38.4, 0], [36, 0], [35.9, 1], [34, 1], [33.9, 2], [32, 2], [31.9, 3], [30, 3], [29.9, 4] ]);
  seria('APACHE II', 'apache2.map', [ [160, 4], [159, 3], [130, 3], [129, 2], [110, 2], [109, 0], [70, 0], [69, 2], [50, 2], [49, 4] ]);
  seria('APACHE II', 'apache2.hr', [ [180, 4], [179, 3], [140, 3], [139, 2], [110, 2], [109, 0], [70, 0], [69, 2], [55, 2], [54, 3], [40, 3], [39, 4] ]);
  seria('APACHE II', 'apache2.rr', [ [50, 4], [49, 3], [35, 3], [34, 1], [25, 1], [24, 0], [12, 0], [11, 1], [10, 1], [9, 2], [6, 2], [5, 4] ]);
  seria('APACHE II', 'apache2.aado2', [ [500, 4], [499, 3], [350, 3], [349, 2], [200, 2], [199, 0] ]);
  seria('APACHE II', 'apache2.pao2', [ [71, 0], [70, 1], [61, 1], [60, 3], [55, 3], [54, 4] ]);
  seria('APACHE II', 'apache2.ph', [ [7.70, 4], [7.69, 3], [7.60, 3], [7.59, 1], [7.50, 1], [7.49, 0], [7.33, 0], [7.32, 2], [7.25, 2], [7.24, 3], [7.15, 3], [7.14, 4] ]);
  seria('APACHE II', 'apache2.sod', [ [180, 4], [179, 3], [160, 3], [159, 2], [155, 2], [154, 1], [150, 1], [149, 0], [130, 0], [129, 2], [120, 2], [119, 3], [111, 3], [110, 4] ]);
  seria('APACHE II', 'apache2.potas', [ [7.0, 4], [6.9, 3], [6.0, 3], [5.9, 1], [5.5, 1], [5.4, 0], [3.5, 0], [3.4, 1], [3.0, 1], [2.9, 2], [2.5, 2], [2.4, 4] ]);
  seria('APACHE II', 'apache2.kreatynina', [ [3.5, 4], [3.4, 3], [2.0, 3], [1.9, 2], [1.5, 2], [1.4, 0], [0.6, 0], [0.5, 2] ]);
  seria('APACHE II', 'apache2.ht', [ [60, 4], [59.9, 2], [50, 2], [49.9, 1], [46, 1], [45.9, 0], [30, 0], [29.9, 2], [20, 2], [19.9, 4] ]);
  seria('APACHE II', 'apache2.wbc', [ [40, 4], [39.9, 2], [20, 2], [19.9, 1], [15, 1], [14.9, 0], [3, 0], [2.9, 2], [1, 2], [0.9, 4] ]);
  seria('APACHE II', 'apache2.wiek', [ [44, 0], [45, 2], [54, 2], [55, 3], [64, 3], [65, 5], [74, 5], [75, 6] ]);
  seria('Reguła R1 (luki)', 'apache2.temp', [ [38.95, 1], [38.45, 0], [35.95, 1], [33.95, 2], [31.95, 3], [29.95, 4], [40.95, 3] ]);
  seria('Reguła R1 (luki)', 'apache2.map', [ [69.5, 2], [49.5, 4], [109.5, 0], [129.5, 2], [159.5, 3] ]);
  seria('Reguła R1 (luki)', 'apache2.ph', [ [7.325, 2], [7.245, 3], [7.495, 0] ]);
  seria('Reguła R1 (luki)', 'apache2.pao2', [ [60.5, 3] ]);
  seria('Reguła R1 (luki)', 'apache2.potas', [ [2.95, 2], [5.45, 0] ]);
  const apPrzyp = { temp: 38.6, map: 62, hr: 124, rr: 26, probka: 'tetnicza', fio2: 0.4, pao2: 68, paco2: 31, ph: 7.29, sod: 138, k: 5.2, kreatynina: 2.1, arf: true, ht: 33, wbc: 18.2, gcs: 13, wiek: 71, przewlekla: 'nie' };
  t('APACHE II', 'pełny przypadek (FiO2 0,4, ostra niewydolność nerek): suma 23 pkt', S => eq(S.apache2(apPrzyp).suma, 23));
  t('APACHE II', 'kreatynina 2,1 bez ostrej niewydolności nerek → 3 pkt', S => eq(S.apache2(Object.assign({}, apPrzyp, { arf: false })).uklady.kreatynina.pkt, 3));
  t('APACHE II', 'GCS 13 → 15 − 13 = 2 pkt', S => eq(S.apache2(apPrzyp).uklady.gcs.pkt, 2));
  t('APACHE II', 'choroba przewlekła, operacja planowa → 2 pkt; bez operacji → 5', S => { eq(S.apache2(Object.assign({}, apPrzyp, { przewlekla: 'tak', typApache: 'planowa' })).uklady.przewlekle.pkt, 2); eq(S.apache2(Object.assign({}, apPrzyp, { przewlekla: 'tak', typApache: 'nieoperowany' })).uklady.przewlekle.pkt, 5); });
  t('APACHE II', 'gradient A–a: FiO2 0,6, PaCO2 31, PaO2 68 → 0,6 × 713 − 31/0,8 − 68 = 321,05 mmHg', S => blisko(S.gradientAa(0.6, 31, 68).wartosc, 321.05, 1e-9));
  t('APACHE II', 'FiO2 ≥ 0,5: oksygenacja z gradientu A–a 321 → 2 pkt', S => { const o = S.apache2(Object.assign({}, apPrzyp, { fio2: 0.6 })).uklady.oksygenacja; eq(o.rodzaj, 'A–aDO2'); eq(o.pkt, 2); });
  t('APACHE II', 'FiO2 ≥ 0,5 bez PaCO2 → brak danych', S => eq(S.apache2(Object.assign({}, apPrzyp, { fio2: 0.6, paco2: null })).uklady.oksygenacja.pkt, null));
  t('APACHE II – śmiertelność', '19 pkt, bez operacji, niewydolność oddechowa z zakażenia (waga 0) → 32,2% (przykład ClinCalc)', S => blisko(S.apache2Ryzyko(19, 'nieoperowany', 'n_zakazenie'), 0.3224, 0.0005));
  t('APACHE II – śmiertelność', '25 pkt, bez operacji, nowotwór (0,891) → 73,6% (przykład ClinCalc)', S => blisko(S.apache2Ryzyko(25, 'nieoperowany', 'n_nowotworOdd'), 0.736, 0.0005));
  t('APACHE II – śmiertelność', '20 pkt, operacja w trybie nagłym (+0,603), perforacja (0,060) → logit 0,066', S => blisko(S.apache2Ryzyko(20, 'nagla', 'o_perforacja'), Math.exp(0.066) / (1 + Math.exp(0.066)), 1e-9));
  t('APACHE II – śmiertelność', 'po operacji planowej z powodu sepsy → waga nieoperowanych 0,113', S => blisko(S.apache2Ryzyko(20, 'planowa', 'n_sepsa'), Math.exp(-3.517 + 2.92 + 0.113) / (1 + Math.exp(-3.517 + 2.92 + 0.113)), 1e-9));
  t('APACHE II – śmiertelność', 'kategoria spoza listy dla danego typu → brak wyniku', S => eq(S.apache2Ryzyko(20, 'nieoperowany', 'o_perforacja'), null));
  t('APACHE II – śmiertelność', 'bez kategorii diagnostycznej → brak wyniku', S => eq(S.apache2Ryzyko(20, 'nieoperowany', null), null));
  t('SOFA – śmiertelność', 'Ferreira 2001: 0 → 0%, 3 → 6,4%, 9 → 33,3%, 11 → 50%, 12 → 95,2%, 24 → 95,2%', S => {
    eq(S.sofaSmiertelnosc(0).procent, 0); eq(S.sofaSmiertelnosc(3).procent, 6.4); eq(S.sofaSmiertelnosc(9).procent, 33.3); eq(S.sofaSmiertelnosc(11).procent, 50); eq(S.sofaSmiertelnosc(12).procent, 95.2); eq(S.sofaSmiertelnosc(24).procent, 95.2); });
  t('APACHE II', 'pH z krwi żylnej → brak danych', S => eq(S.apache2(Object.assign({}, apPrzyp, { probka: 'zylna' })).uklady.ph.pkt, null));

  // ---------- Kod kreskowy ----------
  const KOD = {"123456": "2112321122321311233311211321312331112", "ABC-12": "2112141113231311231313211221321232212232112311132331112", "J.K.": "2112141121331222311123311222312311312331112", "00": "2112322122222222212331112", "KonsultOIT": "2112141123311341112411121142121242112211141241121331212313112133112122222331112"};
  Object.entries(KOD).forEach(([s, w]) => t('Kod kreskowy', 'Code 128 „' + s + '” zgodny z biblioteką wzorcową', S => eq(S.code128(s).szerokosci, w)));
  // Odczyt (skaner): kody z biblioteki wzorcowej (reportlab), także ze zmianą zestawu znaków w środku kodu.
  const KODDEK = {"HC/2026": "2112142311131313211132221131412212313212214211122331112", "2026/000123": "2112322212313212211141311132221131412122222221223121312141212331112", "900000123": "2112322141212122222122221122321141312211321113232331112", "ID-00042": "2112142313111123131221321231221131412122221121331341112331112", "Ab1234567890xY": "2112141113231214211131411122321311233311212411122141211141314212113121133113212331112", "A": "2112141113231311232331112", "12345678901": "2112321122321311233311212411122141211141311232211142122331112"};
  Object.entries(KODDEK).forEach(([s, w]) => t('Skaner kodu', 'odczyt kodu wzorcowego „' + s + '”', S => eq(S.dekodujSzerokosci(w), s)));
  [ 'J.K.', '2026/000123', '900000123', 'HC-77/b', '00' ].forEach(s => t('Skaner kodu', 'zakoduj i odczytaj „' + s + '”', S => eq(S.dekodujSzerokosci(S.code128(s).szerokosci), s)));
  t('Skaner kodu', 'błędna cyfra kontrolna → brak odczytu', S => { const w = S.code128('123456').szerokosci; const zly = w.slice(0, 11) + w.slice(17, 23) + w.slice(11, 17) + w.slice(23); eq(S.dekodujSzerokosci(zly), null); });
  const liniaObrazu = (szer, modul, odwr, ziarno) => { // symulacja linii z aparatu: rozmycie, szum, nierówne oświetlenie
    let x = ziarno; const los = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    const el = []; let pos = 14 * modul; String(szer).split('').forEach((c, i) => { el.push([ pos, pos + Number(c) * modul, i % 2 === 0 ]); pos += Number(c) * modul; });
    const n = Math.ceil(pos + 14 * modul); const surowe = [];
    for (let i = 0; i < n; i++) { let ciem = 0; el.forEach(([a, b, bar]) => { if (bar) ciem += Math.max(0, Math.min(i + 1, b) - Math.max(i, a)); }); surowe.push(225 - 190 * ciem); }
    const lum = surowe.map((v, i) => { const s = (surowe[i - 1] ?? v) + 2 * v + (surowe[i + 1] ?? v); return s / 4 * (0.75 + 0.35 * i / n) + (los() - 0.5) * 30; });
    return odwr ? lum.reverse() : lum;
  };
  t('Skaner kodu', 'linia z aparatu: moduł 2,7 px, rozmycie, szum, nierówne światło → „2026/000123”', S => eq(S.czytajLinie(liniaObrazu(S.code128('2026/000123').szerokosci, 2.7, false, 7)), '2026/000123'));
  t('Skaner kodu', 'kod do góry nogami (odwrócona linia) → „X.Y.”', S => eq(S.czytajLinie(liniaObrazu(S.code128('X.Y.').szerokosci, 3.4, true, 11)), 'X.Y.'));
  t('Skaner kodu', 'linia bez kodu → brak odczytu', S => eq(S.czytajLinie(Array.from({ length: 400 }, (_, i) => 128 + 60 * Math.sin(i / 7))), null));
  t('Skaner kodu', 'PESEL rozpoznany (11 cyfr z poprawną cyfrą kontrolną) – nie jest wpisywany', S => { eq(S.wygladaNaPesel('44051401359'), true); eq(S.wygladaNaPesel('44051401358'), false); eq(S.wygladaNaPesel('900000123'), false); });
  t('Kod kreskowy', 'znak spoza ASCII (ą) → brak kodu, bez błędu', S => eq(S.code128('Ząb'), null));

  // ---------- Integralność ----------
  t('Integralność merytoryki', 'każda tabela, reguła i karta ma region, źródło i status', S => eq(S.sprawdzStruktura().join(', '), ''));
  t('Integralność merytoryki', 'wpisy „do weryfikacji” nie liczą się (SOFA 1996, HFNO)', S => eq(S.sofa1996oddech({ probka: 'tetnicza', pao2: 60, fio2: 0.5, wsparcie: 'CPAP' }).weryfikacja != null, true));

  root.TestyKonsultOIT = T;
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof globalThis !== 'undefined' ? globalThis : this);
