import { Component } from 'react'
import { tr } from './i18n.js'

// Rete di sicurezza: se una schermata va in errore mostro un messaggio con una via d'uscita
// invece della pagina bianca. I dati non vengono toccati (sono salvati sul telefono a ogni modifica).
export default class ErrorBoundary extends Component {
  state = { error: null }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Gym Bro:', error, info?.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const { onHome } = this.props
    return (
      <div className="error-screen" role="alert">
        <strong>{tr('Qualcosa non ha funzionato in questa schermata', 'Something went wrong on this screen')}</strong>
        <p className="muted small">{tr('I tuoi dati sono salvati e non sono stati toccati.', 'Your data is saved and hasn\'t been touched.')}</p>
        <div className="error-actions">
          {onHome && (
            <button className="btn primary" onClick={() => { this.setState({ error: null }); onHome() }}>
              {tr('Torna ad Allenati', 'Back to Train')}
            </button>
          )}
          <button className="btn" onClick={() => window.location.reload()}>
            {tr('Ricarica l\'app', 'Reload the app')}
          </button>
        </div>
        <p className="muted small error-detail">{String(error?.message || error).slice(0, 200)}</p>
      </div>
    )
  }
}
