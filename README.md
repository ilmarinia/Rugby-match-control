# Rugby Match Control v3.6 — web app
Web app mobile-first per cronometro, punteggio, convocazioni, eventi, videoanalisi manuale opzionale e tabellino gara. Installabile su iPhone da Safari → Aggiungi alla schermata Home; nessun account/abbonamento necessario per il salvataggio locale. Il sito può essere pubblico, ma partite, convocazioni, report e loghi eventualmente importati restano nel browser (localStorage); non caricare dati personali o backup nel repository.

Funzioni: due competizioni, colori selezionabili, registrazione di giocatori anche fuori formazione con avviso di cambio, recupero cambi, OCR locale con revisione manuale, tag video a un tocco per squadra, XML con Kickoff come riferimento della timeline continua, CSV e backup, tabellino nel formato ispirato all'esempio del club (non modello Lega/FIR ufficialmente verificato), modificabile e scaricabile.

## Loghi squadra (facoltativi)
Questa versione pubblicabile **non contiene alcun marchio squadra**. Sigle e pallini funzionano senza immagini. Da Archivio → Loghi squadra puoi importare un pacchetto JSON privato autorizzato, su ciascun dispositivo. Il pacchetto usa `{"version":1,"logos":{"MOG":"data:image/png;base64,..."}}` con soli PNG fino a 256 px e sigle esistenti. Non pubblicare su GitHub pacchetti di marchi senza avere i diritti necessari; l'import memorizza le immagini sul dispositivo, non le trasmette. Rimozione e sostituzione dei logo importati non incidono sui dati gara.

Chiavi compatibili con le versioni precedenti: `rugby-control-v1` per dati gara, `rugby-logos-v1` per immagini facoltative. Prima di ogni aggiornamento esportare un backup JSON e conservarlo in privato.

Sportscode: struttura XML riprodotta dal riferimento noto; import reale ancora da validare. L'OCR su foto reali va sempre verificato e può richiedere rete per download modello. Barlow Condensed ExtraBold distribuito con SIL OFL 1.1 (vedi OFL.txt).
