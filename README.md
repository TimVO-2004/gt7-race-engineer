# GT7 Race Engineer

[Open het Engineer-dashboard](https://timvo-2004.github.io/gt7-race-engineer/) in een browser. Gebruik je eigen Engineer-account en de hoofdlettergevoelige sessienaam van de Driver. Er is geen installatie nodig.

## Projectstatus · 21 december 2026

- De visueel en functioneel goedgekeurde Pitwall-interface is opgenomen in `main`. De branch `feature/figma-redesign` blijft beschikbaar.
- De projectbeheerder heeft alle zeven handmatige Firebase-tests met echte Driver- en Engineer-accounts als geslaagd bevestigd.
- De echte PS5-telemetrie en de internationale verbinding zijn nog niet getest. De oude relay blijft beschikbaar tot beide tests zijn bevestigd en verwijdering expliciet is goedgekeurd.
- GitHub Actions publiceert alleen het Engineer-dashboard. De [workflowgeschiedenis](https://github.com/TimVO-2004/gt7-race-engineer/actions/workflows/pages.yml) toont de status per versie.

## Pitwall lokaal starten

Gebruik Node.js 24 en npm. Open een terminal in de projectmap. Op Windows kun je bij een PowerShell-scriptfout `npm.cmd` gebruiken.

1. Gebruik `main`. Voer bij een nieuwe checkout één keer `npm ci` uit en vul voor online delen de clientconfiguratie in zoals hieronder beschreven.
2. Start de Driver met `npm start`. Kies Start Simulation of Connect PS5. In Session sharing meld je je aan als Driver. Het sluiten van het venster met het kruisje laat de sessie actief. Kies Stop Firebase sharing om te stoppen.
3. Start in de tweede terminal `npm run dev:web`. Open de lokale URL van Vite. Meld je met een toegewezen Engineer-account en dezelfde hoofdlettergevoelige sessienaam aan. Deze lokale build gebruikt het ingestelde Firebase-project. Gebruik voor een geïsoleerde proef een afzonderlijke toegewezen testsessie.
4. Via Settings sla je het lokale PS5-adres, de frequentie, de strategieparameters en de snelheidsweergave op. De eenheid geldt alleen voor het lokale beeld en wordt in de renderer bewaard. De historische races en de overige instellingen blijven in de Electron-gebruikersmap.
5. Strategy en Coaching tonen extra analyses. Een afgeronde simulatie verschijnt in Race History. Zoek op datum, bron, ID of beste tijd. De oude relaybediening staat ingeklapt onderaan het Driver-dashboard.

De vier kanalen van Telemetry Trace gebruiken maximaal 600 meetpunten over 30 seconden. De 16 segmenten tonen het toerental relatief aan de gemeten piek in dat venster. Ze geven geen schakeladvies. Zonder betrouwbare gegevens ontbreken de baan, auto, vlag en positiekaart. De lopende en gemiddelde rondetijd zijn alleen beschikbaar in de lokale simulatie. De webapp berekent eigen meldingen uit ontvangen metingen. Driver-coaching en racegeschiedenis blijven lokaal.

De gedeelde React-panelen staan in `src/pitwall/`. Tailwind 4 verwerkt het tokensysteem van `src/App.css` bij het bouwen. Inter en JetBrains Mono worden lokaal gebundeld met hun licenties in `public/font-licenses.txt`. De map `figma-reference/` is alleen een lokale ontwerpbron.

De Driver ontvangt PS5-telemetrie via UDP in Electron of draait de lokale simulatie. Na expliciet inschakelen stuurt de renderer de actuele meting naar Firebase Realtime Database. Engineers volgen dezelfde sessie in hun browser via GitHub Pages. De Driver heeft voor lokaal rijden geen Firebase of internet nodig.

Voor de PS5-test vervang je in Settings het ongeldige standaardadres door het lokale IPv4-adres van de console. Gebruik hetzelfde netwerk als de Driver. Laat de relay uit voor Firebase en gebruik nooit Firebase-wachtwoorden in de relay.

## Firebase op Spark

1. Open [Firebase Console](https://console.firebase.google.com/), maak een project op Spark en laat facturering uit. Analytics is niet nodig. Registreer via Projectinstellingen een webapp. Gebruik dezelfde appconfiguratie voor beide builds.
2. Open Build → Authentication → Sign-in method. Schakel Email/Password in. Maak bij Users één Driver en vier afzonderlijke Engineers aan. Gebruik unieke wachtwoorden en deel die alleen privé. Noteer de UID van ieder account. Controleer onder Settings → Authorized domains je Pages-host en localhost voor ontwikkeling. Zie [Firebase Auth](https://firebase.google.com/docs/auth/web/password-auth).
3. Open Build → Realtime Database → Create database. Kies een regio nabij de deelnemers en start in vergrendelde modus. Kopieer de exacte HTTPS-database-URL, inclusief regio. Plak de inhoud van [database.rules.json](database.rules.json) in Rules en klik Publish. Gebruik hiervoor een eigen lege database om bestaande regels ongemoeid te laten.
4. Maak in Data handmatig de onderstaande structuur onder access. Vervang de voorbeeldnamen door de echte UID's. driver bevat één tekenreeks. Iedere Engineer-UID is een sleutel met de booleaanse waarde true. Importeer geen JSON over bestaande data heen.

```json
{
  "access": {
    "race01": {
      "driver": "DRIVER_UID",
      "engineers": {
        "ENGINEER_UID_1": true,
        "ENGINEER_UID_2": true,
        "ENGINEER_UID_3": true,
        "ENGINEER_UID_4": true
      }
    }
  }
}
```

5. Gebruik per wedstrijd een nieuwe sessienaam van 1–48 letters, cijfers, underscores of koppeltekens. De sessienaam is geen geheim. Alleen de beheerder wijzigt de rechten via de console. Een ingelogd account zonder toewijzing heeft geen toegang. Verwijder na afloop de betreffende access-tak en desgewenst de laatste meting onder live. Trek bij misbruik ook het account in. Gebruik één actieve Driver per sessie.
6. Kopieer .env.example naar .env.local in de projectroot. Vul apiKey, projectId, databaseURL en appId uit de webappconfiguratie in bij de overeenkomstige VITE_FIREBASE-variabelen. Herstart Vite of bouw opnieuw. Deze clientwaarden zijn zichtbaar in de bundel. Bewaar wachtwoorden, admin-sleutels, tokens, gebruikerslijsten en lokale adressen buiten Git en buiten VITE-variabelen.
7. Start Electron opnieuw. Vul in Session sharing je account en race01 in en klik Start Firebase sharing. Start de simulatie of verbind de PS5. Stop Firebase sharing sluit alleen de cloudverbinding. Sluit de app ook bij het wisselen van gebruiker.
8. Start `npm run dev:web` en open de getoonde localhost-URL. Log in als Engineer met dezelfde sessienaam. Test ook een verkeerd account, een andere sessie en meerdere browsers. Leave session stopt de listener. Een paginavernieuwing vereist opnieuw inloggen.

## Interpretatie en kosten

Alleen de laatste meting staat onder live/<sessie>. De compacte velden zijn t (tijd in ms met servercorrectie), s (simulatie), v (km/h), r (RPM), g (versnelling), f/c (liters en capaciteit), a/b (gas en rem in procenten), l/n (ronde en totaal), p/h (laatste en beste tijd in ms). Niet-beschikbare tijden verschijnen als streepjes. De browser markeert gegevens ouder dan drie seconden als verouderd en verbergt ze. De SDK herstelt netwerkverbindingen. Na geweigerde toegang of een schrijffout moet je opnieuw inloggen.

De webstrategie schat verbruik tussen twee opeenvolgende rondewissels met maximaal tien recente metingen. Bij tanken, bronwissel of onderbreking begint de meting opnieuw. De lopende ronde telt volledig mee. De pitstopberekening gebruikt lokale standaardwaarden van één reserveronde, 25 seconden pitverlies en 2,5 L/s. De meldingen zijn lokale schattingen. De Driver-instellingen en lokale racegeschiedenis worden niet gedeeld.

Volgens [Firebase-prijzen](https://firebase.google.com/pricing) heeft Spark voor Realtime Database 100 gelijktijdige verbindingen, 1 GB opslag en 10 GB download per maand. Eén Driver en vier Engineers gebruiken normaal vijf verbindingen. Bij 100 ms en bijvoorbeeld 150 bytes per bericht ontvangen vier Engineers samen ongeveer 21,6 MB per uur aan payload. Protocolverkeer, versleuteling, nieuwe verbindingen en andere projecten binnen dezelfde quota kunnen het verbruik verhogen. Controleer Realtime Database → Usage en de projectquota na een proefrit. Verhoog bij hoog verbruik het interval in Settings (50–1000 ms, standaard 100). Er is geen garantie dat gratis quota toereikend blijven.

De [regels](https://firebase.google.com/docs/database/security/rules-conditions) controleren rollen, velden, bereik en tijd. De Driver mag alleen de eigen toewijzing lezen en het actuele bericht schrijven. De Engineer leest alleen toegewezen live-data. De regels kunnen de herkomst van een meting bij een gemanipuleerde Driver niet bewijzen. Ook zijn ze geen harde limiet op netwerkverbruik of aanmeldpogingen. Er draaien geen Cloud Functions.

## GitHub Pages

Gebruik de projectmap met package.json als root van de GitHub-repository. Controleer vóór pushen welke bestanden worden toegevoegd. Laat .env.local, .tools, builds en gebruikersgegevens buiten Git.

1. Kies Settings → Pages → Source → GitHub Actions.
2. Maak bij Settings → Secrets and variables → Actions → Variables de vier openbare variabelen uit .env.example aan. Gebruik de waarden zonder omringende aanhalingstekens.
3. Zet uitsluitend bij toestemming voor publicatie ENABLE_PAGES op true. Start Engineer Pages onder Actions of push daarna naar main. De workflow publiceert alleen dist-web. Zie [GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages).
4. Open de URL uit de deployment. De webapp heeft één ingang en relatieve assets, ook onder een repositorysubpad. Er zijn geen serverrewrites nodig. Zet ENABLE_PAGES uit om volgende deployments te blokkeren. Een bestaande site blijft dan online.

## Structuur en controles

- Electron/ bevat het hoofdproces, IPC, preload, opslag en UDP-decoder.
- src/App.tsx beheert de lokale schermen. src/components, src/engineer, src/simulation en src/types bevatten de bijbehorende componenten, coaching, simulatie en types.
- src/cloud bevat het berichtformaat, sessiebeheer en aanmeldformulier. web/ bevat het afzonderlijke browserdashboard.
- `npm run lint`, `npx tsc -b` en `npm test` controleren code, simulatie, decoder en opslag met tijdelijke testdata.
- `npm run build` bouwt de renderer. `npm run package` maakt de Electron-app in out/. `npm run build:web` maakt dist-web/.
- Start met Java 21 en Firebase CLI in een aparte terminal `firebase emulators:start --only database --project demo-gt7`. Voer daarna `npm run test:rules` uit. Deze test vervangt alleen lokale demodata op 127.0.0.1:9000 en gebruikt nagebootste UID's. Verwachte geweigerde verzoeken geven waarschuwingen. Test echte e-mailaanmelding apart.

## Problemen oplossen

- Firebase unavailable betekent dat een clientwaarde ontbreekt tijdens de build. Controleer .env.local en herbouw.
- Bij een toegangsprobleem controleer je de database-URL, de gepubliceerde regels, de sessienaam, de systeemklok en de exacte UID's. Gebruik afzonderlijke accounts voor Driver en Engineer.
- Bij ontbrekende metingen controleer je eerst het lokale dashboard, daarna de publicatiestatus, het netwerk en de quota. Gebruik bij een stilstaande PS5-verbinding de simulatie om de cloudroute apart te testen.
- Bij een lege Pages-site controleer je de workflow, de Pages-bron en het pad naar dist-web. Open de site via HTTPS.

## Engineer via internet

Open [GT7 Race Engineer](https://timvo-2004.github.io/gt7-race-engineer/) in een actuele browser. Er is geen installatie nodig. Gebruik je eigen Engineer-account en de sessienaam van de Driver. Klik op Join session. Controleer de bron (Simulation of GT7) en de laatste snelheid. Kies Leave session op een gedeeld apparaat. De site is openbaar, de metingen vereisen een sessietoewijzing.

De huidige e-mailaanmelding gebruikt signInWithEmailAndPassword met geheugenopslag. Voor deze directe aanmelding is geen OAuth-redirect nodig. Controleer bij uitbreiding met redirects of e-maillinks Authentication → Settings → Authorized domains en voeg zo nodig alleen timvo-2004.github.io toe, zonder pad. Behoud localhost voor ontwikkeling.

Bouw voor de Driver na configuratie met npm run package en start de toepassing in out/. Het Windows-pakket is voor lokaal gebruik. Publiceer alleen de webbuild. De renderer staat inline stijlen voor de grafieken toe. Vite krijgt tijdens ontwikkeling een hash voor de React-code en lokale WebSockets. Controleer bij verbindingsproblemen de CSP-meldingen, vooral als je een andere databaseregio gebruikt.

## Praktijkcontroles na een release

1. Laat een toegewezen Engineer inloggen op de website. Start in Electron de simulatie en Firebase sharing. Vergelijk snelheid, versnelling, brandstof en rondetijden na twee rondewissels.
2. Herhaal met meerdere afzonderlijke Engineer-accounts tegelijk. Controleer ook dat een account zonder rechten geen metingen ontvangt.
3. Pauzeer de bron langer dan drie seconden met sharing actief. Controleer dat oude meetwaarden verdwijnen. Hervat en onderbreek daarna kort het netwerk van een Engineer. Controleer of actuele waarden terugkomen zonder dubbele updates.
4. Herhaal via een mobiele hotspot en vervolgens met een Engineer in een ander land. Noteer vertraging, onderbrekingen en het verschil in Usage voor en na een rit van bekende duur.
5. Test later de fysieke PS5 op hetzelfde netwerk als de Driver. Controleer UDP, rondetijden en brandstof tegen het spel en de externe browser. Simulatie en emulatortests vervangen deze controle niet.

## Uitfasering van de lokale relay

Wacht op expliciete bevestiging van zowel de PS5-test als de internationale test én op toestemming voor verwijdering. Werk daarna in een aparte branch.

1. Verwijder in src/App.tsx de relay-URL, beide codevelden, Remote Sharing, de oude Engineer-modus, bijbehorende status, effecten en bronkeuze. Behoud lokale GT7, simulatie en Firebase Sharing. Controleer gedeelde stijlen in src/App.css en verwijder alleen exclusieve selectors.
2. Verwijder in Electron/preload.cjs en src/types/electron.d.ts de bijbehorende bridge en typen. Verwijder in Electron/main.cjs remote:start, remote:stop, remote:status en engineer:connect, disconnect, get-status, status en telemetry met hun handlers, socketbeheer, timers, doorsturen, afsluitcode en trycloudflare.com-validatie. Behoud gt7, settings en race-history.
3. Verwijder relay-server/server.cjs en relay-server/test-telemetry.cjs. Stop eventuele externe Quick Tunnels. Verwijder de directe ws-dependency met npm uninstall ws en controleer het lockbestand. Indirect gebruik door Firebase of Vite mag blijven.
4. Zoek opnieuw op relay, trycloudflare, remote: en engineer: in bron, tests en documentatie. Werk deze README bij. Herhaal lint, TypeScript, unit- en Rules-tests, beide builds, packaging en de acceptatietest voordat je samenvoegt.
