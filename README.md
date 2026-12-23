# whats-around-me-data

Gli importatori di **What's around me?**: ogni giorno leggono le fonti di eventi e mandano gli eventi all'app, che li
scrive nel suo database (D1). Le ricerche dell'app leggono solo da lì. Architettura e decisioni:
`apps/whats-around-me/docs/event-import.md` nel repository app-factory (ADR 0008).

## Come funziona

Un Worker Cloudflare senza indirizzo web (`src/worker.ts`):

| Quando | Cosa succede |
|---|---|
| 03:00 UTC (Cron Trigger) | mette nella coda Cloudflare `event-import` un messaggio per fonte: `{"source": "emilia-romagna-tourism"}` |
| appena arriva un messaggio | `ImportQueueConsumer` esegue quella fonte: legge l'API, manda gli eventi all'app con il service binding `APP` (`EventImport.save`). L'app scrive solo gli eventi nuovi o cambiati |
| se la fonte non risponde | il messaggio torna in coda: 3 nuovi tentativi, uno ogni 5 minuti; poi allarme `failed` |
| 05:00 UTC (Cron Trigger) | chiede all'app l'ultimo import di ogni fonte (`import_run`): se è più vecchio di 26 ore, allarme `stale` |
| 05:00 UTC, subito dopo | cerca su Nominatim (OpenStreetMap) i luoghi scritti senza mappa ("Piazza Guercino" a Cento), uno al secondo, al massimo 300; l'import della notte dopo li mette al punto giusto |

**Code** (Cloudflare Queues, dashboard → Storage & Databases → Queues): `event-import` è la coda di lavoro;
`event-import-failed` è la sua **dead letter queue**, dove Cloudflare sposta un messaggio se il Worker si blocca
(tempo o memoria finiti) anche all'ultimo tentativo. Anche quella coda arriva a questo Worker, che apre l'allarme.

**Allarmi** (`src/alerts/`): una issue in questo repository con etichetta `import-alert` (GitHub manda l'email). Se
la stessa fonte ha di nuovo lo stesso problema e la issue è ancora aperta, aggiunge un commento. Senza token GitHub
(in locale) l'allarme va nel log.

| Allarme | Esempio | Cosa succede ai dati |
|---|---|---|
| `failed` | l'API della Regione risponde 503 alle 03:00, 03:05, 03:10, 03:15 | niente cambia: restano gli eventi di ieri |
| `rejected` | la Regione cambia il formato delle date e il mapper produce `08/12/2026` | l'app rifiuta tutto il blocco, niente cambia |
| `suspicious` | arrivano 3 eventi invece di 137 (la paginazione è cambiata) | i 3 si scrivono, nessuno viene cancellato |
| `permission` | un Comune toglie la licenza CC BY dalle note legali o chiude `robots.txt` ai programmi | niente si legge, nessun nuovo tentativo: restano gli eventi di ieri finché una persona decide |
| `stale` | il Worker non è partito o una pubblicazione l'ha rotto | niente cambia; l'allarme dice l'ultimo import |

**Contratto**: la forma di un evento è il pacchetto npm `whats-around-me-event-contract` (sorgente in
`packages/event-contract` di app-factory). L'app rifiuta un import che non lo rispetta.

## Struttura

```
src/
├── worker.ts                 collega Cron e code alle classi qui sotto
├── import-starter.ts         mette in coda le fonti, 100 per volta (limite di Cloudflare)
├── sources.ts                elenco delle fonti attive
├── importer.ts               interfaccia di un importatore
├── import-queue-consumer.ts  un messaggio della coda: esegui, riprova o arrenditi
├── import-job.ts             una fonte: leggi, manda all'app, allarme se serve; controllo delle 05:00
├── importers/<fonte>/        un importatore per fonte (client dell'API, tipi, date, mapper)
├── town-pages/               pagine degli eventi dei Comuni: si riaprono solo quando servono (registro in KV)
├── permission/               controllo di licenza e robots.txt, errore "permesso mancante"
├── places/                   luoghi senza mappa: registro in KV, ricerca su Nominatim, lavoro delle 05:00
├── alerts/                   issue GitHub o log
└── http/                     fetch con User-Agent e tempo massimo; per i siti, una pausa tra le pagine
tests/                        test con dati di esempio, senza rete
scripts/save-licences.ts      salva su Cloudflare la pagina della licenza di ogni fonte (elenco in licence-pages.ts)
scripts/update-fairs.ts       pagina delle fiere salvata a mano → archivio R2 (pagina, note legali, fairs.json)
docs/sources.md               licenza, termini d'uso e rate limit di ogni fonte
```

**Nomi** (decisi da Leo il 2026-12-18, sempre in inglese):

| Nome | Cosa fa | Oggi |
|---|---|---|
| **API importer** | legge dati offerti apposta ai programmi | Emilia-Romagna Turismo, Agenda culturale del Cantone Ticino, Eventfrog, Sagre e fiere della Lombardia, Open Data Hub (Alto Adige), 184 Comuni su OpenCity |
| **Site importer** | legge le pagine di un sito che lo permette | 205 Comuni del Nord Italia su Municipium, 353 su altri siti |
| **File importer** | legge un file salvato da una persona | fiere della Regione |
| **License check** | controlla licenza e `robots.txt` prima di importare | tutte tranne Emilia-Romagna Turismo |
| **Out-of-date sources check** | alle 05:00 UTC cerca le fonti non aggiornate | tutte |
| **Alert** | issue su GitHub, con email | tutte |
| **Find event place locator** | alle 05:00 UTC cerca su Nominatim i luoghi scritti senza mappa | Comuni |

**I Comuni** (`importers/municipium/`): molti Comuni comprano lo stesso sito già pronto (Municipium), quindi basta un
importatore e un elenco di indirizzi (`municipalities.ts`). Ogni Comune è una fonte a sé: se uno si rompe gli altri
continuano. Passi: permesso → elenco degli eventi → pagina di ogni evento (luogo e orario) → contratto. Le serate dello
stesso spettacolo diventano un evento solo con più giorni; riunioni, corsi ed eventi annullati si saltano. Per
aggiungere un Comune: leggere le sue note legali, poi una riga in `municipalities.ts`.

**I Comuni con altri siti** (`importers/town-websites/`): un solo importatore per quattro prodotti diversi. Ogni prodotto è una
piccola classe (`*-platform.ts`) che sa solo leggere l'elenco e la pagina di un evento; tutto il resto è in comune. L'elenco
dei Comuni è `town-websites.json`. Per un prodotto nuovo: una classe e una riga in `PLATFORMS`; per un Comune: una riga nell'elenco.

**I Comuni su OpenCity** (`importers/opencity/`): stessa idea, ma la piattaforma offre un'API aperta, quindi bastano poche
richieste per Comune. L'elenco è in `opencity-towns.ts`.

**Eventfrog** (`importers/eventfrog/`) sono due fonti con lo stesso codice: `eventfrog` (Ticino, tutti gli eventi) e
`eventfrog-switzerland` (il resto, solo ciò per cui si esce, nei prossimi due mesi). Le due pause insieme restano sotto le 30
richieste al minuto dell'account.

**Le fiere della Regione** (`importers/regional-fairs/`): il sito del registro è chiuso ai programmi, quindi nessun
programma lo apre. Una persona salva la pagina dal browser e un comando ne ricava `fairs.json` (solo titolo, Comune e
giorno). I file stanno nell'**archivio su Cloudflare R2** (bucket privato `whats-around-me-sources`, binding `SOURCES`),
non nel repository né sul PC: per ogni salvataggio la pagina com'era, le note legali lette quel giorno e l'elenco
`regional-fairs/fairs.json`, l'unico che l'importatore legge. Così si può sempre mostrare da dove viene l'elenco e con
quale licenza. Ogni notte l'importatore ricontrolla prima la licenza sul sito principale della Regione, che è aperto. L'elenco dà solo il giorno di inizio: l'app dice che cosa manca e rimanda alla scheda ufficiale. Le coordinate sono
quelle del centro del Comune (`towns.json`, OpenStreetMap). Per aggiornare l'elenco:

1. nel browser aprire https://wwwservizi.regione.emilia-romagna.it/sagre/ris_ricerca_sagre.asp e salvare la pagina (Ctrl+S);
2. `pnpm update:fairs "C:\...\pagina salvata.html"`: legge ogni riga, controlla che ogni fiera diventi un evento valido,
   rilegge la licenza e carica i tre file su R2. Nessun commit: l'import della notte legge già il nuovo elenco;
3. spostare nel Cestino la pagina salvata e la sua cartella `_files`: la copia che conta è su R2.

**Come si controlla il permesso** (`permission/website-permission.ts`, a ogni import e prima di leggere gli eventi):
1. `robots.txt` lascia leggere gli eventi ai programmi? Si ricontrolla per ogni singola pagina, e se chiede di andare
   più piano si obbedisce;
2. le note legali contengono ancora le due frasi "licenza CC-BY 4.0" e "per qualsiasi fine, anche commerciale"?
3. la pagina è sullo stesso sito? Le note legali valgono solo lì.

Se 1 o 2 mancano non si legge niente e parte l'allarme `permission`. Il programma riconosce le frasi, non le capisce: la
prima lettura delle note la fa sempre una persona.

**Pagine già lette** (`page-reader.ts`, memoria in Cloudflare KV): l'elenco si legge ogni notte, la pagina di un evento
solo se è nuovo, se l'elenco mostra qualcosa di diverso, se comincia entro 3 giorni o se è passata una settimana.

**Chiavi**: `EVENTFROG_API_KEY` in locale sta in `.dev.vars`, online è un segreto del Worker (`pnpm exec wrangler secret put EVENTFROG_API_KEY`). Va in un header della richiesta, mai nell'indirizzo: così non finisce nei log.

**Aggiungere una fonte**: una cartella in `src/importers/` con una classe che implementa `Importer`, una riga in
`src/sources.ts`, il controllo del permesso, la pagina della licenza in `scripts/licence-pages.ts` con la sua licenza (una riga in `source_licence`, con una migrazione dell'app; poi `pnpm save:licences`), una riga in `docs/sources.md`, i test del mapper. Prima l'API o un feed; lo scraping solo se non c'è
altro.

## Importare subito

Senza aspettare le 03:00 UTC: si aggiunge per un momento un terzo orario (UTC, almeno 20 minuti avanti: Cloudflare ci mette un po' a distribuirlo), poi si rimettono
quelli di `wrangler.json`. Qualsiasi orario diverso da quello del controllo (05:00) avvia l'import.

```
pnpm exec wrangler triggers deploy --schedules "0 3 * * *" --schedules "0 5 * * *" --schedules "40 14 * * *"
pnpm exec wrangler triggers deploy
```

## Comandi

| Comando | Cosa fa |
|---|---|
| `pnpm dev` | Worker in locale su http://localhost:8787, con code simulate |
| `pnpm test` | test (Vitest) |
| `pnpm update:fairs "<pagina.html>" [--local]` | carica su R2 l'elenco delle fiere da una pagina salvata a mano (`--local`: nell'R2 locale di `pnpm dev`) |
| `pnpm save:licences` | salva le pagine delle licenze su Cloudflare: il file su R2 (`whats-around-me-sources/licences/`) e una riga con data e impronta SHA-256 nella tabella `licence_proof` del database dell'app. La prova di cosa ci era permesso; mai in questo repository pubblico |
| `pnpm typecheck` | controllo del TypeScript |
| `pnpm run deploy` | pubblica il Worker a mano (`pnpm deploy` senza `run` è un altro comando di pnpm). Di solito non serve: un push su `main` lo pubblica (Workers Builds) |
| `pnpm logs:live` | log online in tempo reale |

## Prova in locale (guida)

Prerequisiti: Node.js 22, pnpm 10, la cartella `app-factory` accanto a questa, `pnpm install` fatto in entrambe.
Servono tre terminali.

**Terminale 1, l'app** (il database locale deve avere la migrazione `0002`):

```powershell
cd C:\Users\Admin\dev\app-factory\apps\whats-around-me
```

```powershell
pnpm db:migrate:local
```

```powershell
pnpm dev
```

**Terminale 2, gli importatori:**

```powershell
cd C:\Users\Admin\dev\whats-around-me-data
```

```powershell
pnpm dev
```

Nella tabella dei binding deve comparire `env.APP (whats-around-me#EventImport) ... [connected]`: il Worker ha
trovato l'app. Se dice `[not connected]`, l'app nel terminale 1 non è partita. L'R2 locale parte vuoto: senza
`pnpm update:fairs "<pagina.html>" --local` la fonte `regional-fairs` fallisce (gli altri import non cambiano).

**Terminale 3, i comandi.** Ogni comando risponde `Ran scheduled event`; il risultato si legge nel terminale 2.

1. Controllo delle 05:00 prima di qualsiasi import:

   ```powershell
   curl.exe "http://localhost:8787/__scheduled?cron=0+5+*+*+*"
   ```

   Atteso: `ALERT [stale] emilia-romagna-tourism: Never imported` (se il database locale non ha ancora import).
2. Import delle 03:00:

   ```powershell
   curl.exe "http://localhost:8787/__scheduled?cron=0+3+*+*+*"
   ```

   Atteso dopo ~5 s: `emilia-romagna-tourism: ok, 192 received, 192 added, 0 updated, 0 unchanged, 0 removed`
   (i numeri cambiano con i giorni).
3. Di nuovo lo stesso comando. Atteso: `0 added, 0 updated, 192 unchanged`: niente riscritto.
4. Di nuovo il controllo delle 05:00: nessun `ALERT`.
5. Nel browser http://localhost:5173/?q=Cesena: gli eventi arrivano dal database.
6. Il registro degli import:

   ```powershell
   cd C:\Users\Admin\dev\app-factory\apps\whats-around-me
   ```

   ```powershell
   pnpm exec wrangler d1 execute DB --local --command "SELECT source, status, received, added, updated, unchanged, removed, datetime(started_at/1000,'unixepoch') AS started FROM import_run"
   ```

Gli altri allarmi (`failed`, `rejected`, `suspicious`) sono provati dai test: `tests/import-job.test.ts`,
`tests/import-queue-consumer.test.ts` qui e `tests/unit/event-import.test.ts` nell'app.

## Messa online (una volta)

L'ordine conta: l'app deve offrire `EventImport` prima che gli importatori la chiamino.

1. **Contratto su npm** (dalla cartella `packages/event-contract` di app-factory, vedi il suo README), poi in
   `package.json` qui `link:../app-factory/packages/event-contract` diventa `^1.0.0` e si rifà `pnpm install`.
2. **Repository GitHub**: `whats-around-me-data` vuoto (senza README, .gitignore né licenza), poi da questa cartella
   `git remote add origin git@github.com:MarzoliLeo/whats-around-me-data.git` e `git push -u origin main`.
3. **Code**, da questa cartella: `pnpm exec wrangler queues create event-import` e
   `pnpm exec wrangler queues create event-import-failed`.
4. **App**: migrazione `0002` online (`pnpm db:migrate:remote` nell'app) e pubblicazione dell'app (merge su `main`).
   Fino al primo import la ricerca online non trova eventi.
5. **Importatori**: `pnpm run deploy`, poi primo import a mano: dashboard → Queues → `event-import` → *Send message* con
   `{"source": "emilia-romagna-tourism"}`.
6. **Token per gli allarmi**: segreto `GITHUB_TOKEN` del Worker (`pnpm exec wrangler secret put GITHUB_TOKEN`).
   Token *fine-grained* con accesso solo a questo repository e permesso *Issues: Read and write*.
7. **Verifica**: `pnpm logs:live` qui e nell'app durante l'import.
8. **Workers Builds** (dashboard → Worker → Settings → Builds): repository `whats-around-me-data`, branch `main`,
   root `/`, deploy `pnpm exec wrangler deploy`. Da lì ogni push su `main` pubblica gli importatori.
