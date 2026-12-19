// I test girano come un telefono in italiano (kg, cm): jsdom altrimenti si presenta come en-US (lb)
Object.defineProperty(navigator, 'language', { value: 'it-IT', configurable: true })
Object.defineProperty(navigator, 'languages', { value: ['it-IT'], configurable: true })
