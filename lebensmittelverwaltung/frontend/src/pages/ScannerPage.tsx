import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { BarcodeScanner } from '../components/BarcodeScanner'
import { CloseIcon, KeyboardIcon } from '../components/Icons'
import { isValidGtin, normalizeBarcode } from '../utils/gtin'

type Mode = 'in' | 'out' | 'move'

export function ScannerPage() {
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const modus = params.get('modus')
  const mode: Mode = modus === 'aus' ? 'out' : modus === 'umlagern' ? 'move' : 'in'
  const ort = params.get('ort')
  const [manual, setManual] = useState(false)
  const [code, setCode] = useState('')
  const [codeError, setCodeError] = useState<string | null>(null)
  const [paused, setPaused] = useState(false)

  const go = (barcode: string) => {
    setPaused(true)
    const next = new URLSearchParams()
    if (ort) next.set('ort', ort)
    if (mode === 'out') next.set('modus', 'aus')
    if (mode === 'move') next.set('modus', 'umlagern')
    navigate(`/barcode/${barcode}?${next}`, { replace: true })
  }

  const setMode = (m: Mode) => {
    const next = new URLSearchParams(params)
    if (m === 'out') next.set('modus', 'aus')
    else if (m === 'move') next.set('modus', 'umlagern')
    else next.delete('modus')
    setParams(next, { replace: true })
  }

  const submitManual = (e: FormEvent) => {
    e.preventDefault()
    const c = normalizeBarcode(code)
    if (!isValidGtin(c)) {
      setCodeError('Dieser Barcode ist ungültig. Bitte alle Ziffern prüfen.')
      return
    }
    go(c)
  }

  return (
    <main className="page page--scanner">
      <BarcodeScanner onDetected={go} paused={paused || manual} />

      <div className="scanner-top">
        <button className="icon-button icon-button--glass" aria-label="Scanner schließen" onClick={() => navigate('/', { replace: true })}>
          <CloseIcon />
        </button>
        <div className="mode-switch" role="radiogroup" aria-label="Modus">
          <button role="radio" aria-checked={mode === 'in'} className={mode === 'in' ? 'is-selected' : ''} onClick={() => setMode('in')}>
            Einbuchen
          </button>
          <button role="radio" aria-checked={mode === 'out'} className={mode === 'out' ? 'is-selected' : ''} onClick={() => setMode('out')}>
            Ausbuchen
          </button>
          <button role="radio" aria-checked={mode === 'move'} className={mode === 'move' ? 'is-selected' : ''} onClick={() => setMode('move')}>
            Umlagern
          </button>
        </div>
      </div>

      <div className="scanner-bottom">
        {manual ? (
          <form className="manual-entry" onSubmit={submitManual}>
            <input
              autoFocus
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="Barcode-Ziffern"
              value={code}
              onChange={(e) => {
                setCode(e.target.value)
                setCodeError(null)
              }}
              aria-label="Barcode eingeben"
            />
            <button className="primary-button primary-button--compact" type="submit">
              Suchen
            </button>
            {codeError && <p className="manual-entry__error">{codeError}</p>}
            <button type="button" className="text-button text-button--light" onClick={() => setManual(false)}>
              Zurück zur Kamera
            </button>
          </form>
        ) : (
          <button className="glass-button" onClick={() => setManual(true)}>
            <KeyboardIcon size={20} />
            Barcode eintippen
          </button>
        )}
      </div>
    </main>
  )
}
