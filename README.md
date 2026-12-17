# Allenamento

App per gestire i programmi di allenamento e registrare le sessioni dal telefono.

- **Programmi**: crea programmi con giorni ed esercizi (serie, reps, recupero, note).
- **Allenati**: scegli programma e giorno, poi scorri (swipe) da un esercizio all'altro. Per ogni serie inserisci peso e reps e spunta quando è fatta; parte il timer di recupero.
- **Feedback**: per ogni esercizio un simbolo sul peso (🪶 leggero, ✅ giusto, 🔥 pesante), uno su com'è andato (💪 🙂 😐 😮‍💨 🤕) e un commento libero. La volta dopo vedi pesi e feedback dell'ultima sessione.
- **Storico**: tutti gli allenamenti salvati, con backup esporta/importa in JSON.

I dati restano sul dispositivo (localStorage). È una PWA: dal browser del telefono si può "Aggiungere alla schermata Home".

## Sviluppo

```bash
npm install
npm run dev      # server di sviluppo
npm run build    # build in dist/
```
