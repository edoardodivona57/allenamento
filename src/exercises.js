// Gruppi muscolari e valori di riferimento (serie settimanali).
// MEV / MAV / MRV: valori indicativi tratti dalle linee guida di Renaissance Periodization
// (Israetel et al.). Non sono soglie scientifiche universali: vanno adattati alla persona.
export const MUSCLES = [
  { id: 'petto', label: 'Petto', mev: 8, mav: [12, 20], mrv: 22 },
  { id: 'dorso', label: 'Dorso', mev: 10, mav: [14, 22], mrv: 25 },
  { id: 'trapezi', label: 'Trapezi', mev: 0, mav: [12, 20], mrv: 26 },
  { id: 'spalle_ant', label: 'Deltoide anteriore', mev: 0, mav: [6, 8], mrv: 12 },
  { id: 'spalle_lat', label: 'Deltoide laterale', mev: 8, mav: [16, 22], mrv: 26 },
  { id: 'spalle_post', label: 'Deltoide posteriore', mev: 6, mav: [12, 18], mrv: 26 },
  { id: 'bicipiti', label: 'Bicipiti', mev: 8, mav: [14, 20], mrv: 26 },
  { id: 'tricipiti', label: 'Tricipiti', mev: 6, mav: [10, 14], mrv: 18 },
  { id: 'quadricipiti', label: 'Quadricipiti', mev: 8, mav: [12, 18], mrv: 20 },
  { id: 'femorali', label: 'Femorali', mev: 6, mav: [10, 16], mrv: 20 },
  { id: 'glutei', label: 'Glutei', mev: 0, mav: [4, 12], mrv: 16 },
  { id: 'polpacci', label: 'Polpacci', mev: 8, mav: [12, 16], mrv: 20 },
  { id: 'addome', label: 'Addome', mev: 0, mav: [16, 20], mrv: 25 },
]
export const muscleById = Object.fromEntries(MUSCLES.map((m) => [m.id, m]))

// Libreria esercizi: [nome, muscoli primari, muscoli secondari]
const LIB = [
  ['Squat', ['quadricipiti', 'glutei'], ['femorali', 'addome']],
  ['Front squat', ['quadricipiti'], ['glutei', 'addome']],
  ['Squat bulgaro', ['quadricipiti', 'glutei'], ['femorali']],
  ['Affondi', ['quadricipiti', 'glutei'], ['femorali']],
  ['Affondi camminati', ['quadricipiti', 'glutei'], ['femorali']],
  ['Leg press', ['quadricipiti'], ['glutei']],
  ['Hack squat', ['quadricipiti'], ['glutei']],
  ['Leg extension', ['quadricipiti'], []],
  ['Leg curl', ['femorali'], []],
  ['Stacco da terra', ['femorali', 'glutei', 'dorso'], ['quadricipiti', 'trapezi']],
  ['Stacco rumeno', ['femorali', 'glutei'], ['dorso']],
  ['Stacco sumo', ['glutei', 'quadricipiti', 'femorali'], ['dorso']],
  ['Hip thrust', ['glutei'], ['femorali']],
  ['Glute bridge', ['glutei'], ['femorali']],
  ['Calf raise', ['polpacci'], []],
  ['Panca piana', ['petto'], ['tricipiti', 'spalle_ant']],
  ['Panca inclinata', ['petto', 'spalle_ant'], ['tricipiti']],
  ['Panca declinata', ['petto'], ['tricipiti']],
  ['Panca con manubri', ['petto'], ['tricipiti', 'spalle_ant']],
  ['Panca inclinata con manubri', ['petto', 'spalle_ant'], ['tricipiti']],
  ['Croci ai cavi', ['petto'], ['spalle_ant']],
  ['Croci con manubri', ['petto'], ['spalle_ant']],
  ['Chest press', ['petto'], ['tricipiti', 'spalle_ant']],
  ['Dip', ['petto', 'tricipiti'], ['spalle_ant']],
  ['Piegamenti', ['petto'], ['tricipiti', 'spalle_ant']],
  ['Military press', ['spalle_ant'], ['spalle_lat', 'tricipiti']],
  ['Lento avanti con manubri', ['spalle_ant'], ['spalle_lat', 'tricipiti']],
  ['Arnold press', ['spalle_ant'], ['spalle_lat', 'tricipiti']],
  ['Alzate laterali', ['spalle_lat'], []],
  ['Alzate posteriori', ['spalle_post'], ['trapezi']],
  ['Face pull', ['spalle_post'], ['trapezi']],
  ['Trazioni', ['dorso'], ['bicipiti', 'spalle_post']],
  ['Trazioni presa inversa', ['dorso', 'bicipiti'], []],
  ['Lat machine', ['dorso'], ['bicipiti', 'spalle_post']],
  ['Pulley', ['dorso'], ['bicipiti', 'spalle_post', 'trapezi']],
  ['Rematore con bilanciere', ['dorso'], ['bicipiti', 'spalle_post', 'trapezi']],
  ['Rematore con manubrio', ['dorso'], ['bicipiti', 'spalle_post']],
  ['T-bar row', ['dorso'], ['bicipiti', 'spalle_post', 'trapezi']],
  ['Pullover ai cavi', ['dorso'], []],
  ['Scrollate', ['trapezi'], []],
  ['Curl con bilanciere', ['bicipiti'], []],
  ['Curl con manubri', ['bicipiti'], []],
  ['Curl a martello', ['bicipiti'], []],
  ['Curl ai cavi', ['bicipiti'], []],
  ['French press', ['tricipiti'], []],
  ['Push down ai cavi', ['tricipiti'], []],
  ['Estensioni sopra la testa', ['tricipiti'], []],
  ['Plank', ['addome'], []],
  ['Crunch', ['addome'], []],
  ['Crunch ai cavi', ['addome'], []],
  ['Leg raise', ['addome'], []],
  ['Russian twist', ['addome'], []],
  ['Ab wheel', ['addome'], []],
  ['Farmer walk', ['trapezi'], ['addome']],
  ['Kettlebell swing', ['glutei', 'femorali'], ['addome']],
]

export const EXERCISE_LIBRARY = LIB.map(([n]) => n)
const libByName = Object.fromEntries(LIB.map(([n, p, s]) => [n.toLowerCase(), { primary: p, secondary: s }]))

export const libraryMuscles = (name) => libByName[(name || '').trim().toLowerCase()] || null

// Muscoli di un esercizio: quelli scelti dall'utente, altrimenti quelli della libreria
export const musclesOf = (ex) =>
  ex.muscles && (ex.muscles.primary?.length || ex.muscles.secondary?.length)
    ? ex.muscles
    : libraryMuscles(ex.name) || { primary: [], secondary: [] }
