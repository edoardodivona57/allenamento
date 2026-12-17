// Spiegazioni degli indicatori della dashboard Analisi.
// Ogni voce: titolo, cos'è, come si calcola, come leggerlo.
export const INFO = {
  spw: {
    title: 'Allenamenti a settimana',
    what: 'Quante sedute fai in una settimana con questo programma.',
    how: 'I giorni della scheda si ripetono a rotazione. Con 2 giorni (A e B) e 4 allenamenti a settimana, ogni giorno viene fatto 2 volte.',
    read: 'Serve a trasformare la scheda in una "settimana tipo": tutti gli indicatori settimanali dipendono da questo numero.',
  },
  weeklySets: {
    title: 'Serie settimanali',
    what: 'Il numero totale di serie allenanti che fai in una settimana tipo.',
    how: 'Somma delle serie di tutti gli esercizi di ogni giorno, moltiplicata per quante volte quel giorno si ripete nella settimana.',
    read: 'È la misura di volume più usata negli studi sull\'ipertrofia: più serie (fino a un certo punto) tendono a dare più crescita. Guardala soprattutto per muscolo, nel grafico qui sotto.',
  },
  weeklyReps: {
    title: 'Ripetizioni settimanali',
    what: 'Il totale delle ripetizioni previste in una settimana tipo.',
    how: 'Serie × ripetizioni per ogni esercizio. Per un intervallo come "8-10" uso il valore medio (9). Gli esercizi "max" sono esclusi.',
    read: 'Completa il dato delle serie: a parità di serie, più ripetizioni significano più lavoro totale.',
  },
  avgRest: {
    title: 'Recupero medio',
    what: 'Il tempo medio di pausa tra una serie e l\'altra.',
    how: 'Media dei recuperi impostati, pesata sul numero di serie di ogni esercizio.',
    read: 'Recuperi più lunghi (2-3 minuti) permettono di mantenere carichi e ripetizioni più alti nelle serie successive, soprattutto nei multiarticolari. Recuperi brevi allungano meno la seduta ma riducono la prestazione.',
  },
  duration: {
    title: 'Durata della seduta',
    what: 'Una stima di quanto dura in media una seduta.',
    how: 'Per ogni serie conto circa 40 secondi di lavoro, più il recupero impostato tra le serie. Non include riscaldamento e cambi di esercizio.',
    read: 'È una stima: usala per capire se la seduta sta nel tempo che hai a disposizione.',
  },
  rirTarget: {
    title: 'RIR target medio',
    what: 'RIR significa "ripetizioni in riserva": quante ripetizioni avresti ancora potuto fare prima di non riuscire più. RIR 0 = cedimento, RIR 2 = ne avevi ancora 2.',
    how: 'Media dei RIR target che hai impostato negli esercizi, pesata sul numero di serie. Conta solo gli esercizi dove l\'hai impostato.',
    read: 'Per l\'ipertrofia la maggior parte delle serie dovrebbe stare tra RIR 0 e 3. Più è basso, più le serie sono impegnative e affaticanti.',
  },
  failurePlanned: {
    title: 'Serie pianificate a cedimento',
    what: 'La percentuale di serie che nella scheda hanno RIR target 0, cioè da portare a cedimento.',
    how: 'Serie con RIR target 0 ÷ serie con un RIR target impostato.',
    read: 'Il cedimento non sembra necessario per crescere e aumenta la fatica. Di solito si riserva a poche serie, spesso sugli esercizi di isolamento e nell\'ultima serie.',
  },
  muscleSets: {
    title: 'Serie settimanali per muscolo',
    what: 'Quante serie riceve ogni muscolo in una settimana tipo. È l\'indicatore più importante per valutare una scheda di bodybuilding.',
    how: 'Le serie in cui il muscolo è il protagonista dell\'esercizio (dirette) contano 1. Quelle in cui aiuta come muscolo secondario (indirette) contano 0,5: per esempio la panca piana conta piena per il petto e mezza per i tricipiti.',
    read: 'Barra arancione piena = serie dirette, arancione chiaro = indirette. La fascia verde è il MAV, le tacche sono MEV e MRV. Tocca un muscolo per il dettaglio.',
  },
  landmarks: {
    title: 'MEV, MAV e MRV',
    what: 'MEV (volume minimo efficace): sotto questo numero di serie lo stimolo rischia di essere insufficiente. MAV (volume adattivo massimo): la fascia in cui di solito si cresce meglio. MRV (volume massimo recuperabile): oltre questo, la fatica rischia di superare la capacità di recupero.',
    how: 'Uso i valori di riferimento proposti da Renaissance Periodization (Israetel e colleghi) per un atleta intermedio.',
    read: 'Non sono soglie scientifiche precise: variano molto da persona a persona, con l\'esperienza, gli esercizi e il recupero. Usali come orientamento, non come regola.',
  },
  frequency: {
    title: 'Frequenza per muscolo',
    what: 'Quante volte a settimana un muscolo viene allenato direttamente.',
    how: 'Numero di sedute della settimana tipo in cui il muscolo ha almeno una serie diretta.',
    read: 'A parità di volume, allenare un muscolo 2 o più volte a settimana permette di distribuire meglio le serie e la fatica.',
  },
  distribution: {
    title: 'Distribuzione per seduta',
    what: 'Quante serie e quanto tempo richiede ogni giorno del programma.',
    how: 'Somma delle serie di ogni giorno e durata stimata (40 s per serie + recuperi).',
    read: 'Serve a vedere se un giorno è molto più pesante degli altri. Nel dettaglio di un muscolo trovi anche le serie massime in una seduta: oltre circa 10 serie per lo stesso muscolo nella stessa seduta, conviene spezzarle su più giorni.',
  },
  sessions: {
    title: 'Sedute registrate',
    what: 'Gli allenamenti che hai salvato con questo programma.',
    how: 'Conta le sessioni nello storico. "Sedute a settimana" è la media delle ultime 4 settimane.',
    read: 'Confronta le sedute reali a settimana con quelle previste: se sono meno, anche il volume reale è più basso di quello della scheda.',
  },
  doneSets: {
    title: 'Serie fatte',
    what: 'Il totale delle serie che hai spuntato come completate.',
    how: 'Somma delle serie segnate con ✓ in tutte le sedute di questo programma.',
    read: 'È il volume realmente eseguito, non quello pianificato.',
  },
  avgRir: {
    title: 'RIR medio reale',
    what: 'Quanto in media sei rimasto lontano dal cedimento nelle serie che hai fatto.',
    how: 'Media dei RIR che hai segnato dopo ogni serie. Il valore "3+" conta come 3.',
    read: 'Se è molto più alto del RIR target, ti stai allenando più "comodo" del previsto. Se è vicino a 0, stai spingendo molto e accumuli più fatica.',
  },
  failureRate: {
    title: 'Serie a cedimento',
    what: 'La percentuale di serie in cui hai segnato RIR 0.',
    how: 'Serie con RIR 0 ÷ serie in cui hai segnato il RIR.',
    read: 'Una percentuale alta indica una programmazione molto orientata al cedimento: più stimolo per serie, ma anche più fatica e recuperi più lunghi.',
  },
  effectiveSets: {
    title: 'Serie efficaci (stima)',
    what: 'Le serie abbastanza vicine al cedimento da essere considerate stimolanti per l\'ipertrofia.',
    how: 'Conto le serie con RIR da 0 a 2. Le serie "3+" sono escluse perché potrebbero essere molto lontane dal cedimento.',
    read: 'È una stima prudente: anche serie a RIR 3 possono essere efficaci. Serve soprattutto a vedere se molte serie sono troppo facili.',
  },
  tonnage: {
    title: 'Tonnellaggio settimanale',
    what: 'Il carico totale sollevato in una settimana (volume load).',
    how: 'Somma di peso × ripetizioni di tutte le serie completate nella settimana.',
    read: 'Se cresce nel tempo, stai facendo sovraccarico progressivo (più peso, più reps o più serie). Attenzione: dipende molto dagli esercizi, quindi è utile per confrontare settimane dello stesso programma, non programmi diversi.',
  },
  rirDist: {
    title: 'Distribuzione del RIR',
    what: 'Come si dividono le tue serie per vicinanza al cedimento.',
    how: 'Percentuale di serie per ogni valore di RIR che hai segnato.',
    read: 'Ti dice quanto la programmazione è orientata al cedimento. Molte serie a 0 = molto intensa e affaticante. Molte serie a 3+ = forse troppo facile per stimolare la crescita.',
  },
  e1rm: {
    title: 'Forza stimata (e1RM)',
    what: 'Il massimale stimato: il peso che riusciresti a sollevare per una sola ripetizione.',
    how: 'Formula di Epley: peso × (1 + reps ÷ 30). Prendo la serie migliore di ogni seduta. Uso solo serie fino a 12 ripetizioni perché oltre la stima diventa poco affidabile. Esempio: 100 kg × 8 = 126,7 kg.',
    read: 'Permette di vedere se diventi più forte senza fare test massimali. La percentuale indica la variazione dalla prima seduta all\'ultima.',
  },
}
