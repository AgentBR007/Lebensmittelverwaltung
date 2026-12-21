import { useEffect, useState, type FormEvent } from 'react'

import { formatQuantity, parseQuantity } from '../utils/format'
import { openRest, packageWord, pourOptions } from '../utils/packages'

interface Props {
  title: string
  unit: string
  packageAmount: number | null | undefined
  /** Menge, die hier ausgebucht werden kann */
  available: number
  /** Menge der ersten (ältesten) Charge – darin steckt die angebrochene Flasche */
  firstBatch: number
  onPick: (amount: number) => void
  onClose: () => void
}

/** Ausbuchen bei ml/g-Produkten: Portion, „Flasche leer“, alles oder freie Menge */
export function ConsumeSheet({ title, unit, packageAmount, available, firstBatch, onPick, onClose }: Props) {
  const [custom, setCustom] = useState('')
  const [error, setError] = useState<string | null>(null)
  const rest = openRest(firstBatch, packageAmount)
  const word = packageWord(unit)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  function submit(e: FormEvent) {
    e.preventDefault()
    const n = parseQuantity(custom)
    if (n === null || n <= 0) return setError('Bitte eine Menge eingeben, z. B. 30 oder 2,5.')
    if (n > available + 1e-9) return setError(`Es sind nur ${formatQuantity(available, unit)} da.`)
    onPick(n)
  }

  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`${title} ausbuchen`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet__head">
          <h2>{title}</h2>
          <span className="muted">{formatQuantity(available, unit)} da</span>
        </div>

        <div className="sheet__pours">
          {pourOptions(unit).map(([label, amount]) => (
            <button key={label} type="button" className="pour-chip" disabled={amount > available + 1e-9} onClick={() => onPick(amount)}>
              {label}
            </button>
          ))}
        </div>

        {rest !== null ? (
          <button type="button" className="primary-button primary-button--out sheet__empty" onClick={() => onPick(rest)}>
            {word} leer <span className="sheet__sub">{formatQuantity(rest, unit)} ausbuchen</span>
          </button>
        ) : (
          <p className="muted sheet__tip">
            Tipp: Trag unter „Produkt bearbeiten“ die {word}ngröße ein, dann gibt es hier „{word} leer“.
          </p>
        )}

        <form className="sheet__custom" onSubmit={submit} noValidate>
          <label className="min-stock-form__input">
            <input
              inputMode="decimal"
              placeholder="Andere Menge"
              value={custom}
              onChange={(e) => {
                setCustom(e.target.value)
                setError(null)
              }}
              aria-label={`Menge in ${unit}`}
            />
            <span>{unit}</span>
          </label>
          <button type="submit" className="secondary-button sheet__go">
            Ausbuchen
          </button>
        </form>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}

        <div className="sheet__foot">
          {available - (rest ?? 0) > 1e-9 && (
            <button type="button" className="text-button" onClick={() => onPick(available)}>
              Alles ausbuchen ({formatQuantity(available, unit)})
            </button>
          )}
          <button type="button" className="text-button" onClick={onClose}>
            Abbrechen
          </button>
        </div>
      </div>
    </div>
  )
}
