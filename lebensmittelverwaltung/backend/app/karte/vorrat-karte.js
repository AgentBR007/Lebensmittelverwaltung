/* Vorrat-Karte für Home Assistant – Ladedatei
 *
 * Diese kleine Datei liegt einmalig in /config/www/ und muss danach nicht mehr
 * angefasst werden: Die eigentliche Karte holt sie aus dem Add-on
 * „Lebensmittelverwaltung“. So kommen Neuerungen mit jedem Add-on-Update mit.
 */
const SENSOR = 'sensor.vorrat_karte'

/** Anmeldung beim Add-on über Home Assistant (neuer Weg, sonst der alte) */
async function anmelden(hass, slug) {
  let antwort
  try {
    antwort = await hass.callWS({ type: 'supervisor/ingress/session', slug })
  } catch (fehler) {
    if (fehler?.code !== 'unknown_command') throw fehler
    antwort = await hass.callWS({ type: 'supervisor/api', endpoint: '/ingress/session', method: 'post' })
  }
  const sicher = location.protocol === 'https:' ? ';Secure' : ''
  document.cookie = `ingress_session=${antwort.session};path=/api/hassio_ingress/;SameSite=Strict${sicher}`
}

let geladen = null
let versuch = 0

function laden(hass) {
  geladen ??= (async () => {
    const info = hass?.states?.[SENSOR]?.attributes
    if (!info?.pfad) throw new Error('Warte auf das Add-on „Lebensmittelverwaltung“ …')
    await anmelden(hass, info.slug)
    const zusatz = versuch++ ? `&n=${Date.now()}` : ''
    return import(`${info.pfad}/karte/vorrat-karte-inhalt.js?v=${info.version}${zusatz}`)
  })().catch((fehler) => {
    geladen = null
    throw fehler
  })
  return geladen
}

class VorratKarte extends HTMLElement {
  static getStubConfig() {
    return { ansicht: 'ablauf' }
  }

  static async getConfigElement() {
    const modul = await laden(document.querySelector('home-assistant')?.hass)
    return modul.erstelleEditor(anmelden)
  }

  setConfig(config) {
    this._config = config
    if (this._inhalt) this._inhalt.setConfig(config)
  }

  set hass(hass) {
    this._hass = hass
    if (this._inhalt) this._inhalt.hass = hass
    else this._starten()
  }

  async _starten() {
    if (this._laeuft) return
    this._laeuft = true
    try {
      const modul = await laden(this._hass)
      const inhalt = modul.erstelleKarte(anmelden)
      inhalt.setConfig(this._config)
      inhalt.hass = this._hass
      this.replaceChildren(inhalt)
      this._inhalt = inhalt
    } catch (fehler) {
      const karte = document.createElement('ha-card')
      const text = document.createElement('div')
      text.style.padding = '16px'
      text.textContent = `Vorrat: ${fehler?.message || 'Das Add-on ist gerade nicht erreichbar.'}`
      karte.append(text)
      this.replaceChildren(karte)
      setTimeout(() => {
        this._laeuft = false
        if (this.isConnected) this._starten()
      }, 5000)
      return
    }
    this._laeuft = false
  }

  connectedCallback() {
    if (!this._inhalt && this._hass) this._starten()
  }

  getCardSize() {
    return 5
  }

  getGridOptions() {
    return { columns: 12, min_columns: 6 }
  }
}

if (!customElements.get('vorrat-karte')) {
  customElements.define('vorrat-karte', VorratKarte)
  window.customCards = window.customCards || []
  window.customCards.push({
    type: 'vorrat-karte',
    name: 'Vorrat',
    description: 'Lebensmittel anzeigen, einbuchen und ausbuchen',
  })
}
