'use strict';
// ======================================================================
//  V8: 7 kart normowych odbioru urządzeń (tryb Odbiór końcowy instalacji)
//  – opcjonalny przełącznik „Sprawdzenie wg normy” przy każdym z 7 urządzeń
//  – 1. Rozdzielnica elektryczna (PN-EN 61439, 24 pkt)
//  – 2. Centrala SSP (PN-EN 54 / SITP WP-02 / CNBOP, 16 pkt)
//  – 3. Szafa DSO (PN-EN 54-16/-24 / CEN/TS 54-32 / CNBOP, 15 pkt)
//  – 4. Szafa monitoringu opraw AW (PN-EN 1838 / 50172 / 62034 / CNBOP, 12 pkt)
//  – 5. Szafa RACK (PN-EN 50173 / 50174-2 / 50310, 14 pkt)
//  – 6. Wyłącznik PWP (Rozp. MSWiA ppoż. / N SEP-E-005 / PN-HD 60364, 10 pkt)
//  – 7. Szafa oddymiania grawitacyjnego (PN-EN 12101-10 / CNBOP / N SEP-E-005, 12 pkt)
//  – przycisk „Sekcja OK”, auto-werdykt, wielokrotne zdjęcia + rysowanie,
//    uwagi spoza listy, klonowanie szablonu („Powiel…”), osobny mini-raport PDF
// ======================================================================

const RD_TEMPLATES = [
  {
    key: 'rozdzielnica',
    element: 'Rozdzielnica elektryczna',
    aliases: ['Rozdzielnica elektryczna'],
    short: 'Rozdzielnica',
    cardTitle: 'KARTA ODBIORU ROZDZIELNICY ELEKTRYCZNEJ',
    norm: 'PN-EN 61439 / PN-HD 60364',
    ozLabel: 'Oznaczenie rozdzielnicy (do karty odbioru)',
    ozPlaceholder: 'np. RG-1, RP-2, R-Garaż',
    defPrefix: 'RP-1',
    instDef: 'Rozdzielnice elektryczne',
    photoPresets: ['Widok z zewnątrz', 'Wnętrze (bez maskownic)', 'Tabliczka znamionowa', 'Szyny PE / N i dławnice', 'Schemat w drzwiach'],
    sections: [
      {
        id: 'A', title: 'A. Dokumentacja i oznakowanie',
        items: [
          { id: 'A1', waga: 'Istotna', t: 'Deklaracja zgodności UE (CE) i protokół weryfikacji wyrobu (PN-EN 61439-1)' },
          { id: 'A2', waga: 'Istotna', t: 'Tabliczka znamionowa na obudowie (producent, typ, Un, InA, Icc/Icw, IP, rok, norma)' },
          { id: 'A3', waga: 'Istotna', t: 'Aktualny schemat jednokreskowy i tabela obwodów w kieszeni drzwi (zalaminowane)' },
          { id: 'A4', waga: 'Drobna', t: 'Trwałe i czytelne opisy aparatów, listew zaciskowych oraz kabli (zgodne ze schematem)' },
          { id: 'A5', waga: 'Istotna', t: 'Zgodność obudowy i aparatury z zatwierdzonym wnioskiem materiałowym (KZM)' },
          { id: 'A6', waga: 'Krytyczna', t: 'Kompletność protokołów pomiarów elektrycznych (ciągłość PE, Riso, Zs, RCD)' }
        ]
      },
      {
        id: 'B', title: 'B. Obudowa i montaż mechaniczny',
        items: [
          { id: 'B1', waga: 'Istotna', t: 'Zgodność obudowy z projektem (wymiary, klasa ochronności I/II, IK, stopień IP)' },
          { id: 'B2', waga: 'Istotna', t: 'Montaż i dostęp eksploatacyjny (poziom, kotwienie, wysokość, wolna przestrzeń, drzwi)' },
          { id: 'B3', waga: 'Istotna', t: 'Wprowadzenie kabli – dławnice / przepusty membranowe (zachowanie IP, odciążenie)' },
          { id: 'B4', waga: 'Krytyczna', t: 'Uszczelnienia ppoż. przejść kablowych (klasa EI, etykieta, klasa obudowy na drodze ewak.)' },
          { id: 'B5', waga: 'Drobna', t: 'Rezerwa miejsca na szynach DIN/listwach (min. 15–20%) i porządek wewnątrz (brak pyłu/opiłków)' },
          { id: 'B6', waga: 'Krytyczna', t: 'Uziemienie / połączenia wyrównawcze korpusu, płyty montażowej i drzwi (linka Cu, bolec PE)' }
        ]
      },
      {
        id: 'C', title: 'C. Aparatura i oprzewodowanie',
        items: [
          { id: 'C1', waga: 'Krytyczna', t: 'Zgodność aparatury ze schematem (In, charakterystyki B/C/D, Icn/Icu, typ RCD, selektywność)' },
          { id: 'C2', waga: 'Krytyczna', t: 'Przekroje przewodów oprzewodowania wewnętrznego (obciążalność, brak niechronionej redukcji)' },
          { id: 'C3', waga: 'Istotna', t: 'Zakończenie żył wielodrutowych (tulejki zaciskowe / oczkowe, brak luźnych drutów, max 1 żyła / 2×)' },
          { id: 'C4', waga: 'Istotna', t: 'Kolorystyka przewodów wg PN-EN 60445 (PE wyłącznie ż-z, N niebieski, spójne L1/L2/L3)' },
          { id: 'C5', waga: 'Krytyczna', t: 'Rozdział i separacja szyn PE i N (punkt PEN→PE+N, izolowana szyna N, osobne N za RCD)' },
          { id: 'C6', waga: 'Istotna', t: 'Szyny łączeniowe (grzebieniowe) i kanały kablowe (zaślepki, pokrywy, brak naprężeń)' },
          { id: 'C7', waga: 'Istotna', t: 'Kontrola dokręcenia połączeń i znaczniki momentu (plomby lakierowe na torach głównych)' }
        ]
      },
      {
        id: 'D', title: 'D. Ochrona i bezpieczeństwo',
        items: [
          { id: 'D1', waga: 'Krytyczna', t: 'Osłony przed dotykiem bezpośrednim (maskownice, zaślepki wolnych modułów, IP2X po otwarciu)' },
          { id: 'D2', waga: 'Istotna', t: 'Znaki ostrzegawcze i tablice informacyjne (napięcie, zasilanie dwustronne PV/UPS/agregat/PWP)' },
          { id: 'D3', waga: 'Krytyczna', t: 'Ogranicznik przepięć SPD (typ T1+T2/T2, dobezpieczenie, przewody ≤ 0,5 m, przekrój PE, wskaźnik)' },
          { id: 'D4', waga: 'Krytyczna', t: 'Wyłącznik główny / rozłącznik izolacyjny i współpraca z PWP (oznaczenie O/I, test zadziałania)' },
          { id: 'D5', waga: 'Istotna', t: 'Test funkcjonalny aparatury (przycisk TEST na RCD, sygnalizacja faz, styki pomocnicze/BMS)' }
        ]
      }
    ]
  },
  {
    key: 'ssp',
    element: 'Centrala SSP',
    aliases: ['Centrala SSP'],
    short: 'Centrala SSP',
    cardTitle: 'KARTA ODBIORU CENTRALI SSP',
    norm: 'PN-EN 54-2/-4/-14, SITP WP-02, CNBOP',
    ozLabel: 'Oznaczenie centrali SSP',
    ozPlaceholder: 'np. CSP-1, Centrala SSP Główna',
    defPrefix: 'CSP-1',
    instDef: 'Instalacja SSP / DSO',
    photoPresets: ['Panel czołowy centrali SSP', 'Wnętrze centrali i akumulatory', 'Zabezpieczenie zasilania sprzed PWP', 'Zaciski pętli i opisy kabli', 'Dokumentacja / książka przy centrali'],
    sections: [
      {
        id: 'A', title: 'A. Dokumentacja i dopuszczenia CNBOP',
        items: [
          { id: 'A1', waga: 'Krytyczna', t: 'Ważne świadectwa dopuszczenia CNBOP oraz DWU (centrala, czujki, ROP, sygnalizatory, moduły)' },
          { id: 'A2', waga: 'Istotna', t: 'Projekt wykonawczy, scenariusz pożarowy i matryca sterowań dostępne przy centrali' },
          { id: 'A3', waga: 'Drobna', t: 'Książka eksploatacji SSP, skrócona instrukcja obsługi i wykaz stref w pobliżu centrali' },
          { id: 'A4', waga: 'Krytyczna', t: 'Protokoły pomiarów rezystancji izolacji pętli/linii oraz protokół rozruchu autoryzowanego serwisu' }
        ]
      },
      {
        id: 'B', title: 'B. Obudowa, montaż i zasilanie',
        items: [
          { id: 'B1', waga: 'Krytyczna', t: 'Zasilanie podstawowe 230 V sprzed PWP (dedykowany, opisany i zabezpieczony przed wyłączeniem obwód)' },
          { id: 'B2', waga: 'Krytyczna', t: 'Akumulatory rezerwowe (dobór 72 h dozór + 30 min alarm wg bilansu, aktualna data produkcji, opis)' },
          { id: 'B3', waga: 'Istotna', t: 'Lokalizacja i montaż centrali (dostęp dla PSP, wysokość montażu, czytelność LCD, strefa pożarowa / nadzór)' }
        ]
      },
      {
        id: 'C', title: 'C. Pętle dozorowe i okablowanie',
        items: [
          { id: 'C1', waga: 'Krytyczna', t: 'Topologia pętlowa (wejście i powrót pętli osobnymi trasami, brak odgałęzień niezgodnych z projektem)' },
          { id: 'C2', waga: 'Istotna', t: 'Zastosowanie izolatorów zwarć na pętlach zgodnie z PN-EN 54-14 / SITP WP-02' },
          { id: 'C3', waga: 'Krytyczna', t: 'Kable ppoż. PH90/E90 na liniach sterujących i sygnalizatorach (certyfikowane trasy E90 wg N SEP-E-005)' },
          { id: 'C4', waga: 'Drobna', t: 'Trwałe opisy kabli, pętli i elementów; zgodność adresacji w centrali z rzutami powykonawczymi' }
        ]
      },
      {
        id: 'D', title: 'D. Próby funkcjonalne i matryca sterowań',
        items: [
          { id: 'D1', waga: 'Krytyczna', t: 'Próby zadziałania czujek, ROP oraz sygnalizatorów akustyczno-optycznych (poziom dB, synchronizacja)' },
          { id: 'D2', waga: 'Krytyczna', t: 'Test wysterowania urządzeń ppoż. wg matrycy (klapy, oddymianie, DSO, windy, KD, wentylacja)' },
          { id: 'D3', waga: 'Krytyczna', t: 'Monitoring PSP (UTAP) – potwierdzona transmisja sygnałów alarmu pożarowego i uszkodzenia' },
          { id: 'D4', waga: 'Istotna', t: 'Stan dozorowania centrali bez błędów, uszkodzeń, blokad i wyłączonych stref/elementów' },
          { id: 'D5', waga: 'Krytyczna', t: 'Próba zaniku napięcia 230 V (bezprzerwowe przejście na akumulatory i sygnalizacja uszkodzenia zasilania)' }
        ]
      }
    ]
  },
  {
    key: 'dso',
    element: 'Szafa DSO',
    aliases: ['Szafa DSO'],
    short: 'Szafa DSO',
    cardTitle: 'KARTA ODBIORU SZAFY DSO',
    norm: 'PN-EN 54-16/-24/-4, CEN/TS 54-32, CNBOP',
    ozLabel: 'Oznaczenie szafy DSO',
    ozPlaceholder: 'np. DSO-1, Szafa DSO Główna',
    defPrefix: 'DSO-1',
    instDef: 'Instalacja SSP / DSO',
    photoPresets: ['Widok przodu szafy DSO', 'Wzmacniacze i zasilacz awaryjny', 'Akumulatory i opis zasilania sprzed PWP', 'Mikrofon strażaka', 'Krosowanie linii głośnikowych E90'],
    sections: [
      {
        id: 'A', title: 'A. Dokumentacja i dopuszczenia CNBOP',
        items: [
          { id: 'A1', waga: 'Krytyczna', t: 'Ważne świadectwa dopuszczenia CNBOP oraz DWU (centrala DSO, wzmacniacze, głośniki, zasilacz)' },
          { id: 'A2', waga: 'Istotna', t: 'Projekt wykonawczy oraz matryca stref i komunikatów alarmowych zgodna ze scenariuszem ppoż.' },
          { id: 'A3', waga: 'Krytyczna', t: 'Protokół pomiarów elektroakustycznych: zrozumiałość mowy STI ≥ 0,50 (CIS ≥ 0,70) i poziom SPL' },
          { id: 'A4', waga: 'Drobna', t: 'Instrukcja obsługi mikrofonu strażaka i wykaz stref nagłośnienia przy szafie / stanowisku PSP' }
        ]
      },
      {
        id: 'B', title: 'B. Szafa, zasilanie i rezerwa mocy',
        items: [
          { id: 'B1', waga: 'Krytyczna', t: 'Zasilanie 230 V sprzed PWP (dedykowany, opisany i zabezpieczony obwód) + uziemienie szafy' },
          { id: 'B2', waga: 'Krytyczna', t: 'Zasilacz awaryjny PN-EN 54-4 + akumulatory (czas podtrzymania 24/72 h + 30 min alarm, aktualna data)' },
          { id: 'B3', waga: 'Krytyczna', t: 'Wzmacniacz rezerwowy skonfigurowany i przetestowany (automatyczne przejęcie uszkodzonego kanału)' },
          { id: 'B4', waga: 'Istotna', t: 'Wentylacja/chłodzenie szafy, czystość wnętrza, zamek i czytelny opis urządzeń oraz linii' }
        ]
      },
      {
        id: 'C', title: 'C. Linie głośnikowe i trasy E90',
        items: [
          { id: 'C1', waga: 'Istotna', t: 'Podział stref na linie A/B (naprzemienność głośników dla redundancji zgodnie z projektem)' },
          { id: 'C2', waga: 'Krytyczna', t: 'Okablowanie linii głośnikowych przewodami PH90 na certyfikowanych trasach E90 (N SEP-E-005)' },
          { id: 'C3', waga: 'Krytyczna', t: 'Puszki rozgałęźne E90 z bezpiecznikami termicznymi / kostkami ceramicznymi przy odgałęzieniach' },
          { id: 'C4', waga: 'Krytyczna', t: 'Aktywna kontrola ciągłości, zwarcia i doziemienia wszystkich linii głośnikowych (test symulacji)' }
        ]
      },
      {
        id: 'D', title: 'D. Testy funkcjonalne i integracja z SSP',
        items: [
          { id: 'D1', waga: 'Krytyczna', t: 'Mikrofon strażaka – dostępność, priorytet nad komunikatami i poprawny odsłuch na żywo' },
          { id: 'D2', waga: 'Krytyczna', t: 'Automatyczne wyzwalanie komunikatów ewakuacyjnych przez SSP (zgodność ze strefami alarmowymi)' },
          { id: 'D3', waga: 'Istotna', t: 'Brak uszkodzeń i błędów na panelu centrali; prawidłowa sygnalizacja uszkodzenia DSO w SSP' }
        ]
      }
    ]
  },
  {
    key: 'aw',
    element: 'Szafa monitoringu opraw AW',
    aliases: ['Szafa monitoringu opraw AW'],
    short: 'Szafa monitoringu AW',
    cardTitle: 'KARTA ODBIORU SZAFY MONITORINGU OPRAW AW',
    norm: 'PN-EN 1838, PN-EN 50172, PN-EN 62034, CNBOP',
    ozLabel: 'Oznaczenie szafy monitoringu AW',
    ozPlaceholder: 'np. AW-1, Centrala AW Parter',
    defPrefix: 'AW-1',
    instDef: 'Oświetlenie awaryjne i ewakuacyjne',
    photoPresets: ['Widok szafy / centrali monitoringu AW', 'Ekran statusu opraw (brak błędów)', 'Wnętrze szafy i magistrala DALI/bus', 'Dziennik testów / harmonogram'],
    sections: [
      {
        id: 'A', title: 'A. Dokumentacja i dopuszczenia CNBOP',
        items: [
          { id: 'A1', waga: 'Krytyczna', t: 'Ważne świadectwa dopuszczenia CNBOP na oprawy ewakuacyjne i kierunkowe (piktogramy)' },
          { id: 'A2', waga: 'Istotna', t: 'Aktualna tabela adresów opraw (przypisanie adresu do kondygnacji, pomieszczenia i nr obwodu)' },
          { id: 'A3', waga: 'Krytyczna', t: 'Protokoły pomiarów natężenia oświetlenia (≥ 1 lx droga ewak., ≥ 0,5 lx strefa otwarta, równomierność)' },
          { id: 'A4', waga: 'Drobna', t: 'Instrukcja obsługi centrali monitoringu i dostępy / hasła przekazane zarządcy obiektu' }
        ]
      },
      {
        id: 'B', title: 'B. Szafa, zasilanie i magistrala komunikacyjna',
        items: [
          { id: 'B1', waga: 'Istotna', t: 'Montaż szafy/centrali, czytelne oznaczenie, zamek i swobodny dostęp eksploatacyjny' },
          { id: 'B2', waga: 'Istotna', t: 'Dedykowany, opisany obwód zasilania centrali monitoringu (oraz ewentualny UPS wg projektu)' },
          { id: 'B3', waga: 'Istotna', t: 'Magistrala komunikacyjna (DALI / bus) – poprawna topologia, polaryzacja, opisy i estetyka połączeń' },
          { id: 'B4', waga: 'Krytyczna', t: 'Uziemienie obudowy, ochrona przeciwporażeniowa i zachowanie separacji od torów NN' }
        ]
      },
      {
        id: 'C', title: 'C. Testy automatyczne i stan systemu',
        items: [
          { id: 'C1', waga: 'Krytyczna', t: 'Prawidłowa komunikacja ze wszystkimi oprawami (brak błędów komunikacji i „zgubionych” adresów)' },
          { id: 'C2', waga: 'Krytyczna', t: 'Skonfigurowany harmonogram testów wg PN-EN 62034 (test funkcjonalny + test czasowy min. 1 h)' },
          { id: 'C3', waga: 'Istotna', t: 'Prawidłowy zapis wyników wykonanych testów w dzienniku zdarzeń centrali (bez błędów opraw/baterii)' },
          { id: 'C4', waga: 'Krytyczna', t: 'Próba ręczna wywołania testu i zaniku fazy oświetlenia podstawowego + sygnalizacja awarii (BMS/SSP)' }
        ]
      }
    ]
  },
  {
    key: 'rack',
    element: 'Szafa RACK',
    aliases: ['Szafa RACK', 'Szafa RACK / okablowanie LAN / światłowody'],
    short: 'Szafa RACK',
    cardTitle: 'KARTA ODBIORU SZAFY RACK',
    norm: 'PN-EN 50173, PN-EN 50174-2, PN-EN 50310',
    ozLabel: 'Oznaczenie szafy RACK',
    ozPlaceholder: 'np. RACK-GPD, PPD-1, RACK-02',
    defPrefix: 'RACK-1',
    instDef: 'Teletechnika (LAN / CCTV / KD)',
    photoPresets: ['Widok przodu szafy (otwarte drzwi)', 'Krosowanie patchpaneli i opisy portów', 'Uziemienie szafy i listwa PE/TE', 'Zasilanie PDU i UPS', 'Wprowadzenie kabli (tył / góra)'],
    sections: [
      {
        id: 'A', title: 'A. Dokumentacja i pomiary certyfikacyjne',
        items: [
          { id: 'A1', waga: 'Istotna', t: 'Schemat blokowy sieci, elewacja szafy i aktualna tabela krosów (przypisanie portów do gniazd)' },
          { id: 'A2', waga: 'Krytyczna', t: 'Kompletne raporty pomiarów certyfikacyjnych skrętki (Fluke kat. 6/6A) i światłowodów (OTDR/tłumienność)' },
          { id: 'A3', waga: 'Istotna', t: 'Zgodność zastosowanego osprzętu, szafy i okablowania z zatwierdzonymi KZM' }
        ]
      },
      {
        id: 'B', title: 'B. Obudowa, montaż i uziemienie',
        items: [
          { id: 'B1', waga: 'Istotna', t: 'Stabilne mocowanie/wypoziomowanie szafy, zamki, stopień IP oraz dostęp serwisowy (przód/tył/boki)' },
          { id: 'B2', waga: 'Krytyczna', t: 'Uziemienie szafy, drzwi, osłon bocznych i szyn montażowych do listwy PE/TE (PN-EN 50310)' },
          { id: 'B3', waga: 'Drobna', t: 'Rezerwa wolnej przestrzeni montażowej (min. 20% U) oraz wolnych portów zgodnie z projektem' },
          { id: 'B4', waga: 'Istotna', t: 'Uszczelnienie przepustów kablowych / szczotkowych (i uszczelnienia ppoż. EI na granicy strefy)' }
        ]
      },
      {
        id: 'C', title: 'C. Okablowanie i krosowanie',
        items: [
          { id: 'C1', waga: 'Istotna', t: 'Separacja tras i wprowadzeń kabli teletechnicznych od przewodów silnoprądowych NN' },
          { id: 'C2', waga: 'Istotna', t: 'Zachowane promienie gięcia światłowodów i miedzi, zapasy technologiczne ułożone bez naprężeń' },
          { id: 'C3', waga: 'Drobna', t: 'Estetyka krosowania: organizery poziome/pionowe, rzepy (bez zaciskania opasek na FO/Cat6A)' },
          { id: 'C4', waga: 'Istotna', t: 'Trwałe, czytelne i spójne etykiety na kablach, przełącznicach FO, patchpanelach i gniazdach' }
        ]
      },
      {
        id: 'D', title: 'D. Zasilanie i chłodzenie',
        items: [
          { id: 'D1', waga: 'Istotna', t: 'Dedykowane, opisane obwody zasilające i listwy zasilające PDU (zabezpieczenie, brak przedłużaczy)' },
          { id: 'D2', waga: 'Istotna', t: 'Zasilacz UPS – zgodność mocy/czasu podtrzymania z projektem, test zaniku napięcia 230 V' },
          { id: 'D3', waga: 'Drobna', t: 'Sprawna wentylacja / panel wentylatorów (lub klimatyzacja pomieszczenia) i czystość wnętrza szafy' }
        ]
      }
    ]
  },
  {
    key: 'pwp',
    element: 'Wyłącznik PWP',
    aliases: ['Wyłącznik PWP', 'Wyłącznik ppoż. PWP / zasilanie ppoż.'],
    short: 'Wyłącznik PWP',
    cardTitle: 'KARTA ODBIORU WYŁĄCZNIKA PWP',
    norm: 'Rozp. MSWiA ppoż., N SEP-E-005, PN-HD 60364',
    ozLabel: 'Oznaczenie wyłącznika PWP',
    ozPlaceholder: 'np. PWP-1 (Wejście główne), PWP-Garaż',
    defPrefix: 'PWP-1',
    instDef: 'Zasilanie ppoż. / PWP',
    photoPresets: ['Przycisk PWP przy wejściu (widok ogólny)', 'Sygnalizacja optyczna i znak ppoż.', 'Aparat wykonawczy w rozdzielnicy głównej', 'Oznaczenie obwodów sprzed PWP'],
    sections: [
      {
        id: 'A', title: 'A. Dokumentacja i oznakowanie',
        items: [
          { id: 'A1', waga: 'Krytyczna', t: 'KDWU / certyfikat kompletnego zestawu PWP (przycisk + sygnalizator + aparat wykonawczy jako jeden wyrób)' },
          { id: 'A2', waga: 'Istotna', t: 'Projekt wykonawczy oraz wykaz obwodów wyłączanych i podtrzymywanych sprzed PWP' },
          { id: 'A3', waga: 'Istotna', t: 'Znak przeciwpożarowy „Przeciwpożarowy Wyłącznik Prądu” i czytelny opis zasięgu strefy/budynku' }
        ]
      },
      {
        id: 'B', title: 'B. Montaż przycisku i tor sterowania',
        items: [
          { id: 'B1', waga: 'Krytyczna', t: 'Lokalizacja przycisku przy głównym wejściu do obiektu/strefy (swobodny dostęp, wysokość, IP)' },
          { id: 'B2', waga: 'Krytyczna', t: 'Sygnalizacja optyczna stanu przy przycisku (zielona = zasilanie załączone, czerwona = wyłączone)' },
          { id: 'B3', waga: 'Krytyczna', t: 'Tor sterowania PH90/E90 (wyzwalacz wzrostowy) lub zasada bezpiecznego zaniku z ciągłą kontrolą linii' }
        ]
      },
      {
        id: 'C', title: 'C. Próba funkcjonalna („blackout test”)',
        items: [
          { id: 'C1', waga: 'Krytyczna', t: 'Skuteczne zadziałanie przycisku PWP i wyzwolenie aparatu wykonawczego w rozdzielnicy głównej' },
          { id: 'C2', waga: 'Krytyczna', t: 'Potwierdzone odcięcie WSZYSTKICH źródeł (sieć, PV/falowniki DC/AC, UPS, agregat, ładowarki EV)' },
          { id: 'C3', waga: 'Krytyczna', t: 'Utrzymanie zasilania wszystkich urządzeń ppoż. sprzed PWP (SSP, DSO, oddymianie, pompy ppoż., AW)' },
          { id: 'C4', waga: 'Istotna', t: 'Poprawne skasowanie alarmu PWP i bezpieczne ponowne załączenie zasilania obiektu' }
        ]
      }
    ]
  },
  {
    key: 'oddymianie',
    element: 'Szafa oddymiania grawitacyjnego',
    aliases: ['Szafa oddymiania grawitacyjnego'],
    short: 'Szafa oddymiania',
    cardTitle: 'KARTA ODBIORU SZAFY ODDYMIANIA GRAWITACYJNEGO',
    norm: 'PN-EN 12101-10, CNBOP, N SEP-E-005',
    ozLabel: 'Oznaczenie centrali / szafy oddymiania',
    ozPlaceholder: 'np. ODD-1 (Klatka A), CSP-ODD-2',
    defPrefix: 'ODD-1',
    instDef: 'Instalacja oddymiania',
    photoPresets: ['Panel czołowy centrali oddymiania', 'Wnętrze centrali i akumulatory 72 h', 'Przycisk oddymiania RPO na klatce', 'Klapa dymowa / okno napowietrzające'],
    sections: [
      {
        id: 'A', title: 'A. Dokumentacja i dopuszczenia CNBOP',
        items: [
          { id: 'A1', waga: 'Krytyczna', t: 'Ważne świadectwa dopuszczenia CNBOP oraz DWU (centrala oddymiania, przyciski RPO, klapy, siłowniki)' },
          { id: 'A2', waga: 'Istotna', t: 'Projekt wykonawczy, scenariusz pożarowy i matryca stref oddymiania (klatki, szyby, napowietrzanie)' },
          { id: 'A3', waga: 'Istotna', t: 'Protokoły prób funkcjonalnych, pomiarów linii oraz karta uruchomienia systemu' }
        ]
      },
      {
        id: 'B', title: 'B. Centrala, zasilanie i okablowanie',
        items: [
          { id: 'B1', waga: 'Krytyczna', t: 'Zasilanie 230 V sprzed PWP (dedykowany, opisany i zabezpieczony obwód) + uziemienie szafy' },
          { id: 'B2', waga: 'Krytyczna', t: 'Akumulatory rezerwowe (podtrzymanie 72 h + pełny cykl otwarcia klap, aktualna data produkcji)' },
          { id: 'B3', waga: 'Krytyczna', t: 'Linie siłowników i przycisków przewodami PH90/E90 na trasach E90 + aktywna kontrola ciągłości/zwarcia' },
          { id: 'B4', waga: 'Istotna', t: 'Montaż szafy, opisy kabli i stref, czysty panel (stan dozorowania bez błędów i uszkodzeń)' }
        ]
      },
      {
        id: 'C', title: 'C. Testy funkcjonalne klap, przycisków i SSP',
        items: [
          { id: 'C1', waga: 'Krytyczna', t: 'Ręczne wyzwolenie z przycisku oddymiania RPO – pełne otwarcie klapy dymowej i drzwi/okna napowietrzania' },
          { id: 'C2', waga: 'Drobna', t: 'Działanie funkcji przewietrzania i czujki deszczu/wiatru (priorytet alarmu ppoż. nad czujką pogody!)' },
          { id: 'C3', waga: 'Krytyczna', t: 'Automatyczne wyzwolenie z centrali SSP (lub czujek dymu oddymiania) – test alarmu i sygnalizacja w SSP' },
          { id: 'C4', waga: 'Istotna', t: 'Sygnalizacja optyczna stanu (dozór / alarm / uszkodzenie) na przyciskach RPO i na centrali' },
          { id: 'C5', waga: 'Istotna', t: 'Poprawne skasowanie alarmu i pełne zamknięcie klap / napędów po zakończeniu próby' }
        ]
      }
    ]
  }
];

for (const tpl of RD_TEMPLATES) {
  tpl.allItems = tpl.sections.reduce((acc, s) => acc.concat(s.items.map(p => Object.assign({ secId: s.id, secTitle: s.title }, p))), []);
}

// aliasy wstecznej zgodności z V7
const RD_SECTIONS = RD_TEMPLATES[0].sections;
const RD_ALL_ITEMS = RD_TEMPLATES[0].allItems;

function getRdTemplate(el) {
  const s = String(el || '').trim();
  if (!s) return null;
  return RD_TEMPLATES.find(t => t.element === s || (t.aliases && t.aliases.includes(s))) || null;
}

function hasRdTemplate(it, typ = P && P.type) {
  if (typ !== 'odbior' || !it || !it.f) return null;
  return getRdTemplate(it.f.element);
}

function isRdEnabled(it) {
  const rd = it && it.f && it.f.rd;
  if (!rd || typeof rd !== 'object') return !!(typeof SET !== 'undefined' && SET.defNorm === 'on');
  if (typeof rd.enabled === 'boolean') return rd.enabled;
  return true; // kompatybilność wsteczna z pozycjami V7 bez flagi enabled
}

function isRdItem(it, typ = P && P.type) {
  return !!(hasRdTemplate(it, typ) && isRdEnabled(it));
}

function ensureRd(it, enableFlag) {
  const f = itF(it);
  const tpl = getRdTemplate(f.element) || RD_TEMPLATES[0];
  if (!f.rd || typeof f.rd !== 'object') {
    f.rd = { enabled: enableFlag === true, tplKey: tpl.key, ozn: '', pkt: {}, byTpl: {}, extra: [], photos: [] };
  }
  const rd = f.rd;
  if (typeof rd.enabled !== 'boolean') rd.enabled = true; // istniejący obiekt V7
  if (typeof enableFlag === 'boolean') rd.enabled = enableFlag;
  if (!rd.pkt || typeof rd.pkt !== 'object') rd.pkt = {};
  if (!rd.byTpl || typeof rd.byTpl !== 'object') rd.byTpl = {};
  if (!Array.isArray(rd.extra)) rd.extra = [];
  if (!Array.isArray(rd.photos)) rd.photos = [];
  if (rd.tplKey && rd.tplKey !== tpl.key) {
    rd.byTpl[rd.tplKey] = rd.pkt;
    rd.pkt = (rd.byTpl[tpl.key] && typeof rd.byTpl[tpl.key] === 'object') ? rd.byTpl[tpl.key] : {};
    rd.tplKey = tpl.key;
  } else if (!rd.tplKey) {
    rd.tplKey = tpl.key;
  }
  return rd;
}

function rdHasSavedData(it) {
  const rd = it && it.f && it.f.rd;
  if (!rd) return false;
  if (rd.ozn && rd.ozn.trim()) return true;
  if (Array.isArray(rd.photos) && rd.photos.length) return true;
  if (Array.isArray(rd.extra) && rd.extra.length) return true;
  if (rd.pkt && Object.keys(rd.pkt).some(k => rd.pkt[k] && rd.pkt[k].s)) return true;
  return false;
}

function rdStatusLabel(s) {
  if (s === 'ok') return 'Spełnione';
  if (s === 'nok') return 'Niespełnione';
  if (s === 'nd') return 'Nie dotyczy';
  return 'Nie sprawdzono';
}

function rdStatusColor(s) {
  if (s === 'ok') return ['#2E7D32', '#fff'];
  if (s === 'nok') return ['#C00000', '#fff'];
  if (s === 'nd') return ['#6B7280', '#fff'];
  return ['#E2E8F0', '#475569'];
}

function rdStats(it) {
  const tpl = hasRdTemplate(it, 'odbior') || RD_TEMPLATES[0];
  const rd = (it && it.f && it.f.rd) || null;
  const pkt = (rd && rd.pkt) || {};
  const extra = (rd && Array.isArray(rd.extra)) ? rd.extra : [];
  let ok = 0, nok = 0, nd = 0, unset = 0, crit = 0, ist = 0, dr = 0;
  for (const p of tpl.allItems) {
    const v = pkt[p.id];
    const s = v && v.s ? v.s : '';
    if (s === 'ok') ok++;
    else if (s === 'nok') {
      nok++;
      const w = (v && v.waga) || p.waga;
      if (w === 'Krytyczna') crit++;
      else if (w === 'Istotna') ist++;
      else dr++;
    } else if (s === 'nd') nd++;
    else unset++;
  }
  for (const ex of extra) {
    if (ex.waga === 'Krytyczna') crit++;
    else if (ex.waga === 'Istotna') ist++;
    else dr++;
  }
  const extraNok = extra.length;
  const totalNok = nok + extraNok;
  const verdict = crit > 0 ? 'Nie odebrano' : totalNok > 0 ? 'Odebrano z uwagami' : (ok > 0 && unset === 0 ? 'Odebrano' : '');
  const topWaga = crit > 0 ? 'Krytyczna' : ist > 0 ? 'Istotna' : dr > 0 ? 'Drobna' : '';
  return { total: tpl.allItems.length, ok, nok, nd, unset, extraNok, totalNok, crit, ist, dr, verdict, topWaga };
}

function rdTitle(it) {
  const tpl = hasRdTemplate(it, 'odbior') || RD_TEMPLATES[0];
  const ozn = (it && it.f && it.f.rd && it.f.rd.ozn || '').trim();
  return ozn ? `${tpl.short} ${ozn}` : `${tpl.element} #${num(it && it.nr, 0)}`;
}

function rdSummaryLine(it) {
  const st = rdStats(it);
  const parts = [`${st.ok}/${st.total} spełnione`];
  if (st.totalNok) parts.push(`${st.totalNok} ${st.totalNok === 1 ? 'uwaga' : st.totalNok < 5 ? 'uwagi' : 'uwag'}`);
  if (st.nd) parts.push(`${st.nd} N/D`);
  const phCnt = ((it.f && it.f.rd && it.f.rd.photos) || []).length;
  if (phCnt) parts.push(`${phCnt} zdj.`);
  return parts.join(' · ');
}

function rdBlobIds(it) {
  const out = [];
  const rd = it && it.f && it.f.rd;
  if (!rd) return out;
  const collectPkt = obj => {
    if (!obj || typeof obj !== 'object') return;
    for (const k of Object.keys(obj)) {
      if (obj[k] && obj[k].photo) out.push(obj[k].photo);
      if (obj[k] && obj[k].photoOrig) out.push(obj[k].photoOrig);
    }
  };
  collectPkt(rd.pkt);
  if (rd.byTpl && typeof rd.byTpl === 'object') {
    for (const tk of Object.keys(rd.byTpl)) collectPkt(rd.byTpl[tk]);
  }
  if (Array.isArray(rd.extra)) {
    for (const ex of rd.extra) {
      if (ex && ex.photo) out.push(ex.photo);
      if (ex && ex.photoOrig) out.push(ex.photoOrig);
    }
  }
  if (Array.isArray(rd.photos)) {
    for (const ph of rd.photos) {
      if (ph && ph.photo) out.push(ph.photo);
      if (ph && ph.photoOrig) out.push(ph.photoOrig);
    }
  }
  return [...new Set(out)];
}

// ====================================================================== UI checklisty w karcie pozycji
let rdOpenSec = { A: true, B: false, C: false, D: false };
let rdPhotoTarget = null; // { kind: 'gallery'|'pkt'|'extra', key: string|null }

function syncRdAutoVerdict(it) {
  if (!isRdItem(it)) return;
  const st = rdStats(it);
  if (st.verdict) {
    altRes(it, st.verdict, false);
    if (st.verdict !== 'Odebrano' && st.topWaga) {
      it.kat = st.topWaga;
      document.querySelectorAll('#shKat button').forEach(x => x.classList.toggle('on', x.dataset.k === it.kat));
    }
  }
}

function suggestNextRdOzn(ozn, defPrefix = 'RP-1') {
  const s = String(ozn || '').trim();
  const m = /^(.*?)(\d+)\s*$/.exec(s);
  if (m) return m[1] + (parseInt(m[2], 10) + 1);
  return s ? s + '-2' : defPrefix;
}

async function cloneRdItem(srcIt) {
  if (!isRdItem(srcIt)) return;
  const tpl = hasRdTemplate(srcIt);
  const srcRd = ensureRd(srcIt);
  const nextOzn = await ask('Powiel konfigurację: ' + tpl.short, {
    msg: 'Skopiuję układ karty oraz zaznaczone punkty „Nie dotyczy” (N/D). Oceny OK/NOK i zdjęcia zostaną wyzerowane dla kolejnego urządzenia.',
    value: suggestNextRdOzn(srcRd.ozn, tpl.defPrefix)
  });
  if (!nextOzn) return;
  const nr = ITEMS.reduce((m, i) => Math.max(m, num(i.nr, 0)), 0) + 1;
  const newPkt = {};
  for (const p of tpl.allItems) {
    if (srcRd.pkt[p.id] && srcRd.pkt[p.id].s === 'nd') newPkt[p.id] = { s: 'nd' };
  }
  const nit = {
    id: uid(), projectId: P.id, nr, planId: srcIt.planId || (curPlan ? curPlan.id : null),
    x: clamp01((srcIt.x || 0.5) + 0.03), y: clamp01((srcIt.y || 0.5) + 0.03),
    inst: srcIt.inst || tpl.instDef, kat: '', opis: '',
    photo: null, photoOrig: null, photoThumb: null, photo2: null, photoPo: null, photoPoThumb: null, photoAuto: false,
    origin: undefined, status: '', statusDate: 0, note: '',
    f: { element: tpl.element, wynik: '', rd: { enabled: true, tplKey: tpl.key, ozn: nextOzn.trim(), pkt: newPkt, byTpl: {}, extra: [], photos: [] } },
    created: Date.now(), updated: Date.now()
  };
  ITEMS.push(nit);
  await put('items', nit);
  await touch();
  syncLayoutPlanControls();
  renderPins();
  openItem(nit.id);
  toast(`Utworzono kartę: ${tpl.short} ${nextOzn.trim()} (skopiowano N/D)`, 3000);
}

function pickRdPhoto(target, capture) {
  rdPhotoTarget = target;
  const inp = capture ? $('#fRdCam') : $('#fRdGal');
  if (inp) inp.click();
}

async function handleRdPhotoFile(file) {
  const it = editItem, tgt = rdPhotoTarget;
  rdPhotoTarget = null;
  if (!file || !it || !tgt || !isRdItem(it)) return;
  const tpl = hasRdTemplate(it);
  const rd = ensureRd(it);
  toast('Zapisywanie zdjęcia…', 1500);
  try {
    const { blob } = await shrink(file, SET.px, 0.85);
    const newId = await putBlob(blob);
    if (!ITEMS.includes(it)) { await delBlob(newId); return; }
    if (tgt.kind === 'gallery') {
      const defCap = (tpl && tpl.photoPresets[rd.photos.length]) || ('Zdjęcie ' + (rd.photos.length + 1));
      rd.photos.push({ id: uid(), caption: defCap, photo: newId, photoOrig: null });
    } else if (tgt.kind === 'pkt') {
      const entry = rd.pkt[tgt.key] || (rd.pkt[tgt.key] = { s: 'nok' });
      const old = [entry.photo, entry.photoOrig];
      entry.photo = newId; entry.photoOrig = null;
      for (const o of old) if (o) await delBlob(o);
    } else if (tgt.kind === 'extra') {
      const ex = rd.extra.find(x => x.id === tgt.key);
      if (ex) {
        const old = [ex.photo, ex.photoOrig];
        ex.photo = newId; ex.photoOrig = null;
        for (const o of old) if (o) await delBlob(o);
      } else { await delBlob(newId); return; }
    }
    await saveItem(it);
    if (editItem === it) await renderRdBox(it);
    toast('Zdjęcie zapisane');
  } catch (err) {
    toast('Błąd zapisu zdjęcia: ' + err.message, 4000);
  }
}

if ($('#fRdCam')) $('#fRdCam').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) handleRdPhotoFile(f); };
if ($('#fRdGal')) $('#fRdGal').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) handleRdPhotoFile(f); };

async function renderRdBox(it) {
  const host = $('#rdBox');
  if (!host) return;
  const tpl = hasRdTemplate(it);
  if (!tpl) { host.innerHTML = ''; host.hidden = true; return; }
  host.hidden = false;
  const enabled = isRdEnabled(it);
  const savedHint = (!enabled && rdHasSavedData(it)) ? ' · zapisane punkty zachowane' : '';
  const toggleHtml = `<label class="rd-toggle${enabled ? ' on' : ''}">
    <input type="checkbox" id="rdNormChk" ${enabled ? 'checked' : ''}>
    <span><b>Sprawdzenie wg normy</b> <span class="muted small">(${esc(tpl.norm)} · ${tpl.allItems.length} pkt${savedHint})</span></span>
  </label>`;

  if (!enabled) {
    host.innerHTML = toggleHtml;
    return;
  }

  const rd = ensureRd(it, true);
  const st = rdStats(it);
  const pct = Math.round((st.ok + st.nd) / st.total * 100);

  // zdjęcia ogólne urządzenia
  const galHtml = rd.photos.length
    ? `<div class="rd-gal">${rd.photos.map(ph => `
        <div class="rd-gitem" data-gid="${esc(ph.id)}">
          <div class="rd-gthumb" data-rdview="${esc(ph.photo)}" id="rdth_${esc(ph.id)}">…</div>
          <input class="rd-gcap" data-gcap="${esc(ph.id)}" value="${esc(ph.caption || '')}" placeholder="podpis zdjęcia…">
          <div class="row" style="gap:4px">
            <button class="sm soft grow" data-rddraw-gal="${esc(ph.id)}" title="Zaznacz strzałką/okręgiem">✏️ Zaznacz</button>
            <button class="sm dang" data-gdel="${esc(ph.id)}" title="Usuń zdjęcie">×</button>
          </div>
        </div>`).join('')}</div>`
    : `<p class="muted small" style="margin:6px 0">Dodaj zdjęcia dokumentujące urządzenie (${esc(tpl.photoPresets.slice(0, 3).join(', '))}) — trafią do osobnej karty odbioru w PDF.</p>`;

  // sekcje checklisty
  const secsHtml = tpl.sections.map(sec => {
    let sOk = 0, sNok = 0, sNd = 0;
    for (const p of sec.items) {
      const s = rd.pkt[p.id] && rd.pkt[p.id].s;
      if (s === 'ok') sOk++; else if (s === 'nok') sNok++; else if (s === 'nd') sNd++;
    }
    const open = !!rdOpenSec[sec.id];
    const rowsHtml = open ? sec.items.map(p => {
      const v = rd.pkt[p.id] || {};
      const s = v.s || '';
      const waga = v.waga || p.waga;
      const nokPanel = s === 'nok' ? `
        <div class="rd-nok-box">
          <div class="row" style="gap:5px;margin-bottom:6px">
            ${KATS.map(k => `<button class="sm rd-wbtn ${k === waga ? 'on ' + katCls(k) : 'soft'}" data-pwaga="${esc(p.id)}" data-w="${esc(k)}">${esc(k)}</button>`).join('')}
          </div>
          <textarea class="rd-nopis" data-popis="${esc(p.id)}" placeholder="Opisz niezgodność dla pkt ${esc(p.id)}…">${esc(v.opis || '')}</textarea>
          <div class="row" style="gap:6px;margin-top:6px;align-items:center">
            ${v.photo ? `<div class="rd-pth" data-rdview="${esc(v.photo)}" id="rdpth_${esc(p.id)}"></div>
              <button class="sm soft" data-rddraw-pkt="${esc(p.id)}">✏️ Zaznacz</button>
              <button class="sm dang" data-pdelph="${esc(p.id)}">Usuń</button>`
            : `<button class="sm pri" data-pcam="${esc(p.id)}">📷 Aparat</button>
              <button class="sm soft" data-pgal="${esc(p.id)}">🖼️ Galeria</button>`}
          </div>
        </div>` : '';
      return `<div class="rd-row${s === 'nok' ? ' is-nok' : s === 'ok' ? ' is-ok' : ''}">
        <div class="rd-row-top">
          <div class="rd-ptxt"><b>${esc(p.id)}</b> ${esc(p.t)}</div>
          <div class="rd-st3">
            <button class="${s === 'ok' ? 'on ok' : ''}" data-ps="${esc(p.id)}" data-v="ok">OK</button>
            <button class="${s === 'nok' ? 'on nok' : ''}" data-ps="${esc(p.id)}" data-v="nok">NOK</button>
            <button class="${s === 'nd' ? 'on nd' : ''}" data-ps="${esc(p.id)}" data-v="nd">N/D</button>
          </div>
        </div>
        ${nokPanel}
      </div>`;
    }).join('') : '';
    return `<div class="rd-sec">
      <div class="rd-sec-h" data-sec="${esc(sec.id)}">
        <span class="grow"><b>${esc(sec.title)}</b> <span class="muted small">(${sOk}/${sec.items.length} OK${sNok ? ` · <b style="color:var(--kr)">${sNok} NOK</b>` : ''}${sNd ? ` · ${sNd} N/D` : ''})</span></span>
        <button class="sm soft" data-secok="${esc(sec.id)}" title="Oznacz nieocenione punkty w tej sekcji jako Spełnione">Sekcja OK</button>
        <span class="rd-chev">${open ? '▾' : '▸'}</span>
      </div>
      ${open ? `<div class="rd-sec-b">${rowsHtml}</div>` : ''}
    </div>`;
  }).join('');

  // uwagi spoza listy
  const extraHtml = rd.extra.map((ex, idx) => `
    <div class="rd-nok-box" style="margin-bottom:8px">
      <div class="row" style="gap:5px;margin-bottom:6px;justify-content:space-between">
        <div class="row" style="gap:4px">
          <b class="small">Uwaga #${idx + 1}</b>
          ${KATS.map(k => `<button class="sm rd-wbtn ${k === (ex.waga || 'Istotna') ? 'on ' + katCls(k) : 'soft'}" data-ewaga="${esc(ex.id)}" data-w="${esc(k)}">${esc(k)}</button>`).join('')}
        </div>
        <button class="sm dang" data-edel="${esc(ex.id)}">Usuń</button>
      </div>
      <textarea class="rd-nopis" data-eopis="${esc(ex.id)}" placeholder="Opisz dodatkową uwagę spoza checklisty…">${esc(ex.opis || '')}</textarea>
      <div class="row" style="gap:6px;margin-top:6px;align-items:center">
        ${ex.photo ? `<div class="rd-pth" data-rdview="${esc(ex.photo)}" id="rdeth_${esc(ex.id)}"></div>
          <button class="sm soft" data-rddraw-ex="${esc(ex.id)}">✏️ Zaznacz</button>
          <button class="sm dang" data-edelph="${esc(ex.id)}">Usuń foto</button>`
        : `<button class="sm pri" data-ecam="${esc(ex.id)}">📷 Aparat</button>
          <button class="sm soft" data-egal="${esc(ex.id)}">🖼️ Galeria</button>`}
      </div>
    </div>`).join('');

  host.innerHTML = toggleHtml + `<div class="rd-card">
    <div class="rd-head">
      <div class="row" style="gap:6px;align-items:center;margin-bottom:8px">
        <div class="grow">
          <label for="rdOzn" style="margin:0 0 4px">${esc(tpl.ozLabel)}</label>
          <input id="rdOzn" value="${esc(rd.ozn || '')}" placeholder="${esc(tpl.ozPlaceholder)}">
        </div>
        <button class="sm soft" id="rdClone" style="margin-top:18px" title="Utwórz kolejne urządzenie z tym samym szablonem N/D">Powiel…</button>
      </div>
      <div class="rd-statbar">
        <span><b>Checklista (${esc(tpl.norm)}):</b> ${st.ok}/${st.total} spełnione${st.totalNok ? ` · <b style="color:var(--kr)">${st.totalNok} uwag</b>` : ''}${st.nd ? ` · ${st.nd} N/D` : ''}</span>
        <span class="muted small">${pct}%</span>
      </div>
      <div class="pbar" style="margin:5px 0 8px"><i style="width:${pct}%;background:${st.crit ? '#C00000' : st.totalNok ? '#ED7D31' : '#2E7D32'}"></i></div>
    </div>

    <div class="rd-sub">
      <div class="row" style="justify-content:space-between;align-items:center">
        <b class="small">Zdjęcia urządzenia (${rd.photos.length})</b>
        <div class="row" style="gap:6px">
          <button class="sm pri" id="rdGalCam">📷 Aparat</button>
          <button class="sm soft" id="rdGalPick">🖼️ Galeria</button>
        </div>
      </div>
      ${galHtml}
    </div>

    <div class="rd-secs">${secsHtml}</div>

    <div class="rd-sub" style="margin-top:10px">
      <div class="row" style="justify-content:space-between;align-items:center;margin-bottom:6px">
        <b class="small">Uwagi spoza listy (${rd.extra.length})</b>
        <button class="sm soft" id="rdAddExtra">+ Inna uwaga</button>
      </div>
      ${extraHtml || '<p class="muted small" style="margin:0">Brak dodatkowych uwag spoza standardowej checklisty.</p>'}
    </div>

    <div class="row" style="margin-top:10px">
      <button class="pri sm grow" id="rdPdfOne">📄 Mini-raport PDF: ${esc(tpl.short)}</button>
    </div>
  </div>`;

  // asynchroniczne doładowanie miniaturek zdjęć
  for (const ph of rd.photos) {
    blobUrl(ph.photo).then(u => { const el = $('#rdth_' + ph.id); if (el && u) { el.style.backgroundImage = `url('${u}')`; el.textContent = ''; } });
  }
  for (const p of tpl.allItems) {
    const v = rd.pkt[p.id];
    if (v && v.s === 'nok' && v.photo) {
      blobUrl(v.photo).then(u => { const el = $('#rdpth_' + p.id); if (el && u) el.style.backgroundImage = `url('${u}')`; });
    }
  }
  for (const ex of rd.extra) {
    if (ex.photo) {
      blobUrl(ex.photo).then(u => { const el = $('#rdeth_' + ex.id); if (el && u) el.style.backgroundImage = `url('${u}')`; });
    }
  }
}

// delegacja zdarzeń dla #rdBox (podpinana raz przy starcie)
function initRdEvents() {
  const host = $('#rdBox');
  if (!host || host.dataset.bound) return;
  host.dataset.bound = '1';

  host.addEventListener('change', async e => {
    if (e.target.id !== 'rdNormChk') return;
    const it = editItem; if (!it || !hasRdTemplate(it)) return;
    const on = !!e.target.checked;
    ensureRd(it, on);
    if (on) {
      rdOpenSec = { A: true, B: false, C: false, D: false };
      syncRdAutoVerdict(it);
    }
    await saveItem(it);
    if (typeof setAltTitle === 'function') setAltTitle(it);
    await renderRdBox(it);
    if (typeof renderList === 'function') renderList();
    if (typeof renderPins === 'function') renderPins();
  });

  host.addEventListener('input', e => {
    const it = editItem; if (!it || !isRdItem(it)) return;
    const rd = ensureRd(it);
    if (e.target.id === 'rdOzn') { rd.ozn = e.target.value; scheduleSave(it); return; }
    if (e.target.dataset.gcap) {
      const ph = rd.photos.find(x => x.id === e.target.dataset.gcap);
      if (ph) { ph.caption = e.target.value; scheduleSave(it); }
      return;
    }
    if (e.target.dataset.popis) {
      const p = rd.pkt[e.target.dataset.popis] || (rd.pkt[e.target.dataset.popis] = { s: 'nok' });
      p.opis = e.target.value; scheduleSave(it); return;
    }
    if (e.target.dataset.eopis) {
      const ex = rd.extra.find(x => x.id === e.target.dataset.eopis);
      if (ex) { ex.opis = e.target.value; scheduleSave(it); }
    }
  });

  host.addEventListener('click', async e => {
    const it = editItem; if (!it || !isRdItem(it)) return;
    const tpl = hasRdTemplate(it);
    const rd = ensureRd(it);

    // podgląd zdjęcia
    const vw = e.target.closest('[data-rdview]');
    if (vw) { viewBlob(vw.dataset.rdview); return; }

    // przycisk „Sekcja OK”
    const secOk = e.target.closest('[data-secok]');
    if (secOk) {
      e.stopPropagation();
      const sec = tpl.sections.find(s => s.id === secOk.dataset.secok);
      if (sec) {
        for (const p of sec.items) {
          if (!rd.pkt[p.id] || !rd.pkt[p.id].s) rd.pkt[p.id] = { s: 'ok' };
        }
        syncRdAutoVerdict(it);
        await saveItem(it);
        await renderRdBox(it);
        toast(`Sekcja ${sec.id}: nieocenione punkty → Spełnione`);
      }
      return;
    }

    // rozwijanie / zwijanie sekcji
    const secH = e.target.closest('[data-sec]');
    if (secH) {
      const sid = secH.dataset.sec;
      rdOpenSec[sid] = !rdOpenSec[sid];
      await renderRdBox(it);
      return;
    }

    // wybór stanu punktu (OK / NOK / N/D)
    const ps = e.target.closest('[data-ps]');
    if (ps) {
      const pid = ps.dataset.ps, val = ps.dataset.v;
      const cur = rd.pkt[pid] || {};
      if (cur.s === val) {
        cur.s = '';
      } else {
        cur.s = val;
        if (val === 'nok' && !cur.waga) {
          const meta = tpl.allItems.find(x => x.id === pid);
          cur.waga = (meta && meta.waga) || 'Istotna';
        }
      }
      rd.pkt[pid] = cur;
      syncRdAutoVerdict(it);
      await saveItem(it);
      await renderRdBox(it);
      return;
    }

    // waga punktu NOK
    const pw = e.target.closest('[data-pwaga]');
    if (pw) {
      const pid = pw.dataset.pwaga;
      const cur = rd.pkt[pid] || (rd.pkt[pid] = { s: 'nok' });
      cur.waga = pw.dataset.w;
      syncRdAutoVerdict(it);
      await saveItem(it);
      await renderRdBox(it);
      return;
    }

    // zdjęcia przy punkcie NOK
    const pcam = e.target.closest('[data-pcam]');
    if (pcam) { pickRdPhoto({ kind: 'pkt', key: pcam.dataset.pcam }, true); return; }
    const pgal = e.target.closest('[data-pgal]');
    if (pgal) { pickRdPhoto({ kind: 'pkt', key: pgal.dataset.pgal }, false); return; }
    const pdelph = e.target.closest('[data-pdelph]');
    if (pdelph) {
      const cur = rd.pkt[pdelph.dataset.pdelph];
      if (cur) { const old = [cur.photo, cur.photoOrig]; cur.photo = null; cur.photoOrig = null; await saveItem(it); for (const o of old) if (o) await delBlob(o); await renderRdBox(it); }
      return;
    }

    // rysowanie strzałek / okręgów na zdjęciach urządzenia
    const drGal = e.target.closest('[data-rddraw-gal]');
    if (drGal && typeof openDrawBlob === 'function') {
      const ph = rd.photos.find(x => x.id === drGal.dataset.rddrawGal);
      if (ph && ph.photo) openDrawBlob(ph.photo, async newId => { if (!ph.photoOrig) ph.photoOrig = ph.photo; else await delBlob(ph.photo); ph.photo = newId; await saveItem(it); await renderRdBox(it); });
      return;
    }
    const drPkt = e.target.closest('[data-rddraw-pkt]');
    if (drPkt && typeof openDrawBlob === 'function') {
      const cur = rd.pkt[drPkt.dataset.rddrawPkt];
      if (cur && cur.photo) openDrawBlob(cur.photo, async newId => { if (!cur.photoOrig) cur.photoOrig = cur.photo; else await delBlob(cur.photo); cur.photo = newId; await saveItem(it); await renderRdBox(it); });
      return;
    }
    const drEx = e.target.closest('[data-rddraw-ex]');
    if (drEx && typeof openDrawBlob === 'function') {
      const ex = rd.extra.find(x => x.id === drEx.dataset.rddrawEx);
      if (ex && ex.photo) openDrawBlob(ex.photo, async newId => { if (!ex.photoOrig) ex.photoOrig = ex.photo; else await delBlob(ex.photo); ex.photo = newId; await saveItem(it); await renderRdBox(it); });
      return;
    }

    // galeria ogólna urządzenia
    if (e.target.closest('#rdGalCam')) { pickRdPhoto({ kind: 'gallery', key: null }, true); return; }
    if (e.target.closest('#rdGalPick')) { pickRdPhoto({ kind: 'gallery', key: null }, false); return; }
    const gdel = e.target.closest('[data-gdel]');
    if (gdel) {
      const idx = rd.photos.findIndex(x => x.id === gdel.dataset.gdel);
      if (idx >= 0) {
        const [rm] = rd.photos.splice(idx, 1);
        await saveItem(it);
        if (rm.photo) await delBlob(rm.photo);
        if (rm.photoOrig) await delBlob(rm.photoOrig);
        await renderRdBox(it);
      }
      return;
    }

    // uwagi spoza listy
    if (e.target.closest('#rdAddExtra')) {
      rd.extra.push({ id: uid(), waga: 'Istotna', opis: '', photo: null, photoOrig: null });
      syncRdAutoVerdict(it);
      await saveItem(it);
      await renderRdBox(it);
      return;
    }
    const ew = e.target.closest('[data-ewaga]');
    if (ew) {
      const ex = rd.extra.find(x => x.id === ew.dataset.ewaga);
      if (ex) { ex.waga = ew.dataset.w; syncRdAutoVerdict(it); await saveItem(it); await renderRdBox(it); }
      return;
    }
    const edel = e.target.closest('[data-edel]');
    if (edel) {
      const idx = rd.extra.findIndex(x => x.id === edel.dataset.edel);
      if (idx >= 0) {
        const [rm] = rd.extra.splice(idx, 1);
        syncRdAutoVerdict(it);
        await saveItem(it);
        if (rm.photo) await delBlob(rm.photo);
        if (rm.photoOrig) await delBlob(rm.photoOrig);
        await renderRdBox(it);
      }
      return;
    }
    const ecam = e.target.closest('[data-ecam]');
    if (ecam) { pickRdPhoto({ kind: 'extra', key: ecam.dataset.ecam }, true); return; }
    const egal = e.target.closest('[data-egal]');
    if (egal) { pickRdPhoto({ kind: 'extra', key: egal.dataset.egal }, false); return; }
    const edelph = e.target.closest('[data-edelph]');
    if (edelph) {
      const ex = rd.extra.find(x => x.id === edelph.dataset.edelph);
      if (ex) { const old = [ex.photo, ex.photoOrig]; ex.photo = null; ex.photoOrig = null; await saveItem(it); for (const o of old) if (o) await delBlob(o); await renderRdBox(it); }
      return;
    }

    // klonowanie konfiguracji urządzenia
    if (e.target.closest('#rdClone')) { await cloneRdItem(it); return; }

    // osobny mini-raport PDF tylko dla tego urządzenia
    if (e.target.closest('#rdPdfOne')) {
      await saveItem(it);
      await makeSwitchboardsPdf([it]);
    }
  });
}

if (typeof document !== 'undefined') initRdEvents();
