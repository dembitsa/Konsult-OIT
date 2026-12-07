/* KonsultOIT – silnik obliczeń. Nie zawiera żadnych liczb klinicznych:
   wszystkie progi czyta z merytoryka.json (sekcja „tresc”). */
(function (root) {
  'use strict';
  let M = null;
  const S = {};
  const H = 3600e3;

  S.init = function (tresc) { M = tresc; };
  S.M = function () { return M; };

  // Usuwa szum zmiennoprzecinkowy z wartości wyliczanych (np. 3,6/1,2 = 2,9999999999999996).
  const czysc = S.czysc = function (x) { return x == null || !isFinite(x) ? x : Number(Number(x).toPrecision(12)); };
  const jest = v => v !== null && v !== undefined && v !== '' && !(typeof v === 'number' && isNaN(v));

  function pasuje(p, v) {
    if (p.od != null && (p.odOstr ? !(v > p.od) : !(v >= p.od))) return false;
    if (p.do != null && (p.doOstr ? !(v < p.do) : !(v <= p.do))) return false;
    return true;
  }

  // Ocena wartości w tabeli z merytoryki; luka między przedziałami rozstrzygana regułą R1.
  S.przedzial = function (id, v) {
    const t = M.tabele[id];
    if (!t) throw new Error('Brak tabeli ' + id);
    if (!jest(v)) return null;
    if (t.status !== 'zatwierdzone') return { weryfikacja: true };
    let p = t.przedzialy.find(q => pasuje(q, v));
    let luka = false;
    if (!p) {
      luka = true; // R1: przedział z największą dolną granicą ≤ v
      p = t.przedzialy.filter(q => q.od != null && q.od <= v).sort((a, b) => b.od - a.od)[0]
        || t.przedzialy.find(q => q.od == null);
    }
    return p ? { pkt: p.pkt, opis: p.opis, wsparcie: !!p.wsparcie, luka } : null;
  };

  // ---------- Masa należna, przeliczniki, dawki ----------
  S.masaNalezna = function (wzrost, plec) {
    const R = M.reguly.masaNalezna;
    if (!jest(wzrost) || !plec || R.status !== 'zatwierdzone') return null;
    const baza = plec === 'M' ? R.M : R.K;
    let m = baza + R.wspolczynnik * (wzrost - R.wzrostBazowy);
    if (R.minimumStala && m < baza) m = baza;
    return czysc(m);
  };

  S.bmi = function (masa, wzrost) { return jest(masa) && jest(wzrost) ? czysc(masa / Math.pow(wzrost / 100, 2)) : null; };

  S.egfr = function (kr, wiek, plec) {
    const R = M.reguly.egfr;
    if (!jest(kr) || !jest(wiek) || !plec || R.status !== 'zatwierdzone' || kr <= 0) return null;
    const k = R.kappa[plec], a = R.alfa[plec];
    let v = R.stala * Math.pow(Math.min(kr / k, 1), a) * Math.pow(Math.max(kr / k, 1), R.wykladnikPowyzej) * Math.pow(R.wiekPodstawa, wiek);
    if (plec === 'K') v *= R.kobietyMnoznik;
    return czysc(v);
  };

  S.przelicz = function (rodzaj, v) {
    const P = M.reguly.przeliczniki;
    if (!jest(v) || P.status !== 'zatwierdzone') return null;
    switch (rodzaj) {
      case 'kreatynina_umol_na_mgdl': return czysc(v / P.kreatyninaUmolNaMgdl);
      case 'kreatynina_mgdl_na_umol': return czysc(v * P.kreatyninaUmolNaMgdl);
      case 'bilirubina_umol_na_mgdl': return czysc(v / P.bilirubinaUmolNaMgdl);
      case 'bilirubina_mgdl_na_umol': return czysc(v * P.bilirubinaUmolNaMgdl);
      case 'glukoza_mmol_na_mgdl': return czysc(v * P.glukozaMgdlNaMmol);
      case 'glukoza_mgdl_na_mmol': return czysc(v / P.glukozaMgdlNaMmol);
      case 'mocznik_mgdl_na_mmol': return czysc(v / P.mocznikMgdlNaMmol);
      case 'mocznik_mmol_na_mgdl': return czysc(v * P.mocznikMgdlNaMmol);
      case 'bun_z_mocznik_mgdl': return czysc(v * P.bunZMocznikMgdl);
      case 'bun_z_mocznik_mmol': return czysc(v * P.bunZMocznikMmol);
    }
    throw new Error('Nieznany przelicznik ' + rodzaj);
  };

  // Dawka w mcg/kg/min z ml/h, ilości leku w strzykawce i objętości; noradrenalina przeliczana na zasadę.
  S.dawka = function (o) {
    if (![o.mlh, o.mg, o.ml, o.masa].every(jest) || o.ml <= 0 || o.masa <= 0 || o.mg < 0 || o.mlh < 0) return null;
    let mgZasady = o.mg;
    if (o.sol) {
      const f = M.reguly['noradrenalina.sole'].mgSoliNaMgZasady[o.sol];
      if (!f) return null;
      mgZasady = o.mg / f;
    }
    return czysc(o.mlh * (mgZasady / o.ml) * 1000 / 60 / o.masa);
  };

  // ---------- NEWS2 ----------
  S.news2 = function (d) {
    const sk = {}, brak = [];
    const add = (k, nazwa, w, wart) => {
      if (!w || w.weryfikacja) { sk[k] = null; brak.push(nazwa); }
      else sk[k] = { pkt: w.pkt, opis: w.opis, wartosc: wart, luka: !!w.luka };
    };
    add('oddechy', 'częstość oddechów', S.przedzial('news2.oddechy', d.rr), d.rr);
    let s = null;
    if (jest(d.spo2)) {
      if (d.skalaSpO2 === 2) s = d.tlen == null ? null : S.przedzial(d.tlen ? 'news2.spo2_skala2_tlen' : 'news2.spo2_skala2_powietrze', d.spo2);
      else s = S.przedzial('news2.spo2_skala1', d.spo2);
    }
    add('spo2', 'SpO2', s, d.spo2);
    const rT = M.reguly['news2.tlen'];
    add('tlen', 'tlen tak/nie', d.tlen == null ? null : { pkt: d.tlen ? rT.tlenoterapia : rT.bezTlenu, opis: d.tlen ? 'tlenoterapia' : 'bez tlenu' }, d.tlen);
    add('sbp', 'ciśnienie skurczowe', S.przedzial('news2.sbp', d.sbp), d.sbp);
    add('hr', 'tętno', S.przedzial('news2.hr', d.hr), d.hr);
    const rS = M.reguly['news2.swiadomosc'];
    add('swiadomosc', 'świadomość (ACVPU)', d.acvpu ? { pkt: rS.punkty[d.acvpu], opis: rS.opisy[d.acvpu] } : null, d.acvpu);
    add('temp', 'temperatura', S.przedzial('news2.temp', d.temp), d.temp);
    const w = Object.values(sk).filter(Boolean);
    const suma = w.reduce((a, b) => a + b.pkt, 0);
    const pojedynczy3 = w.some(x => x.pkt === 3);
    const kompletny = brak.length === 0;
    const R = M.reguly['news2.reakcja'];
    let poziom = null;
    if (kompletny) poziom = suma >= R.naglaOd ? 'nagla' : (suma >= R.pilnaOd || pojedynczy3) ? 'pilna' : suma >= 1 ? 'niska' : 'zero';
    return { suma, skladowe: sk, brak, kompletny, kompletnosc: (7 - brak.length) + '/7', pojedynczy3, poziom, reakcja: poziom ? R.teksty[poziom] : null };
  };

  // Pojedyncze wartości dające 3 pkt w NEWS2 – podpowiedź do kryteriów ponownego wezwania.
  S.news2TrzyPunkty = function (skalaSpO2) {
    const z = id => M.tabele[id].przedzialy.filter(p => p.pkt === 3).map(p => p.opis).join(' lub ');
    return [
      'częstość oddechów ' + z('news2.oddechy') + '/min',
      'SpO2 ' + z(skalaSpO2 === 2 ? 'news2.spo2_skala2_tlen' : 'news2.spo2_skala1') + '%',
      'SBP ' + z('news2.sbp') + ' mmHg',
      'tętno ' + z('news2.hr') + '/min',
      'nowe splątanie lub gorsza reakcja (ACVPU ≠ A)',
      'temperatura ' + z('news2.temp') + ' °C'
    ];
  };

  // ---------- Wspólne dla SOFA ----------
  const WSPARCIE_ZAAWANSOWANE = () => M.reguly['sofa2.wsparcie'].tryby;
  const BEZ_WSPARCIA = [ 'brak', 'wasy', 'maska', 'rezerwuar', 'venturi' ];

  function wlewy(d, minH) {
    const lic = [], niepewne = [];
    (d.wlewy || []).forEach(w => {
      if (!w || !w.lek) return;
      if (!jest(w.startTs)) niepewne.push(w);
      else if (d.teraz - w.startTs >= minH * H) lic.push(w);
    });
    return { lic, niepewne };
  }
  const brakDawki = l => l.some(w => [ 'noradrenalina', 'adrenalina', 'dopamina' ].includes(w.lek) && !jest(w.dawka));
  const suma = (l, leki) => czysc(l.filter(w => leki.includes(w.lek)).reduce((a, w) => a + (w.dawka || 0), 0));

  function tab(id, v, nazwa) {
    if (!jest(v)) return { pkt: null, brak: nazwa };
    const r = S.przedzial(id, v);
    if (r.weryfikacja) return { pkt: null, weryfikacja: nazwa };
    return { pkt: r.pkt, wartosc: v, luka: r.luka };
  }

  function stosunek(d, nazwa) {
    if (d.probka === 'tetnicza' && jest(d.pao2) && jest(d.fio2)) return { wsk: czysc(d.pao2 / d.fio2), rodzaj: 'PaO2/FiO2' };
    return null;
  }

  // ---------- SOFA (1996) ----------
  S.sofa1996oddech = function (d) {
    const r0 = stosunek(d);
    if (!r0) return { pkt: null, brak: 'PaO2 z krwi tętniczej i FiO2' };
    const r = S.przedzial('sofa1996.oddechowy', r0.wsk);
    if (r.wsparcie) {
      if (d.wsparcie === 'inwazyjna') return { pkt: r.pkt, wsk: r0.wsk, rodzaj: r0.rodzaj, luka: r.luka, szacunek: !!d.fio2Szacowane };
      if (!d.wsparcie || BEZ_WSPARCIA.includes(d.wsparcie)) return { pkt: M.tabele['sofa1996.oddechowy'].bezWsparciaMaks, wsk: r0.wsk, rodzaj: r0.rodzaj, info: 'bez wsparcia oddechowego – maksimum 2 pkt', szacunek: !!d.fio2Szacowane };
      if (M.reguly['sofa1996.wsparcie'].status !== 'zatwierdzone') return { pkt: null, weryfikacja: 'co liczyć jako wsparcie oddechowe (HFNO/CPAP/NIV)', wsk: r0.wsk };
      return { pkt: r.pkt, wsk: r0.wsk, rodzaj: r0.rodzaj };
    }
    return { pkt: r.pkt, wsk: r0.wsk, rodzaj: r0.rodzaj, luka: r.luka, szacunek: !!d.fio2Szacowane };
  };

  S.sofa1996krazenie = function (d) {
    const R = M.reguly['sofa1996.krazenie'];
    const { lic, niepewne } = wlewy(d, R.minCzasWlewuH);
    if (niepewne.length) return { pkt: null, brak: 'godzina rozpoczęcia wlewu' };
    if (brakDawki(lic)) return { pkt: null, brak: 'dawka wlewu' };
    const ma = l => lic.some(w => w.lek === l);
    const dop = suma(lic, [ 'dopamina' ]), adr = suma(lic, [ 'adrenalina' ]), na = suma(lic, [ 'noradrenalina' ]);
    if ((ma('dopamina') && dop > R.dopamina4Powyzej) || (ma('adrenalina') && adr > R.adrenalinaProg) || (ma('noradrenalina') && na > R.noradrenalinaProg)) return { pkt: 4 };
    if ((ma('dopamina') && dop > R.dopamina3Powyzej) || ma('adrenalina') || ma('noradrenalina')) return { pkt: 3 };
    if (ma('dopamina') || ma('dobutamina')) return { pkt: 2 };
    if (!jest(d.map)) return { pkt: null, brak: 'MAP' };
    return { pkt: d.map < R.mapPonizej ? 1 : 0, info: ma('inny') ? 'inny lek wazoaktywny nie jest opisany w SOFA (1996) – punktacja wg MAP' : null };
  };

  S.sofa1996nerki = function (d) {
    const k = jest(d.kreatynina) ? S.przedzial('sofa1996.kreatynina', d.kreatynina) : null;
    let dob = null;
    if (jest(d.diurezaMl) && jest(d.diurezaH) && d.diurezaH >= 24) dob = S.przedzial('sofa1996.diureza_dobowa', czysc(d.diurezaMl * 24 / d.diurezaH));
    if (!k && !dob) return { pkt: null, brak: 'kreatynina lub diureza dobowa' };
    return { pkt: Math.max(k ? k.pkt : 0, dob ? dob.pkt : 0), luka: !!(k && k.luka) };
  };

  S.sofa1996 = function (d) {
    const u = {
      oddechowy: S.sofa1996oddech(d),
      krzepniecie: tab('sofa1996.plytki', d.plytki, 'płytki'),
      watroba: tab('sofa1996.bilirubina', d.bilirubina, 'bilirubina'),
      krazenie: S.sofa1996krazenie(d),
      oun: tab('sofa1996.gcs', d.gcs, 'GCS'),
      nerki: S.sofa1996nerki(d)
    };
    return podsumuj(u, false);
  };

  // ---------- SOFA-2 ----------
  S.sofa2mozg = function (d) {
    let g = d.gcs, info = null;
    if (d.sedacja) {
      if (jest(d.gcsPrzedSedacja)) { g = d.gcsPrzedSedacja; info = 'GCS sprzed sedacji'; }
      else return { pkt: 0, info: 'sedacja, GCS sprzed sedacji nieznany → 0 pkt' };
    }
    if (!jest(g)) return d.gcsNieocenialny ? { pkt: null, weryfikacja: 'punktacja wg odpowiedzi ruchowej' } : { pkt: null, brak: 'GCS' };
    let p = S.przedzial('sofa2.mozg', g).pkt;
    if (d.lekiMajaczenia && p < 1) { p = 1; info = 'leczenie farmakologiczne majaczenia'; }
    return { pkt: p, info, wartosc: g };
  };

  S.sofa2oddech = function (d) {
    if (d.ecmo) return { pkt: 4, info: 'ECMO' };
    let r0 = stosunek(d), id = 'sofa2.pf';
    if (!r0 && jest(d.spo2) && jest(d.fio2) && d.spo2 < M.tabele['sofa2.sf'].spo2Ponizej) { r0 = { wsk: czysc(d.spo2 / d.fio2), rodzaj: 'SpO2/FiO2' }; id = 'sofa2.sf'; }
    if (!r0) return { pkt: null, brak: 'PaO2 (krew tętnicza) lub SpO2 < 98%, oraz FiO2' };
    const r = S.przedzial(id, r0.wsk);
    let pkt = r.pkt, info = null;
    const wsp = WSPARCIE_ZAAWANSOWANE().includes(d.wsparcie);
    if (r.wsparcie && !wsp && !d.wsparcieWykluczone) { pkt = M.tabele[id].bezWsparciaMaks; info = 'bez zaawansowanego wsparcia – maksimum 2 pkt'; }
    return { pkt, wsk: r0.wsk, rodzaj: r0.rodzaj, info, szacunek: !!d.fio2Szacowane };
  };

  S.sofa2krazenie = function (d) {
    const R = M.reguly['sofa2.krazenie'];
    if (d.mechWspomaganie) return { pkt: 4, info: 'mechaniczne wspomaganie krążenia' };
    if (d.lekiWykluczone) {
      if (!jest(d.map)) return { pkt: null, brak: 'MAP' };
      const r = S.przedzial('sofa2.krazenie_map', d.map);
      return { pkt: r.pkt, luka: r.luka, info: 'leki wazoaktywne niedostępne lub wykluczone – punktacja wg MAP' };
    }
    const { lic, niepewne } = wlewy(d, R.minCzasWlewuH);
    if (niepewne.length) return { pkt: null, brak: 'godzina rozpoczęcia wlewu' };
    if (brakDawki(lic)) return { pkt: null, brak: 'dawka wlewu' };
    const naA = suma(lic, [ 'noradrenalina', 'adrenalina' ]);
    const maNaA = lic.some(w => w.lek === 'noradrenalina' || w.lek === 'adrenalina');
    const inne = lic.filter(w => w.lek !== 'noradrenalina' && w.lek !== 'adrenalina');
    if (!maNaA && inne.length && inne.every(w => w.lek === 'dopamina')) {
      const dop = suma(inne, [ 'dopamina' ]);
      return { pkt: dop <= R.dopamina[0] ? 2 : dop <= R.dopamina[1] ? 3 : 4, info: 'sama dopamina' };
    }
    if (maNaA) {
      if (naA > R.prog2) return { pkt: 4 };
      if (naA > R.prog1) return { pkt: inne.length ? 4 : 3 };
      return { pkt: inne.length ? 3 : 2 };
    }
    if (inne.length) return { pkt: 2 };
    if (!jest(d.map)) return { pkt: null, brak: 'MAP' };
    return { pkt: d.map < R.mapBezLekow ? 1 : 0 };
  };

  S.sofa2nerki = function (d) {
    const RR = M.reguly['sofa2.nerki_rrt'], RD = M.reguly['sofa2.nerki_diureza'];
    if (d.rrt === 'tak') return { pkt: 4, info: 'leczenie nerkozastępcze' };
    if (d.rrt === 'przewlekla') return { pkt: 4, info: 'przewlekła dializoterapia' };
    const u = d.diurezaMlKgH, h = d.diurezaH, maDiu = jest(u) && jest(h);
    const kreatOk = jest(d.kreatynina) && d.kreatynina > RR.kreatyninaPowyzej;
    const diuOk = maDiu && u < RR.diurezaPonizej && h > RR.diurezaPowyzejH;
    const metab = (jest(d.k) && d.k >= RR.potasOd) || (jest(d.ph) && jest(d.hco3) && d.ph <= RR.phDo && d.hco3 <= RR.hco3Do);
    if ((kreatOk || diuOk) && metab) return { pkt: 4, info: 'spełnione kryteria rozpoczęcia leczenia nerkozastępczego' };
    const pk = jest(d.kreatynina) ? S.przedzial('sofa2.kreatynina', d.kreatynina).pkt : null;
    let pd = null;
    if (maDiu) {
      if ((d.diurezaMl === 0 && h >= RD.anuriaH) || (u < RD.pkt3.ponizej && h >= RD.pkt3.odH)) pd = 3;
      else if (u < RD.pkt2.ponizej && h >= RD.pkt2.odH) pd = 2;
      else if (u < RD.pkt1.ponizej && h >= RD.pkt1.odH) pd = 1;
      else pd = 0;
    }
    if (pk == null && pd == null) return { pkt: null, brak: 'kreatynina lub diureza' };
    return { pkt: Math.max(pk || 0, pd || 0), info: pd != null && pd >= (pk || 0) && pd > 0 ? 'wg diurezy (średnia z okresu zbiórki)' : null };
  };

  S.sofa2 = function (d) {
    const u = {
      mozg: S.sofa2mozg(d),
      oddechowy: S.sofa2oddech(d),
      krazenie: S.sofa2krazenie(d),
      watroba: tab('sofa2.watroba', d.bilirubina, 'bilirubina'),
      nerki: S.sofa2nerki(d),
      hemostaza: tab('sofa2.plytki', d.plytki, 'płytki')
    };
    return podsumuj(u, true);
  };

  function podsumuj(u, brakJakoZero) {
    let s = 0, n = 0;
    const brak = [], weryfikacja = [];
    Object.keys(u).forEach(k => {
      const v = u[k];
      if (v.pkt == null) { if (v.weryfikacja) weryfikacja.push(k + ': ' + v.weryfikacja); else brak.push(k + ': ' + v.brak); }
      else { s += v.pkt; n++; }
    });
    const all = Object.keys(u).length;
    return { suma: s, uklady: u, policzone: n, kompletnosc: n + '/' + all + ' układów', brak, weryfikacja,
      uwagaBraki: brakJakoZero && n < all ? 'Brakujące układy liczone jako 0 pkt (reguła pierwszej doby SOFA-2).' : null };
  }

  // ---------- KDIGO ----------
  S.kdigo = function (d) {
    const R = M.reguly['kdigo.inne'];
    if (d.rrt === 'tak') return { stopien: 3, podstawy: [ 'leczenie nerkozastępcze' ], kompletny: true };
    let st = 0, ocenione = false;
    const pod = [];
    const podnies = (s, t) => { if (s > st) st = s; if (s > 0) pod.push(t); };
    if (jest(d.kreatynina) && jest(d.kreatyninaWyj) && d.kreatyninaWyj > 0) {
      ocenione = true;
      const r = czysc(d.kreatynina / d.kreatyninaWyj);
      const p = S.przedzial('kdigo.stosunek', r);
      podnies(p.pkt, 'kreatynina ×' + String(Math.round(r * 100) / 100).replace('.', ','));
      if (jest(d.kreatyninaTs) && jest(d.kreatyninaWyjTs) && d.kreatyninaTs - d.kreatyninaWyjTs <= 48 * H && d.kreatyninaTs >= d.kreatyninaWyjTs
          && czysc(d.kreatynina - d.kreatyninaWyj) >= R.wzrost48h) podnies(1, 'wzrost kreatyniny ≥ 0,3 mg/dl w 48 h');
    }
    if (jest(d.kreatynina) && d.kreatynina >= R.kreatyninaSt3) { ocenione = true; podnies(3, 'kreatynina ≥ 4,0 mg/dl'); }
    if (jest(d.diurezaMlKgH) && jest(d.diurezaH)) {
      ocenione = true;
      const u = d.diurezaMlKgH, h = d.diurezaH, D = R.diureza;
      if ((d.diurezaMl === 0 && h >= D.anuriaH) || (u < D.st3.ponizej && h >= D.st3.odH)) podnies(3, 'diureza (stopień 3)');
      else if (u < D.st2.ponizej && h >= D.st2.odH) podnies(2, 'diureza (stopień 2)');
      else if (u < D.st1.ponizej && h >= D.st1.odH) podnies(1, 'diureza (stopień 1)');
    }
    return { stopien: ocenione ? st : null, podstawy: pod, kompletny: ocenione,
      brak: ocenione ? null : 'kreatynina z wartością wyjściową lub diureza z czasem zbiórki' };
  };

  // ---------- 4AT, kwasica ketonowa ----------
  S.at4 = function (odp) {
    const R = M.reguly.at4;
    const pkt = R.pozycje.map(p => (odp && jest(odp[p.id])) ? Number(odp[p.id]) : null);
    if (pkt.some(x => x == null)) return { suma: null, brak: R.pozycje.filter((p, i) => pkt[i] == null).map(p => p.nazwa) };
    const s = pkt.reduce((a, b) => a + b, 0);
    const interp = R.interpretacja.find(([prog]) => s >= prog)[1];
    return { suma: s, interpretacja: interp };
  };

  S.kwasicaKetonowa = function (o) {
    const R = M.reguly.kwasicaKetonowa;
    if (!jest(o.ketony) || (!jest(o.ph) && !jest(o.hco3))) return null;
    const k = o.ketony >= R.ketonyOd;
    const kw = (jest(o.ph) && o.ph < R.phPonizej) || (jest(o.hco3) && o.hco3 < R.hco3Ponizej);
    const g = (jest(o.glukoza) && o.glukoza >= R.glikemiaOd) || !!o.cukrzyca;
    if (!(k && kw)) return { spelnia: false };
    if (!g) return { spelnia: false, euglikemiczna: !!o.flozyna };
    const ciezka = (jest(o.ph) && o.ph < R.ciezka.phPonizej) || (jest(o.hco3) && o.hco3 < R.ciezka.hco3Ponizej) || o.ketony > R.ciezka.ketonyPowyzej;
    return { spelnia: true, ciezka, wariantJBDS: jest(o.hco3) ? o.hco3 < R.hco3PonizejJBDS : null, flozyna: !!o.flozyna };
  };

  // ---------- SAPS II (zał. C) ----------
  S.saps2 = function (d) {
    const R = M.reguly['saps2.reguly'];
    const u = {};
    const tb = (k, id, v, nazwa) => { u[k] = tab(id, v, nazwa); };
    tb('wiek', 'saps2.wiek', d.wiek, 'wiek'); tb('hr', 'saps2.hr', d.hr, 'tętno'); tb('sbp', 'saps2.sbp', d.sbp, 'SBP'); tb('temp', 'saps2.temp', d.temp, 'temperatura');
    tb('gcs', 'saps2.gcs', d.gcs, 'GCS');
    if (!d.wsparcie) u.pf = { pkt: null, brak: 'tryb tlenoterapii/wentylacji' };
    else if (!R.wentylacja.includes(d.wsparcie)) u.pf = { pkt: 0, info: 'bez wentylacji ani CPAP' };
    else { const r0 = stosunek(d); u.pf = r0 ? Object.assign(tab('saps2.pf', r0.wsk, 'PaO2/FiO2'), { wsk: r0.wsk }) : { pkt: null, brak: 'PaO2 (krew tętnicza) i FiO2' }; }
    tb('mocznik', 'saps2.mocznik', d.mocznikMmol, 'mocznik');
    u.diureza = jest(d.diurezaMl) && jest(d.diurezaH) && d.diurezaH >= 24 ? tab('saps2.diureza', czysc(d.diurezaMl * 24 / d.diurezaH / 1000), 'diureza dobowa') : { pkt: null, brak: 'diureza ze zbiórki ≥ 24 h' };
    tb('sod', 'saps2.sod', d.sod, 'sód'); tb('potas', 'saps2.potas', d.k, 'potas'); tb('hco3', 'saps2.hco3', d.hco3, 'HCO3-');
    tb('bilirubina', 'saps2.bilirubina', d.bilirubinaUmol, 'bilirubina'); tb('wbc', 'saps2.wbc', d.wbc, 'leukocyty');
    u.choroby = d.chorobySaps ? { pkt: R.choroby[d.chorobySaps] } : { pkt: null, brak: 'choroby przewlekłe' };
    u.przyjecie = d.przyjecieSaps ? { pkt: R.przyjecie[d.przyjecieSaps] } : { pkt: null, brak: 'typ przyjęcia' };
    const r = podsumuj(u, false);
    if (r.policzone === Object.keys(u).length) { const L = R.ryzyko; const lg = L.a + L.b * r.suma + L.c * Math.log(r.suma + 1); r.ryzyko = czysc(Math.exp(lg) / (1 + Math.exp(lg))); }
    return r;
  };

  // ---------- APACHE II (zał. H) ----------
  S.gradientAa = function (fio2, paco2, pao2) {
    const G = M.reguly['apache2.gradient'];
    if (G.status !== 'zatwierdzone') return { weryfikacja: true };
    if (![ fio2, paco2, pao2 ].every(jest)) return null;
    return { wartosc: czysc(fio2 * (G.patm - G.ph2o) - paco2 / G.rq - pao2) };
  };
  S.apache2 = function (d) {
    const R = M.reguly['apache2.reguly'];
    const u = {};
    const tb = (k, id, v, nazwa) => { u[k] = tab(id, v, nazwa); };
    tb('temp', 'apache2.temp', d.temp, 'temperatura'); tb('map', 'apache2.map', d.map, 'MAP'); tb('hr', 'apache2.hr', d.hr, 'tętno'); tb('rr', 'apache2.rr', d.rr, 'częstość oddechów');
    if (d.probka !== 'tetnicza' || !jest(d.fio2) || !jest(d.pao2)) u.oksygenacja = { pkt: null, brak: 'gazometria tętnicza (PaO2) i FiO2' };
    else if (d.fio2 >= R.fio2Prog) {
      const g = S.gradientAa(d.fio2, d.paco2, d.pao2);
      if (g && g.weryfikacja) u.oksygenacja = { pkt: null, weryfikacja: 'wzór gradientu A–a (FiO2 ≥ 0,5)' };
      else if (!g) u.oksygenacja = { pkt: null, brak: 'PaCO2' };
      else u.oksygenacja = Object.assign(tab('apache2.aado2', g.wartosc, 'A–aDO2'), { wsk: g.wartosc, rodzaj: 'A–aDO2' });
    } else u.oksygenacja = Object.assign(tab('apache2.pao2', d.pao2, 'PaO2'), { wsk: d.pao2, rodzaj: 'PaO2' });
    u.ph = d.probka === 'tetnicza' ? tab('apache2.ph', d.ph, 'pH') : { pkt: null, brak: 'pH z krwi tętniczej' };
    tb('sod', 'apache2.sod', d.sod, 'sód'); tb('potas', 'apache2.potas', d.k, 'potas');
    const kr = tab('apache2.kreatynina', d.kreatynina, 'kreatynina');
    if (kr.pkt != null && d.arf == null) u.kreatynina = { pkt: null, brak: 'ostra niewydolność nerek tak/nie' };
    else u.kreatynina = kr.pkt != null && d.arf ? Object.assign({}, kr, { pkt: kr.pkt * 2, info: 'ostra niewydolność nerek – ×2' }) : kr;
    tb('ht', 'apache2.ht', d.ht, 'hematokryt'); tb('wbc', 'apache2.wbc', d.wbc, 'leukocyty');
    u.gcs = jest(d.gcs) ? { pkt: R.gcsMaks - d.gcs, wartosc: d.gcs } : { pkt: null, brak: 'GCS' };
    tb('wiek', 'apache2.wiek', d.wiek, 'wiek');
    if (!d.przewlekla) u.przewlekle = { pkt: null, brak: 'ciężka niewydolność narządowa / immunosupresja tak/nie' };
    else if (d.przewlekla === 'nie') u.przewlekle = { pkt: 0 };
    else u.przewlekle = d.typApache ? { pkt: R.przewlekle[d.typApache] } : { pkt: null, brak: 'typ przyjęcia (operacja planowa/nagła, bez operacji)' };
    return podsumuj(u, false);
  };

  // Śmiertelność APACHE II: równanie Knausa (1985) z wagą kategorii diagnostycznej.
  // typ: 'nieoperowany' | 'nagla' | 'planowa'; kategoria: id z listy nieoperowani/operowani.
  S.apache2Kategorie = function (typ) {
    const R = M.reguly['apache2.smiertelnosc'];
    if (!typ) return [];
    if (typ === 'nieoperowany') return R.nieoperowani;
    // Po operacji: lista pooperacyjna + sepsa i stan po NZK z wagami nieoperowanych.
    return R.operowani.concat(R.nieoperowani.filter(k => k[0] === 'n_sepsa' || k[0] === 'n_nzk'));
  };
  S.apache2Ryzyko = function (suma, typ, kategoria) {
    const R = M.reguly['apache2.smiertelnosc'];
    if (R.status !== 'zatwierdzone' || !jest(suma) || !typ || !kategoria) return null;
    const k = S.apache2Kategorie(typ).find(x => x[0] === kategoria); if (!k) return null;
    const lg = R.a + R.b * suma + (typ === 'nagla' ? R.naglaOperacja : 0) + k[2];
    return czysc(Math.exp(lg) / (1 + Math.exp(lg)));
  };
  // Śmiertelność na OIT według początkowej punktacji SOFA (Ferreira 2001), w procentach.
  S.sofaSmiertelnosc = function (suma) {
    const R = M.reguly['sofa1996.smiertelnosc'];
    if (R.status !== 'zatwierdzone' || !jest(suma)) return null;
    const p = R.przedzialy.filter(x => x[0] <= suma).pop();
    return p ? { procent: p[1], od: p[0] } : null;
  };

  // ---------- Kod kreskowy Code 128 (B, a dla parzystej liczby cyfr – C) ----------
  const C128 = '212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112'.split(' ');
  S.code128 = function (tekst) {
    const s = String(tekst || '');
    if (!s || [ ...s ].some(ch => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126)) return null;
    let wart;
    if (/^\d+$/.test(s) && s.length % 2 === 0) { wart = [ 105 ]; for (let i = 0; i < s.length; i += 2) wart.push(Number(s.substr(i, 2))); }
    else { wart = [ 104 ]; for (const ch of s) wart.push(ch.charCodeAt(0) - 32); }
    let suma = wart[0]; for (let i = 1; i < wart.length; i++) suma += i * wart[i];
    wart.push(suma % 103); wart.push(106);
    return { wartosci: wart, szerokosci: wart.map(v => C128[v]).join(''), zbior: wart[0] === 105 ? 'C' : 'B' };
  };

  // ---------- Odczyt kodu Code 128 z linii obrazu (skaner aparatem) ----------
  const C128MAPA = {}; C128.forEach((w, i) => { C128MAPA[w.slice(0, 6)] = i; });
  // Odległości krawędź–krawędź (t1–t4) są odporne na pogrubienie kresek przez rozmycie; w Code 128 są jednoznaczne.
  const C128T = {}; C128.forEach((p, i) => { const w = p.slice(0, 6).split('').map(Number); C128T[[ w[0] + w[1], w[1] + w[2], w[2] + w[3], w[3] + w[4] ].join('')] = i; });
  function symbol(w6) {
    const s = w6.reduce((a, b) => a + b, 0); if (!(s > 0)) return null;
    const kl = [ 0, 1, 2, 3 ].map(i => Math.round((w6[i] + w6[i + 1]) * 11 / s)).join('');
    if (C128T[kl] != null) return C128T[kl];
    const p = normuj(w6, 11); return p != null && C128MAPA[p] != null ? C128MAPA[p] : null;
  }
  // Szerokości 6 elementów → wzór w modułach (suma 11), odporny na rozmycie krawędzi.
  function normuj(w, moduly) {
    const s = w.reduce((a, b) => a + b, 0); if (!s) return null;
    const sk = w.map(x => x * moduly / s); const r = sk.map(x => Math.min(4, Math.max(1, Math.round(x))));
    let roz = moduly - r.reduce((a, b) => a + b, 0), proby = 0;
    while (roz !== 0 && proby++ < 8) {
      let best = -1, bv = -Infinity;
      r.forEach((x, i) => { const blad = roz > 0 ? sk[i] - x : x - sk[i]; if (blad > bv && (roz > 0 ? x < 4 : x > 1)) { bv = blad; best = i; } });
      if (best < 0) return null; r[best] += roz > 0 ? 1 : -1; roz += roz > 0 ? -1 : 1;
    }
    return roz === 0 ? r.join('') : null;
  }
  function tekstZWartosci(w) {
    let zb = w[0] === 103 ? 'A' : w[0] === 104 ? 'B' : 'C', zm = null, out = '';
    for (let i = 1; i < w.length; i++) {
      const v = w[i]; const z = zm || zb; zm = null;
      if (z === 'C') { if (v < 100) out += String(v).padStart(2, '0'); else if (v === 100) zb = 'B'; else if (v === 101) zb = 'A'; }
      else if (z === 'B') { if (v < 96) out += String.fromCharCode(v + 32); else if (v === 98) zm = 'A'; else if (v === 99) zb = 'C'; else if (v === 101) zb = 'A'; }
      else { if (v < 64) out += String.fromCharCode(v + 32); else if (v < 96) out += String.fromCharCode(v - 64); else if (v === 98) zm = 'B'; else if (v === 99) zb = 'C'; else if (v === 100) zb = 'B'; }
    }
    return out.replace(/[\x00-\x1f\x7f]/g, '');
  }
  // przebiegi: [{c: 1 (ciemny) / 0 (jasny), w: szerokość}]
  function dekodujPrzebiegi(pr) {
    for (let i = 1; i + 6 < pr.length; i++) {
      if (pr[i].c !== 1) continue;
      const w6 = pr.slice(i, i + 6).map(x => x.w); const sv = symbol(w6);
      const start = sv >= 103 && sv <= 105 ? sv : null;
      if (start == null) continue;
      const modul = w6.reduce((a, b) => a + b, 0) / 11;
      if (pr[i - 1].w < 4 * modul) continue; // strefa ciszy przed kodem
      const wart = [ start ]; let j = i + 6, ok = false;
      while (j + 6 < pr.length && wart.length < 90) {
        const v = symbol(pr.slice(j, j + 6).map(x => x.w));
        if (v === 106) { const ost = pr[j + 6]; const m = pr.slice(j, j + 6).reduce((a, x) => a + x.w, 0) / 11; ok = ost && ost.c === 1 && ost.w > m * 1.2 && ost.w < m * 3; break; }
        if (v == null || v > 102) break;
        wart.push(v); j += 6;
      }
      if (!ok || wart.length < 3) continue;
      const kontr = wart.pop(); let suma = wart[0]; for (let k = 1; k < wart.length; k++) suma += k * wart[k];
      if (suma % 103 !== kontr) continue;
      const tekst = tekstZWartosci(wart); if (tekst) return tekst;
    }
    return null;
  }
  S.dekodujSzerokosci = function (szer) { // np. z biblioteki wzorcowej: '2112142…' bez stref ciszy
    const pr = [ { c: 0, w: 20 } ]; String(szer).split('').forEach((x, i) => pr.push({ c: i % 2 === 0 ? 1 : 0, w: Number(x) })); pr.push({ c: 0, w: 20 });
    return dekodujPrzebiegi(pr);
  };
  // lum: tablica jasności 0–255 wzdłuż jednej linii obrazu. Zwraca odczytany tekst albo null.
  S.czytajLinie = function (lum) {
    const n = lum.length; if (n < 40) return null;
    let mn = 255, mx = 0; for (let i = 0; i < n; i++) { if (lum[i] < mn) mn = lum[i]; if (lum[i] > mx) mx = lum[i]; }
    if (mx - mn < 40) return null;
    const pref = new Float64Array(n + 1); for (let i = 0; i < n; i++) pref[i + 1] = pref[i] + lum[i];
    const srednia = (i, okno) => { const a = Math.max(0, i - okno), b = Math.min(n, i + okno + 1); return (pref[b] - pref[a]) / (b - a); };
    const srodek = (mn + mx) / 2;
    // Kilka sposobów progowania; przyjmujemy pierwszy odczyt z poprawną sumą kontrolną i znakiem stopu.
    const progi = [ i => srednia(i, Math.max(8, Math.round(n / 24))), i => 0.5 * srednia(i, Math.max(8, Math.round(n / 24))) + 0.5 * srodek,
      i => srednia(i, Math.max(12, Math.round(n / 10))), () => srodek ];
    for (const progF of progi) {
      const prog = new Float64Array(n); for (let i = 0; i < n; i++) prog[i] = progF(i);
      // Przejścia przez próg z dokładnością do ułamka piksela.
      const kraw = []; let c0 = lum[0] < prog[0] ? 1 : 0;
      for (let i = 0; i + 1 < n; i++) {
        const d0 = lum[i] - prog[i], d1 = lum[i + 1] - prog[i + 1];
        if ((d0 < 0) !== (d1 < 0)) kraw.push(i + d0 / (d0 - d1));
      }
      if (kraw.length < 30) continue;
      const pr = [ { c: c0, w: kraw[0] } ]; let c = c0;
      for (let k = 1; k < kraw.length; k++) { c = 1 - c; pr.push({ c, w: kraw[k] - kraw[k - 1] }); }
      pr.push({ c: 1 - c, w: n - kraw[kraw.length - 1] });
      if (pr[0].c === 1) pr.unshift({ c: 0, w: 0 }); if (pr[pr.length - 1].c === 1) pr.push({ c: 0, w: 0 });
      const wynik = dekodujPrzebiegi(pr) || dekodujPrzebiegi(pr.slice().reverse());
      if (wynik) return wynik;
    }
    return null;
  };
  // PESEL: 11 cyfr z prawidłową cyfrą kontrolną – aplikacja go nie przechowuje.
  S.wygladaNaPesel = function (s) {
    if (!/^\d{11}$/.test(String(s || ''))) return false;
    const w = [ 1, 3, 7, 9, 1, 3, 7, 9, 1, 3 ]; const suma = w.reduce((a, x, i) => a + x * Number(s[i]), 0);
    return (10 - suma % 10) % 10 === Number(s[10]);
  };

  // ---------- Integralność merytoryki ----------
  S.sprawdzStruktura = function () {
    const bledy = [];
    const ok = [ 'zatwierdzone', 'do weryfikacji' ];
    Object.entries(M.tabele).forEach(([id, t]) => {
      if (!t.region || !t.zrodlo || !ok.includes(t.status)) bledy.push(id);
      if (!Array.isArray(t.przedzialy) || !t.przedzialy.length) bledy.push(id + ' (przedziały)');
    });
    Object.entries(M.reguly).forEach(([id, r]) => { if (!r.region || !r.zrodlo || !ok.includes(r.status)) bledy.push(id); });
    Object.entries(M.karty).forEach(([id, r]) => { if (!r.region || !r.zrodlo || !ok.includes(r.status)) bledy.push(id); });
    return bledy;
  };

  S.jest = jest;
  if (typeof module !== 'undefined' && module.exports) module.exports = S;
  root.Silnik = S;
})(typeof globalThis !== 'undefined' ? globalThis : this);
