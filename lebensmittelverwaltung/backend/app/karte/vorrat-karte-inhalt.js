/* Vorrat-Karte für Home Assistant – eigentliche Karte und Einstellungen.
 * Wird vom Add-on ausgeliefert und von vorrat-karte.js geladen. */

const SENSOR = 'sensor.vorrat_karte'

export const ANSICHTEN = {
  ablauf: { name: 'Läuft bald ab', leer: 'Nichts läuft bald ab.', icon: 'mdi:calendar-alert' },
  nachkaufen: { name: 'Nachkaufen', leer: 'Alles ausreichend da.', icon: 'mdi:cart-arrow-down' },
  lagerort: { name: 'Lagerort', leer: 'Hier ist nichts drin.', icon: 'mdi:fridge-outline' },
  favoriten: { name: 'Ausgewählte Produkte', leer: 'Noch keine Produkte ausgewählt.', icon: 'mdi:star-outline' },
  alles: { name: 'Gesamter Bestand', leer: 'Noch nichts eingebucht.', icon: 'mdi:food-outline' },
}

const ORT_ICONS = {
  fridge: 'mdi:fridge-outline', freezer: 'mdi:snowflake', pantry: 'mdi:cupboard-outline', drinks: 'mdi:bottle-soda-outline',
  bar: 'mdi:glass-cocktail', box: 'mdi:package-variant-closed', basket: 'mdi:basket-outline', cellar: 'mdi:stairs-down',
}
const ORT_FARBEN = {
  petrol: '#2F8F83', blau: '#3D6FB6', ocker: '#C08A2E', gruen: '#4E7D3A',
  beere: '#A3405F', violett: '#6E5AA8', rost: '#A65A2E', grau: '#5B6B70',
}

// --- Formate -----------------------------------------------------------------

const zahl = new Intl.NumberFormat('de-DE', { maximumFractionDigits: 3 })
export const menge = (n, einheit) => (einheit ? `${zahl.format(n)} ${einheit}` : zahl.format(n))
const runden = (n) => Math.round(n * 10000) / 10000
const esc = (t) =>
  String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])

/** "1,5" → 1.5; ungültig → null */
export function leseZahl(text) {
  const t = String(text).trim().replace(/\s/g, '').replace(',', '.')
  return /^\d+(\.\d{1,3})?$/.test(t) && Number(t) > 0 ? Number(t) : null
}

const zwei = (n) => String(n).padStart(2, '0')
const iso = (d) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`
const deutsch = (i) => i.split('-').reverse().join('.')

/** "241226", "24.12.26", "1.2.2027" → ISO; '' bei leer; null bei ungültig */
export function leseDatum(text) {
  const t = String(text).trim()
  if (!t) return ''
  let teile = t.split('.').filter(Boolean)
  if (teile.length === 1 && /^(\d{6}|\d{8})$/.test(t)) teile = [t.slice(0, 2), t.slice(2, 4), t.slice(4)]
  if (teile.length !== 3 || !teile.every((x) => /^\d+$/.test(x)) || ![2, 4].includes(teile[2].length)) return null
  const [d, m] = teile.map(Number)
  const y = Number(teile[2]) + (teile[2].length === 2 ? 2000 : 0)
  const datum = new Date(y, m - 1, d)
  return datum.getFullYear() === y && datum.getMonth() === m - 1 && datum.getDate() === d ? iso(datum) : null
}

/** MHD kurz: Text und Stufe */
export function mhdText(datum, warnTage = 3, heute = new Date()) {
  if (!datum) return null
  const [y, m, d] = datum.split('-').map(Number)
  const tage = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(heute.getFullYear(), heute.getMonth(), heute.getDate())) / 86400000)
  const stufe = tage < 0 ? 'abgelaufen' : tage <= warnTage ? 'bald' : 'ok'
  let text = `bis ${deutsch(datum)}`
  if (tage < -1) text = `seit ${-tage} Tagen abgelaufen`
  else if (tage === -1) text = 'seit gestern abgelaufen'
  else if (tage === 0) text = 'läuft heute ab'
  else if (tage === 1) text = 'läuft morgen ab'
  else if (tage <= 6) text = `noch ${tage} Tage`
  return { text, stufe }
}

// --- Flaschen/Packungen (gleiche Regeln wie in der App) ------------------------

const gemessen = (u) => ['ml', 'l', 'g', 'kg'].includes(u)
const fluessig = (u) => u === 'ml' || u === 'l'
const gebinde = (u, n = 1) => (fluessig(u) ? (n === 1 ? 'Flasche' : 'Flaschen') : n === 1 ? 'Packung' : 'Packungen')
const PORTIONEN = {
  ml: [['2 cl', 20], ['4 cl', 40], ['10 cl', 100]],
  l: [['2 cl', 0.02], ['4 cl', 0.04], ['10 cl', 0.1]],
  g: [['50 g', 50], ['100 g', 100], ['250 g', 250]],
  kg: [['100 g', 0.1], ['250 g', 0.25], ['500 g', 0.5]],
}

/** Rest der angebrochenen Flasche; ist nur Volles da, eine ganze */
export function restOffen(bestand, inhalt) {
  if (!inhalt || inhalt <= 0 || bestand <= 0) return null
  const rest = runden(bestand % inhalt)
  return Math.min(rest < 1e-6 || inhalt - rest < 1e-6 ? inhalt : rest, bestand)
}

/** Was wurde ausgebucht? Vergleich der Chargen vorher/nachher – für „Rückgängig“ */
export function entnommen(vorher, nachher) {
  const rest = new Map(nachher.map((b) => [b.id, b.quantity]))
  return vorher
    .map((b) => ({ location_id: b.location_id, best_before: b.best_before, quantity: runden(b.quantity - (rest.get(b.id) ?? 0)) }))
    .filter((b) => b.quantity > 1e-9)
}

// --- Verbindung zum Add-on -----------------------------------------------------

class Verbindung {
  constructor(anmelden) {
    this._anmelden = anmelden
  }

  get info() {
    return this.hass?.states?.[SENSOR]?.attributes
  }

  async anfrage(pfad, method = 'GET', daten) {
    const senden = () =>
      fetch(`${this.info.pfad}/api/${pfad}`, {
        method,
        credentials: 'same-origin',
        headers: daten ? { 'Content-Type': 'application/json' } : {},
        body: daten ? JSON.stringify(daten) : undefined,
      })
    if (!this.info?.pfad) throw new Error('Das Add-on meldet sich gerade nicht.')
    let antwort
    try {
      antwort = await senden()
      if (antwort.status === 401) {
        // Anmeldung abgelaufen (z. B. Tablet lange im Ruhezustand): die Anfrage kam
        // nicht beim Add-on an und darf deshalb gefahrlos wiederholt werden
        await this._anmelden(this.hass, this.info.slug)
        antwort = await senden()
      }
    } catch {
      throw new Error('Das Add-on ist gerade nicht erreichbar.')
    }
    if (antwort.status === 204) return null
    const inhalt = await antwort.json().catch(() => null)
    if (!antwort.ok) throw new Error(inhalt?.detail || `Fehler ${antwort.status}`)
    return inhalt
  }
}

// --- Aussehen ------------------------------------------------------------------

const STIL = `
  :host { display: block; }
  ha-card { overflow: hidden; }
  button, input, select { font: inherit; color: inherit; }
  button { cursor: pointer; }
  button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid var(--primary-color); outline-offset: 2px; }
  button:disabled { opacity: .4; cursor: default; }
  .kopf { display: flex; align-items: center; gap: 10px; padding: 12px 8px 8px 16px; }
  .kopf ha-icon { color: var(--ort, var(--primary-color)); flex: none; }
  .kopf h2 { flex: 1; margin: 0; font-size: 1.15rem; font-weight: 500; line-height: 1.3; min-width: 0; overflow-wrap: anywhere; }
  .kopf .anzahl { color: var(--secondary-text-color); font-variant-numeric: tabular-nums; }
  .oeffnen { border: 0; background: none; padding: 0 12px; min-height: 44px; color: var(--primary-color); font-weight: 500; }
  ul { list-style: none; margin: 0; padding: 0 0 8px; }
  li { display: flex; align-items: center; gap: 8px; padding: 6px 12px 6px 16px; min-height: 48px; }
  li + li { border-top: 1px solid var(--divider-color); }
  .text { flex: 1; min-width: 0; }
  .name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; line-height: 1.3; }
  .neben { display: flex; flex-wrap: wrap; column-gap: 10px; color: var(--secondary-text-color); font-size: .875rem; line-height: 1.35; }
  .abgelaufen { color: var(--error-color); font-weight: 500; }
  .bald { color: var(--vorrat-warnung, #b4600f); font-weight: 500; }
  .dunkel .bald { color: #ffb454; }
  .menge { flex: none; max-width: 32%; text-align: right; font-weight: 500; font-variant-numeric: tabular-nums; }
  .menge small { display: block; font-weight: 400; color: var(--secondary-text-color); }
  .rund { flex: none; width: 44px; height: 44px; border-radius: 50%; border: 1px solid var(--divider-color); background: none;
    font-size: 1.4rem; line-height: 1; display: grid; place-items: center; padding: 0; }
  .rund:not(:disabled):active { background: var(--divider-color); }
  .hinweis { padding: 4px 16px 18px; color: var(--secondary-text-color); }
  .mehr { display: block; width: 100%; min-height: 44px; border: 0; border-top: 1px solid var(--divider-color); background: none;
    color: var(--primary-color); font-weight: 500; }
  .meldung { display: flex; align-items: center; gap: 8px; padding: 6px 8px 6px 16px; min-height: 44px; background: var(--secondary-background-color); }
  .meldung.fehler { color: var(--error-color); }
  .meldung span { flex: 1; }
  .meldung button { border: 0; background: none; min-height: 44px; padding: 0 12px; color: var(--primary-color); font-weight: 500; }

  dialog { box-sizing: border-box; width: min(420px, calc(100vw - 24px)); max-height: calc(100vh - 24px); overflow: auto; padding: 20px;
    border: 0; border-radius: var(--ha-card-border-radius, 16px); background: var(--card-background-color, #fff); color: var(--primary-text-color);
    box-shadow: 0 12px 40px rgba(0,0,0,.3); }
  dialog::backdrop { background: rgba(0,0,0,.45); }
  dialog h3 { margin: 0; font-size: 1.2rem; font-weight: 500; overflow-wrap: anywhere; }
  dialog .da { margin: 2px 0 16px; color: var(--secondary-text-color); }
  .reihe { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; }
  .reihe > button { flex: 1 1 auto; }
  .chip { min-height: 48px; padding: 0 14px; border-radius: 12px; border: 1px solid var(--divider-color); background: none; font-weight: 500; }
  .chip[aria-pressed=true] { border-color: var(--primary-color); box-shadow: inset 0 0 0 1px var(--primary-color); }
  .haupt { width: 100%; min-height: 52px; border: 0; border-radius: 12px; background: var(--primary-color); color: var(--text-primary-color, #fff); font-weight: 500; padding: 6px 12px; }
  .haupt small { display: block; opacity: .9; }
  label.feld { display: block; margin-bottom: 14px; }
  .feld > span { display: block; margin-bottom: 4px; color: var(--secondary-text-color); font-size: .9rem; }
  .eingabe { box-sizing: border-box; width: 100%; height: 48px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--divider-color);
    background: var(--card-background-color, #fff); font-size: 1rem; }
  .zaehler { display: flex; gap: 8px; align-items: center; }
  .zaehler input { text-align: center; }
  .zaehler .rund { width: 48px; height: 48px; }
  .unter { margin: 6px 0 0; color: var(--secondary-text-color); font-size: .9rem; }
  .fehlertext { color: var(--error-color); margin: 0 0 12px; }
  .fuss { display: flex; justify-content: space-between; flex-wrap: wrap; margin-top: 8px; }
  .fuss button { border: 0; background: none; min-height: 44px; padding: 0 4px; color: var(--primary-color); font-weight: 500; }
`

// --- Karte ---------------------------------------------------------------------

class VorratInhalt extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).innerHTML = `<style>${STIL}</style><ha-card></ha-card><dialog></dialog>`
    this._karte = this.shadowRoot.querySelector('ha-card')
    this._dialog = this.shadowRoot.querySelector('dialog')
    this._karte.addEventListener('click', (e) => this._klick(e))
    this._dialog.addEventListener('click', (e) => e.target === this._dialog && this._dialog.close())
    this._zeilen = null
    this._orte = []
    this._beschaeftigt = new Set()
  }

  setConfig(config) {
    if (config.ansicht && !ANSICHTEN[config.ansicht]) throw new Error(`Unbekannte Ansicht „${config.ansicht}“`)
    this._config = { ansicht: 'ablauf', max: 8, ...config }
    this._zeilen = null
    this._ausgeklappt = false
    if (this._v?.hass) this.laden()
  }

  set hass(hass) {
    const alt = this._v.hass
    this._v.hass = hass
    this._karte.classList.toggle('dunkel', !!hass.themes?.darkMode)
    const stand = hass.states[SENSOR]?.state
    if (!alt || stand !== this._stand) {
      this._stand = stand
      this.laden()
    }
  }

  connectedCallback() {
    // Damit „noch 2 Tage“ auch auf einem Dauer-Tablet stimmt
    this._uhr = setInterval(() => this._v?.hass && this.laden(), 10 * 60 * 1000)
    if (this._zeilen && this._v?.hass) this.laden()
  }

  disconnectedCallback() {
    clearInterval(this._uhr)
    clearTimeout(this._meldungUhr)
    if (this._dialog.open) this._dialog.close()
  }

  // Daten holen ---------------------------------------------------------------

  async laden() {
    const lauf = (this._lauf = (this._lauf || 0) + 1)
    try {
      const ergebnis = await this._holen()
      if (lauf !== this._lauf) return
      this._orte = ergebnis.orte
      this._zeilen = ergebnis.zeilen
      this._ort = ergebnis.ort
      this._fehler = null
    } catch (fehler) {
      if (lauf !== this._lauf) return
      this._fehler = fehler.message
    }
    this._zeichnen()
  }

  async _holen() {
    const { ansicht, lagerort, produkte = [] } = this._config
    const v = this._v
    const orte = await v.anfrage('locations')
    const bestand = (p) => ({ p, menge: p.total_quantity })
    if (ansicht === 'lagerort') {
      const ort = lagerort === undefined ? orte[0] : orte.find((o) => o.id === Number(lagerort) || o.name === lagerort)
      if (!ort) throw new Error('Diesen Lagerort gibt es nicht mehr. Bitte in den Karteneinstellungen neu wählen.')
      return { orte, ort, zeilen: (await v.anfrage(`locations/${ort.id}/stock`)).map(bestand) }
    }
    if (ansicht === 'ablauf') {
      const [alle, sensoren] = await Promise.all([v.anfrage('products?in_stock=true'), v.anfrage('ha/sensors')])
      const faellig = new Map()
      for (const s of ['sensor.vorrat_mhd_abgelaufen', 'sensor.vorrat_mhd_bald'])
        for (const x of sensoren[s].attributes.produkte) {
          const bisher = faellig.get(x.id) || { menge: 0, orte: [] }
          faellig.set(x.id, { menge: runden(bisher.menge + x.menge), orte: [...bisher.orte, ...x.lagerorte] })
        }
      const zeilen = alle.filter((p) => faellig.has(p.id)).map((p) => ({ p, ...faellig.get(p.id) }))
      zeilen.sort((a, b) => (a.p.next_best_before || '9').localeCompare(b.p.next_best_before || '9'))
      return { orte, zeilen }
    }
    if (ansicht === 'nachkaufen') {
      const alle = await v.anfrage('products?with_min_stock=true')
      return { orte, zeilen: alle.filter((p) => p.below_min_stock).map(bestand) }
    }
    if (ansicht === 'favoriten') {
      const alle = new Map((await v.anfrage('products')).map((p) => [p.id, p]))
      return { orte, zeilen: produkte.map((id) => alle.get(Number(id))).filter(Boolean).map(bestand) }
    }
    return { orte, zeilen: (await v.anfrage('products?in_stock=true')).map(bestand) }
  }

  // Anzeigen ------------------------------------------------------------------

  _zeichnen() {
    const a = ANSICHTEN[this._config.ansicht]
    const zeilen = this._zeilen
    const max = Number(this._config.max) || 8
    const sichtbar = zeilen && (this._ausgeklappt ? zeilen : zeilen.slice(0, max))
    const titel = this._config.titel || this._ort?.name || a.name
    const icon = (this._ort && ORT_ICONS[this._ort.icon]) || a.icon
    this._karte.style.setProperty('--ort', (this._ort && ORT_FARBEN[this._ort.color]) || 'var(--primary-color)')
    let html = `<div class="kopf"><ha-icon icon="${icon}"></ha-icon><h2>${esc(titel)}</h2>
      ${zeilen?.length ? `<span class="anzahl">${zeilen.length}</span>` : ''}
      <button class="oeffnen" data-tun="app" aria-label="Vorrat-App öffnen">App öffnen</button></div>`
    if (this._meldung) {
      html += `<div class="meldung ${this._meldung.fehler ? 'fehler' : ''}" role="status"><span>${esc(this._meldung.text)}</span>
        ${this._meldung.zurueck ? '<button data-tun="zurueck">Rückgängig</button>' : ''}</div>`
    }
    if (this._fehler) html += `<div class="meldung fehler" role="alert"><span>${esc(this._fehler)}</span><button data-tun="neu">Erneut</button></div>`
    if (!zeilen) html += this._fehler ? '' : '<div class="hinweis">Lädt …</div>'
    else if (!zeilen.length) html += `<div class="hinweis">${a.leer}</div>`
    else {
      html += `<ul>${sichtbar.map((z) => this._zeile(z)).join('')}</ul>`
      if (zeilen.length > max)
        html += `<button class="mehr" data-tun="mehr">${this._ausgeklappt ? 'Weniger anzeigen' : `Alle ${zeilen.length} anzeigen`}</button>`
    }
    this._karte.innerHTML = html
  }

  _zeile({ p, menge: n, orte }) {
    const mhd = mhdText(p.next_best_before, this._v.info?.warntage ?? 3)
    const neben = []
    if (mhd) neben.push(`<span class="${mhd.stufe}">${mhd.text}</span>`)
    if (this._config.ansicht === 'nachkaufen') {
      const min = p.package_amount ? runden(p.min_stock / p.package_amount) : p.min_stock
      neben.push(`<span>mindestens ${menge(min, p.package_amount ? gebinde(p.unit, min) : p.unit)}</span>`)
    } else if (this._config.ansicht !== 'lagerort') {
      const namen = [...new Set(orte || p.batches.map((b) => this._orte.find((o) => o.id === b.location_id)?.name).filter(Boolean))]
      if (namen.length) neben.push(`<span>${esc(namen.join(', '))}</span>`)
    }
    if (!neben.length && p.brand) neben.push(`<span>${esc(p.brand)}</span>`)
    const flaschen = p.package_amount && gemessen(p.unit) && n > 0
      ? `<small>≈ ${menge(Math.round((n / p.package_amount) * 10) / 10)} ${fluessig(p.unit) ? 'Fl.' : 'Pkg.'}</small>` : ''
    const knoepfe = this._config.buchen === false ? '' : `
      <button class="rund" data-tun="aus" data-id="${p.id}" aria-label="${esc(p.name)} ausbuchen" ${n > 0 && !this._beschaeftigt.has(p.id) ? '' : 'disabled'}>−</button>
      <button class="rund" data-tun="ein" data-id="${p.id}" aria-label="${esc(p.name)} einbuchen" ${this._beschaeftigt.has(p.id) ? 'disabled' : ''}>+</button>`
    return `<li><div class="text"><div class="name">${esc(p.name)}</div>${neben.length ? `<div class="neben">${neben.join('')}</div>` : ''}</div>
      <div class="menge">${menge(n, p.unit)}${flaschen}</div>${knoepfe}</li>`
  }

  _melden(meldung) {
    clearTimeout(this._meldungUhr)
    this._meldung = meldung
    this._zeichnen()
    this._meldungUhr = setTimeout(() => {
      this._meldung = null
      this._zeichnen()
    }, 8000)
  }

  _klick(e) {
    const knopf = e.composedPath().find((x) => x.dataset?.tun)
    if (!knopf || knopf.disabled) return
    const zeile = this._zeilen?.find((z) => z.p.id === Number(knopf.dataset.id))
    switch (knopf.dataset.tun) {
      case 'app': return this._appOeffnen()
      case 'neu': return void this.laden()
      case 'mehr':
        this._ausgeklappt = !this._ausgeklappt
        return this._zeichnen()
      case 'zurueck': return void this._rueckgaengig()
      case 'aus': return gemessen(zeile.p.unit) ? this._ausDialog(zeile.p) : void this._ausbuchen(zeile.p, Math.min(1, zeile.p.total_quantity))
      case 'ein': return this._einDialog(zeile.p)
    }
  }

  _appOeffnen() {
    const { slug } = this._v.info || {}
    if (!slug) return
    const panels = this._v.hass.panels || {}
    history.pushState(null, '', panels[slug] ? `/${slug}` : panels.app ? `/app/${slug}` : `/hassio/ingress/${slug}`)
    window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }))
  }

  // Buchen --------------------------------------------------------------------

  async _mitSperre(p, arbeit) {
    if (this._beschaeftigt.has(p.id)) return
    this._beschaeftigt.add(p.id)
    this._zeichnen()
    try {
      await arbeit()
    } catch (fehler) {
      this._melden({ text: fehler.message, fehler: true })
    } finally {
      this._beschaeftigt.delete(p.id)
      await this.laden()
    }
  }

  _ausbuchen(p, n) {
    return this._mitSperre(p, async () => {
      const v = this._v
      const vorher = await v.anfrage(`products/${p.id}`)
      await v.anfrage(`products/${p.id}/consume`, 'POST', { quantity: n, location_id: this._ort?.id ?? null })
      // Ab hier ist gebucht: Klappt der Vergleich nicht, fehlt nur „Rückgängig“
      const nachher = await v.anfrage(`products/${p.id}`).catch(() => null)
      this._melden({
        text: `${menge(n, p.unit)} ${p.name} ausgebucht`,
        zurueck: nachher && { p, teile: entnommen(vorher.batches, nachher.batches) },
      })
    })
  }

  _rueckgaengig() {
    const zurueck = this._meldung?.zurueck
    if (!zurueck) return
    this._meldung = null
    return this._mitSperre(zurueck.p, async () => {
      for (const teil of zurueck.teile) await this._v.anfrage('stock', 'POST', { product_id: zurueck.p.id, ...teil })
      this._melden({ text: `${zurueck.p.name} wieder eingebucht` })
    })
  }

  _ausDialog(p) {
    const da = p.total_quantity
    const rest = restOffen(p.batches[0]?.quantity ?? da, p.package_amount)
    const d = this._dialog
    d.innerHTML = `<h3>${esc(p.name)}</h3><p class="da">${menge(da, p.unit)} da</p>
      <div class="reihe">${PORTIONEN[p.unit].map(([t, n]) => `<button class="chip" data-n="${n}" ${n > da + 1e-9 ? 'disabled' : ''}>${t}</button>`).join('')}</div>
      ${rest !== null ? `<button class="haupt" data-n="${rest}">${gebinde(p.unit)} leer<small>${menge(rest, p.unit)} ausbuchen</small></button>` : ''}
      <form><label class="feld" style="margin-top:14px"><span>Andere Menge in ${p.unit}</span>
        <div class="zaehler"><input class="eingabe" inputmode="decimal" autocomplete="off"><button class="chip">Ausbuchen</button></div></label></form>
      <p class="fehlertext" role="alert" hidden></p>
      <div class="fuss"><button data-n="${da}">Alles ausbuchen</button><button data-zu>Abbrechen</button></div>`
    const los = (n) => {
      d.close()
      void this._ausbuchen(p, n)
    }
    d.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => los(Number(b.dataset.n))))
    d.querySelector('[data-zu]').addEventListener('click', () => d.close())
    d.querySelector('form').addEventListener('submit', (e) => {
      e.preventDefault()
      const n = leseZahl(d.querySelector('input').value)
      if (n && n <= da + 1e-9) return los(n)
      const f = d.querySelector('.fehlertext')
      f.textContent = n ? `Es sind nur ${menge(da, p.unit)} da.` : 'Bitte eine Menge eingeben, z. B. 30.'
      f.hidden = false
    })
    d.showModal()
  }

  _einDialog(p) {
    const inhalt = gemessen(p.unit) ? p.package_amount : null
    const schritt = inhalt ? 1 : p.unit === 'ml' || p.unit === 'g' ? 100 : 1
    const zuletzt = [...p.batches].sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.location_id
    const vorgabe = this._ort?.id ?? zuletzt ?? this._orte[0]?.id
    const plus = (tage, monate = 0) => {
      const h = new Date()
      return iso(new Date(h.getFullYear(), h.getMonth() + monate, h.getDate() + tage))
    }
    const d = this._dialog
    d.innerHTML = `<h3>${esc(p.name)}</h3><p class="da">einbuchen</p><form novalidate>
      <label class="feld"><span>${inhalt ? gebinde(p.unit, 2) : `Menge in ${p.unit}`}</span>
        <div class="zaehler"><button type="button" class="rund" data-s="-1" aria-label="Weniger">−</button>
          <input class="eingabe" name="menge" inputmode="decimal" autocomplete="off" value="${schritt === 1 ? 1 : ''}">
          <button type="button" class="rund" data-s="1" aria-label="Mehr">+</button></div>
        ${inhalt ? '<p class="unter"></p>' : ''}</label>
      <label class="feld"><span>Lagerort</span><select class="eingabe" name="ort">${this._orte.map((o) => `<option value="${o.id}" ${o.id === vorgabe ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>
      <label class="feld" style="margin-bottom:8px"><span>Mindestens haltbar bis (optional)</span>
        <input class="eingabe" name="mhd" inputmode="decimal" autocomplete="off" maxlength="10" placeholder="TT.MM.JJJJ"></label>
      <div class="reihe">${[['3 Tage', plus(3)], ['1 Woche', plus(7)], ['1 Monat', plus(0, 1)]].map(([t, i]) => `<button type="button" class="chip" data-mhd="${deutsch(i)}">${t}</button>`).join('')}</div>
      <p class="fehlertext" role="alert" hidden></p>
      <button class="haupt">Einbuchen</button>
      <div class="fuss"><span></span><button type="button" data-zu>Abbrechen</button></div></form>`
    const form = d.querySelector('form')
    const f = form.elements
    const rechnen = () => {
      const u = d.querySelector('.unter')
      const n = leseZahl(f.menge.value)
      if (u) u.textContent = n ? `= ${menge(runden(n * inhalt), p.unit)}` : ''
    }
    rechnen()
    f.menge.addEventListener('input', rechnen)
    d.querySelectorAll('[data-s]').forEach((b) =>
      b.addEventListener('click', () => {
        f.menge.value = menge(Math.max(schritt, runden((leseZahl(f.menge.value) || 0) + Number(b.dataset.s) * schritt))).replace(/\./g, '')
        rechnen()
      }),
    )
    let mhdAlt = ''
    f.mhd.addEventListener('input', () => {
      const t = f.mhd.value
      // Nur Ziffern getippt → Punkte selbst setzen; eigene Punkte ("1.2.27") bleiben
      if (t.length > mhdAlt.length && /^[\d.]+$/.test(t) && !/(^|\.)\d\./.test(t) && !t.endsWith('.')) {
        const z = t.replace(/\D/g, '').slice(0, 8)
        f.mhd.value = [z.slice(0, 2), z.slice(2, 4), z.slice(4)].filter(Boolean).join('.')
      }
      mhdAlt = f.mhd.value
    })
    d.querySelectorAll('[data-mhd]').forEach((b) => b.addEventListener('click', () => (f.mhd.value = mhdAlt = b.dataset.mhd)))
    d.querySelector('[data-zu]').addEventListener('click', () => d.close())
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      const n = leseZahl(f.menge.value)
      const mhd = leseDatum(f.mhd.value)
      const fehler = !n ? 'Bitte eine Menge eingeben.' : mhd === null ? 'Bitte das Datum als TT.MM.JJJJ eingeben oder leer lassen.' : null
      if (fehler) {
        const t = d.querySelector('.fehlertext')
        t.textContent = fehler
        t.hidden = false
        return
      }
      const gesamt = inhalt ? runden(n * inhalt) : n
      const ort = Number(f.ort.value)
      d.close()
      void this._mitSperre(p, async () => {
        await this._v.anfrage('stock', 'POST', { product_id: p.id, location_id: ort, quantity: gesamt, best_before: mhd || null })
        this._melden({ text: `${inhalt ? `${menge(n)} ${gebinde(p.unit, n)}` : menge(n, p.unit)} ${p.name} eingebucht` })
      })
    })
    d.showModal()
  }
}

// --- Einstellungen im Dashboard-Editor -------------------------------------------

class VorratEditor extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).innerHTML = `<style>${STIL}
      .liste { max-height: 260px; overflow: auto; border: 1px solid var(--divider-color); border-radius: 12px; margin: 8px 0 14px; }
      .liste label, .haken { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; }
      .liste input, .haken input { width: 20px; height: 20px; flex: none; }
      .haken { padding: 0; }
    </style><div></div>`
    this._wurzel = this.shadowRoot.querySelector('div')
  }

  setConfig(config) {
    const neu = JSON.stringify(config)
    if (neu === this._gesendet) return // eigene Änderung kommt zurück: Eingabefeld nicht neu aufbauen
    this._gesendet = neu
    this._config = { ...config }
    this._zeichnen()
  }

  set hass(hass) {
    const erst = !this._v.hass
    this._v.hass = hass
    if (erst) void this._laden()
  }

  async _laden() {
    try {
      ;[this._orte, this._produkte] = await Promise.all([this._v.anfrage('locations'), this._v.anfrage('products')])
    } catch (fehler) {
      this._fehler = fehler.message
    }
    this._zeichnen()
  }

  _aendern(werte) {
    const c = { ...this._config, ...werte }
    for (const k of Object.keys(c)) if (c[k] === '' || c[k] === undefined) delete c[k]
    if (c.ansicht !== 'lagerort') delete c.lagerort
    if (c.ansicht !== 'favoriten') delete c.produkte
    this._config = c
    this._gesendet = JSON.stringify(c)
    this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: c }, bubbles: true, composed: true }))
  }

  _zeichnen() {
    if (!this._config) return
    const c = this._config
    const ansicht = c.ansicht || 'ablauf'
    if (!this._orte) {
      this._wurzel.innerHTML = `<p class="hinweis">${esc(this._fehler || 'Lädt …')}</p>`
      return
    }
    const gewaehlt = (c.produkte || []).map(Number)
    const produkte = [...this._produkte].sort(
      (a, b) => gewaehlt.includes(b.id) - gewaehlt.includes(a.id) || a.name.localeCompare(b.name, 'de'),
    )
    this._wurzel.innerHTML = `
      <label class="feld"><span>Was soll die Karte zeigen?</span><select class="eingabe" data-k="ansicht">
        ${Object.entries(ANSICHTEN).map(([k, a]) => `<option value="${k}" ${k === ansicht ? 'selected' : ''}>${a.name}</option>`).join('')}</select></label>
      ${ansicht === 'lagerort' ? `<label class="feld"><span>Lagerort</span><select class="eingabe" data-k="lagerort">
        ${this._orte.map((o) => `<option value="${o.id}" ${o.id === Number(c.lagerort) || o.name === c.lagerort ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>` : ''}
      ${ansicht === 'favoriten' ? `<div class="feld"><span>Produkte</span><input class="eingabe" type="search" placeholder="Produkt suchen" aria-label="Produkt suchen">
        <div class="liste">${produkte.map((p) => `<label><input type="checkbox" value="${p.id}" ${gewaehlt.includes(p.id) ? 'checked' : ''}><span>${esc(p.name)}</span></label>`).join('')}</div></div>` : ''}
      <label class="feld"><span>Titel (leer = automatisch)</span><input class="eingabe" data-k="titel" value="${esc(c.titel)}"></label>
      <label class="feld"><span>So viele Zeilen zeigen, bevor „Alle anzeigen“ kommt</span><input class="eingabe" data-k="max" type="number" min="1" max="100" value="${esc(c.max ?? 8)}"></label>
      <label class="haken"><input type="checkbox" data-k="buchen" ${c.buchen === false ? '' : 'checked'}><span>Plus und Minus zum Buchen anzeigen</span></label>`
    const w = this._wurzel
    w.querySelector('[data-k=ansicht]').addEventListener('change', (e) => {
      const neu = e.target.value
      this._aendern({ ansicht: neu, ...(neu === 'lagerort' ? { lagerort: this._orte[0]?.id } : {}) })
      this._zeichnen()
    })
    w.querySelector('[data-k=lagerort]')?.addEventListener('change', (e) => this._aendern({ lagerort: Number(e.target.value) }))
    w.querySelector('[data-k=titel]').addEventListener('input', (e) => this._aendern({ titel: e.target.value }))
    w.querySelector('[data-k=max]').addEventListener('input', (e) => this._aendern({ max: Number(e.target.value) || undefined }))
    w.querySelector('[data-k=buchen]').addEventListener('change', (e) => this._aendern({ buchen: e.target.checked ? undefined : false }))
    w.querySelector('input[type=search]')?.addEventListener('input', (e) => {
      const q = e.target.value.toLowerCase()
      w.querySelectorAll('.liste label').forEach((l) => (l.style.display = l.textContent.toLowerCase().includes(q) ? '' : 'none'))
    })
    w.querySelectorAll('.liste input').forEach((i) =>
      i.addEventListener('change', () => {
        const id = Number(i.value)
        const bisher = (this._config.produkte || []).map(Number).filter((x) => x !== id)
        this._aendern({ produkte: i.checked ? [...bisher, id] : bisher })
      }),
    )
  }
}

if (!customElements.get('vorrat-karte-inhalt')) customElements.define('vorrat-karte-inhalt', VorratInhalt)
if (!customElements.get('vorrat-karte-editor')) customElements.define('vorrat-karte-editor', VorratEditor)

let anmeldenFn

export function erstelleKarte(anmelden) {
  anmeldenFn = anmelden
  const el = document.createElement('vorrat-karte-inhalt')
  el._v = new Verbindung(anmelden)
  return el
}

export function erstelleEditor(anmelden = anmeldenFn) {
  const el = document.createElement('vorrat-karte-editor')
  el._v = new Verbindung(anmelden)
  return el
}
