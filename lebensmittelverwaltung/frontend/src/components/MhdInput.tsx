import { useEffect, useRef, useState } from 'react'

import { formatDate, formatDateDigits, parseGermanDate } from '../utils/format'
import { CalendarIcon } from './Icons'

interface Props {
  /** ISO-Datum oder '' */
  value: string
  onChange: (iso: string) => void
  /** true, solange etwas Unvollständiges/Ungültiges im Feld steht */
  onInvalidChange?: (invalid: boolean) => void
  label?: string
}

/** MHD-Feld zum direkten Eintippen (TT.MM.JJJJ, Zahlentastatur) – leer, nichts
 *  vorausgewählt. Der Kalender-Knopf daneben öffnet auf Wunsch den System-Kalender. */
export function MhdInput({ value, onChange, onInvalidChange, label = 'Mindesthaltbarkeitsdatum' }: Props) {
  const [text, setText] = useState(value ? formatDate(value) : '')
  const [touched, setTouched] = useState(false)
  const pickerRef = useRef<HTMLInputElement>(null)
  const parsed = parseGermanDate(text)
  const invalid = parsed === null

  // Von außen gesetzt (Schnellwahl, „Wie bisher“, Kalender) → Anzeige nachziehen
  useEffect(() => {
    if (value !== (parseGermanDate(text) ?? '')) setText(value ? formatDate(value) : '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  useEffect(() => {
    onInvalidChange?.(invalid)
  }, [invalid, onInvalidChange])

  function handle(raw: string) {
    let next = raw
    // Beim Tippen von Ziffern die Punkte selbst setzen ("241226" → "24.12.26").
    // Setzt der Nutzer eigene Punkte ("1.2.27"), bleibt seine Eingabe, wie sie ist.
    if (raw.length > text.length && /^[\d.]*$/.test(raw)) {
      const ownDots = /(^|\.)\d\./.test(raw) || raw.endsWith('.')
      if (!ownDots) next = formatDateDigits(raw.replace(/\D/g, ''))
    }
    setText(next)
    setTouched(false)
    onChange(parseGermanDate(next) ?? '')
  }

  return (
    <div className="mhd-input">
      <input
        className={`mhd-input__text ${touched && invalid ? 'is-invalid' : ''}`}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        enterKeyHint="done"
        placeholder="TT.MM.JJJJ"
        maxLength={10}
        value={text}
        onChange={(e) => handle(e.target.value)}
        onBlur={() => {
          setTouched(true)
          if (parsed) setText(formatDate(parsed)) // "24.12.26" → "24.12.2026"
        }}
        aria-label={label}
        aria-invalid={touched && invalid}
      />
      <label className="mhd-input__calendar" title="Kalender öffnen">
        <CalendarIcon size={22} />
        <input
          ref={pickerRef}
          type="date"
          tabIndex={-1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onClick={(e) => {
            try {
              e.currentTarget.showPicker?.()
            } catch {
              /* nicht unterstützt – Browser öffnet selbst */
            }
          }}
          aria-label="Kalender öffnen"
        />
      </label>
      {touched && invalid && <p className="mhd-input__error">Bitte als TT.MM.JJJJ eingeben, z. B. 24.12.2026.</p>}
    </div>
  )
}
