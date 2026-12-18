import { useEffect, useRef, useState } from 'react'

import { acceptScannedCode as acceptCode } from '../utils/gtin'
import { TorchIcon } from './Icons'

/**
 * Barcode-Scanner über die Rückkamera.
 *
 * - Android/Chrome: nutzt die native BarcodeDetector-API (schnell, hardwarebeschleunigt)
 * - iOS/Safari und alle anderen: ZXing (reines JavaScript, wird erst bei Bedarf geladen)
 *
 * Kamera funktioniert nur in einem "sicheren Kontext": https:// oder http://localhost.
 */

interface Props {
  onDetected: (code: string) => void
  paused?: boolean
}

type Status = 'starting' | 'running' | 'error'

interface NativeDetector {
  detect(source: CanvasImageSource): Promise<Array<{ rawValue: string }>>
}
interface NativeDetectorCtor {
  new (opts: { formats: string[] }): NativeDetector
  getSupportedFormats(): Promise<string[]>
}

const FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e']

function cameraErrorMessage(err: unknown): string {
  if (!window.isSecureContext) {
    return 'Die Kamera braucht eine sichere Verbindung (https). Unter „Kamera einrichten“ steht, wie das auf diesem Handy einmalig klappt.'
  }
  const name = (err as { name?: string })?.name
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Kamerazugriff wurde nicht erlaubt. Erlaube die Kamera in den Browser-Einstellungen und lade die Seite neu.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Keine passende Kamera gefunden.'
    case 'NotReadableError':
      return 'Die Kamera wird gerade von einer anderen App verwendet.'
    default:
      return 'Die Kamera konnte nicht gestartet werden.'
  }
}

export function BarcodeScanner({ onDetected, paused = false }: Props) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const [status, setStatus] = useState<Status>('starting')
  const [error, setError] = useState<string | null>(null)
  const [torchAvailable, setTorchAvailable] = useState(false)
  const [torchOn, setTorchOn] = useState(false)
  const trackRef = useRef<MediaStreamTrack | null>(null)
  const pausedRef = useRef(paused)
  const onDetectedRef = useRef(onDetected)
  pausedRef.current = paused
  onDetectedRef.current = onDetected

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | null = null
    let stopDecoder: (() => void) | null = null
    let lastCode = ''
    let lastAt = 0

    const report = (raw: string) => {
      if (pausedRef.current || stopped) return
      const code = acceptCode(raw)
      if (!code) return
      const now = Date.now()
      if (code === lastCode && now - lastAt < 2500) return
      lastCode = code
      lastAt = now
      navigator.vibrate?.(40)
      onDetectedRef.current(code)
    }

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError(cameraErrorMessage(null))
        setStatus('error')
        return
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        })
      } catch (err) {
        setError(cameraErrorMessage(err))
        setStatus('error')
        return
      }
      if (stopped) {
        stream.getTracks().forEach((t) => t.stop())
        return
      }
      const video = videoRef.current!
      const track = stream.getVideoTracks()[0]
      trackRef.current = track
      const caps = (track.getCapabilities?.() ?? {}) as MediaTrackCapabilities & { torch?: boolean }
      setTorchAvailable(Boolean(caps.torch))

      const Native = (window as unknown as { BarcodeDetector?: NativeDetectorCtor }).BarcodeDetector
      let useNative = false
      if (Native) {
        try {
          const supported = await Native.getSupportedFormats()
          useNative = FORMATS.some((f) => supported.includes(f))
        } catch {
          useNative = false
        }
      }

      if (useNative && Native) {
        video.srcObject = stream
        await video.play().catch(() => undefined)
        const detector = new Native({ formats: FORMATS })
        let timer = 0
        const loop = async () => {
          if (stopped) return
          if (!pausedRef.current && video.readyState >= 2) {
            try {
              const found = await detector.detect(video)
              if (found[0]) report(found[0].rawValue)
            } catch {
              /* einzelner Frame fehlgeschlagen – ignorieren */
            }
          }
          timer = window.setTimeout(loop, 120)
        }
        void loop()
        stopDecoder = () => window.clearTimeout(timer)
      } else {
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
          import('@zxing/browser'),
          import('@zxing/library'),
        ])
        const hints = new Map()
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
        ])
        hints.set(DecodeHintType.TRY_HARDER, true)
        const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 100 })
        if (stopped) return
        const controls = await reader.decodeFromStream(stream, video, (result) => {
          if (result) report(result.getText())
        })
        stopDecoder = () => controls.stop()
      }
      if (!stopped) setStatus('running')
    }

    void start()
    return () => {
      stopped = true
      stopDecoder?.()
      stream?.getTracks().forEach((t) => t.stop())
      trackRef.current = null
    }
  }, [])

  const toggleTorch = async () => {
    const track = trackRef.current
    if (!track) return
    try {
      await track.applyConstraints({ advanced: [{ torch: !torchOn } as MediaTrackConstraintSet] })
      setTorchOn(!torchOn)
    } catch {
      setTorchAvailable(false)
    }
  }

  return (
    <div className="scanner">
      <video ref={videoRef} className="scanner__video" playsInline muted autoPlay />
      {status !== 'error' && (
        <div className="scanner__frame" aria-hidden="true">
          <span className="scanner__laser" />
        </div>
      )}
      {status === 'starting' && <p className="scanner__hint">Kamera wird gestartet …</p>}
      {status === 'running' && <p className="scanner__hint">Barcode in den Rahmen halten</p>}
      {status === 'error' && (
        <div className="scanner__error" role="alert">
          <p>{error}</p>
          {!window.isSecureContext && (
            <a className="primary-button primary-button--compact scanner__setup" href="#/einrichtung">
              Kamera einrichten
            </a>
          )}
        </div>
      )}
      {torchAvailable && (
        <button
          className={`scanner__torch ${torchOn ? 'is-on' : ''}`}
          onClick={toggleTorch}
          aria-label={torchOn ? 'Licht aus' : 'Licht an'}
          aria-pressed={torchOn}
        >
          <TorchIcon />
        </button>
      )}
    </div>
  )
}
