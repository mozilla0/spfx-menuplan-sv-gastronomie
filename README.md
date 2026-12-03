# Menüplan SV Gastronomie – SPFx-Webpart

Ein SharePoint-Online-Webpart, das die Menüpläne eines SV-Restaurants von
[sv-gastronomie.ch](https://sv-gastronomie.ch) anzeigt, und zwar immer für **diese und nächste
Woche** (nächste Woche nur, wenn sie schon veröffentlicht ist).

Standard und Testfall: **Le KLU im KSVE in Emmenbrücke**, Menükarte «Mittagsmenü»
([Website](https://sv-gastronomie.ch/menu/KVSE,%20Le%20KLU,%20Emmenbr%C3%BCcke/Mittagsmen%C3%BC)).

> ⚠️ **Inoffizielle Schnittstelle.** sv-gastronomie.ch hat keine dokumentierte API. Der Proxy
> lädt die Daten auf dem gleichen Weg wie die Website (qnips-Backend und Firebase/Firestore).
> Ändert der Anbieter das, kann der Proxy ohne Vorwarnung ausfallen. Vor dem produktiven
> Einsatz die Nutzung mit SV Group bzw. dem Betrieb abklären.

## Aufbau

```
SharePoint-Seite
  └─ SPFx-Webpart (webpart/)            AadHttpClient, Entra-ID-Token
       └─ Azure Function (proxy/)       GET /api/menuplan?store=…&menu=…
            ├─ qnips-API                NewIdentity / FirebaseInfo → Firebase-Custom-Token
            ├─ Firebase Auth            signInWithCustomToken → ID-Token
            └─ Firestore (REST)         {Env}/de-CH/StoreMetas, …/Menus/{Id}/Years/{J}/Weeks/{KW}/Days
```

Der Proxy ist nötig, weil der Browser die qnips-API von einer SharePoint-Seite aus nicht direkt
aufrufen kann (CORS). Ausserdem bleiben so alle Schlüssel aus dem Client heraus.
Ergebnisse werden 30 Minuten zwischengespeichert, im Browser zusätzlich 15 Minuten im
`sessionStorage`.

| Ordner     | Inhalt                                                                           |
|------------|----------------------------------------------------------------------------------|
| `webpart/` | SPFx 1.24.2 (Heft-Build), React 18, Fluent UI 8                                  |
| `proxy/`   | Azure Functions v4 (Node 22, TypeScript), ohne Laufzeitabhängigkeiten ausser `@azure/functions` |

## Webpart

- Register **Diese Woche (KW xx)** und **Nächste Woche (KW yy)**
- Pro Tag eine Karte mit Menüs, Beschreibung, Labels (z. B. Vegi/Vegan) und Preisen
- Der heutige Tag ist hervorgehoben, vergangene Tage lassen sich ausblenden
- Folgt dem Seitenthema (auch dunkle Abschnitte), Texte auf Deutsch (CH) und Englisch
- **Demo-Modus** mit Beispieldaten: funktioniert sofort ohne Proxy

### Eigenschaften

| Eigenschaft          | Standard                    | Beschreibung                                            |
|----------------------|-----------------------------|---------------------------------------------------------|
| Titel                | `Menüplan`                  |                                                         |
| Datenquelle          | `Demo`                      | `Demo` oder `Azure Function (Proxy)`                    |
| Restaurant           | `KVSE, Le KLU, Emmenbrücke` | wie im ersten Teil der URL auf sv-gastronomie.ch        |
| Menükarte            | `Mittagsmenü`               | wie im zweiten Teil der URL                             |
| Sprache              | `de-CH`                     |                                                         |
| Proxy-URL            | –                           | `https://<functionapp>.azurewebsites.net/api/menuplan`  |
| App-ID-URI           | –                           | `api://<client-id>` der Proxy-App-Registrierung         |
| Preise anzeigen      | ein                         |                                                         |
| Vergangene Tage ausblenden | aus                   |                                                         |

### Build

```bash
cd webpart
nvm use 22          # SPFx 1.24 braucht Node 22.14+ (oder 24/26)
npm install
npm run build       # → sharepoint/solution/spfx-menuplan-sv-gastronomie.sppkg
npm start           # lokaler Test in der gehosteten Workbench (serve.json anpassen)
```

## Proxy (Azure Function)

### App Settings

| Setting               | Pflicht | Standard                                  | Beschreibung |
|-----------------------|---------|-------------------------------------------|--------------|
| `QNIPS_AUTH_HEADER`   | ja¹     | –                                         | Authorization-Header des Requests `NewIdentity` (siehe unten) |
| `FIREBASE_API_KEY`    | ja      | –                                         | Öffentlicher Firebase-Web-Key der Website (siehe unten) |
| `QNIPS_API_KEY`       | nein    | –                                         | Fester ApiKey einer bestehenden Identität. Verhindert, dass bei jedem Kaltstart eine neue anonyme Identität entsteht |
| `QNIPS_API_BASE`      | nein    | `https://apps-live-eu.qnips.com/cons/api` |              |
| `QNIPS_BRAND`         | nein    | `svgroupch`                               |              |
| `FIREBASE_PROJECT_ID` | nein    | `qnips-sv-group-ch`                       |              |
| `FIRESTORE_DATABASE`  | nein    | `(default)`                               |              |
| `CACHE_MINUTES`       | nein    | `30`                                      |              |
| `ALLOW_DEBUG`         | nein    | `false`                                   | `true` aktiviert die Diagnose-Parameter (nur zum Einrichten) |

¹ Nicht nötig, wenn `QNIPS_API_KEY` gesetzt ist.

**Werte ermitteln:** [sv-gastronomie.ch](https://sv-gastronomie.ch) in einem privaten Fenster
öffnen, DevTools → Netzwerk, die Menüseite laden:

- `QNIPS_AUTH_HEADER`: Request **NewIdentity** → Request-Header `Authorization`
- `FIREBASE_API_KEY`: Request **accounts:signInWithCustomToken** → Query-Parameter `key`

### Lokal starten

```bash
cd proxy
cp local.settings.sample.json local.settings.json   # Werte eintragen, ALLOW_DEBUG=true
npm install
npm test            # Unit-Tests (ohne Netzwerk)
npm start           # benötigt Azure Functions Core Tools v4
```

Prüfen:

```
http://localhost:7071/api/menuplan?store=KVSE,%20Le%20KLU,%20Emmenbr%C3%BCcke&menu=Mittagsmen%C3%BC&debug=resolve
http://localhost:7071/api/menuplan?store=KVSE,%20Le%20KLU,%20Emmenbr%C3%BCcke&menu=Mittagsmen%C3%BC&debug=raw
http://localhost:7071/api/menuplan?store=KVSE,%20Le%20KLU,%20Emmenbr%C3%BCcke&menu=Mittagsmen%C3%BC
```

- `debug=resolve` zeigt die gefundene MenuCard-ID. Wird das Restaurant nicht gefunden, kommt
  eine Liste der verfügbaren Namen zurück.
- `debug=raw` liefert die Rohdokumente der aktuellen Woche. Sind dort Felder anders benannt als
  erwartet, die Zuordnung in `proxy/src/lib/normalize.ts` anpassen (Feldnamen stehen oben im
  Kommentar).
- Mit `menuId=<ID>` lässt sich die Namenssuche überspringen.

### Deployment in Azure

1. **Function App** erstellen: Linux, Node.js 22, Flex Consumption oder Consumption.
2. **App Settings** wie oben eintragen. `ALLOW_DEBUG` nach dem Einrichten wieder auf `false` setzen.
3. Code deployen: `npm run build && func azure functionapp publish <functionapp>`.
4. **Authentifizierung** (Function App → Authentication → Identitätsanbieter hinzufügen → Microsoft):
   - neue App-Registrierung, z. B. **«SV Menuplan Proxy»**, nur eigener Tenant
   - «Nicht authentifizierte Anforderungen»: *HTTP 401*
   - in der App-Registrierung unter *Expose an API* die App-ID-URI (`api://<client-id>`) und den
     Scope `user_impersonation` prüfen
   - unter *Authentication → Allowed token audiences* die App-ID-URI ergänzen
5. **CORS** (Function App → CORS): `https://<tenant>.sharepoint.com` eintragen.

## Webpart bereitstellen

```powershell
Connect-PnPOnline -Url https://<tenant>-admin.sharepoint.com -Interactive -ClientId <deine-PnP-App>
Add-PnPApp -Path ./webpart/sharepoint/solution/spfx-menuplan-sv-gastronomie.sppkg -Scope Tenant -Publish -Overwrite

# API-Berechtigung «SV Menuplan Proxy / user_impersonation» genehmigen
Get-PnPTenantServicePrincipalPermissionRequests
Approve-PnPTenantServicePrincipalPermissionRequest -RequestId <id>
```

Danach das Webpart auf einer Seite hinzufügen und unter **Datenquelle** «Azure Function (Proxy)»
wählen. Proxy-URL und App-ID-URI eintragen.

> Heisst die App-Registrierung anders als «SV Menuplan Proxy», muss `resource` in
> `webpart/config/package-solution.json` angepasst werden. Danach die Version erhöhen und neu bauen.

## Bekannte Grenzen

- Die Datenstruktur ist aus dem öffentlichen JavaScript der Website abgeleitet und noch nicht
  gegen echte Daten getestet. Bitte beim ersten Einrichten `debug=raw` prüfen.
- Pro Kaltstart der Function entsteht eine neue anonyme qnips-Identität, ausser `QNIPS_API_KEY`
  ist gesetzt. Der Key steht nach dem ersten Lauf nicht im Log; am einfachsten nimmst du ihn aus
  der Antwort von `NewIdentity` in den DevTools (Feld `ApiKey`).
- Allergene, Nährwerte und Bilder werden nicht angezeigt.
