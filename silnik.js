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
