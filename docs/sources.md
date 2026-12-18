# Fonti

Una riga per fonte attiva. Prima di aggiungerne una: licenza dei dati, termini d'uso, `robots.txt`, rate limit
verificato con una chiamata vera.

| Fonte | Importatore | Dati | Licenza | Rate limit | Note |
|---|---|---|---|---|---|
| Emilia-Romagna Turismo | `emilia-romagna-tourism` | API open data `stage.emiliaromagnaturismo.it/opendata/v1/events` (it + en) | dati CC BY; foto con licenza propria (spesso CC BY-NC-SA: non commerciale) | 120 richieste/minuto; un import ne fa 2 | indirizzo di transizione fino all'API definitiva di visitemiliaromagna.it (attesa inizio 2027): avvisi su github.com/APT-Servizi/openapi-ert |
| 35 Comuni dell'Emilia-Romagna ([elenco](../src/importers/municipium/municipalities.ts)) | `municipium-<comune>` | pagine `/it/eventi` dei siti su piattaforma Municipium: titolo, date, tipo, luogo, orario. Mai foto né testi | CC BY 4.0 "per qualsiasi fine, anche commerciale" (`/it/legal_notices` di ogni sito, letta il 2026-12-18); esclusi i contenuti di terzi | nessuno dichiarato, `robots.txt` aperto; al massimo una richiesta ogni 2 secondi per sito (di più se `Crawl-delay` lo chiede), 10 siti insieme, una volta al giorno | permesso ricontrollato a ogni import (`municipium-permission.ts`); l'app cita il sito e la licenza in ogni evento |
