import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

/**
 * Merkt sich pro Verlaufseintrag Scrollposition und Suchtext, damit man beim
 * Zurückgehen wieder an derselben Stelle der Liste landet.
 */

const positions = new Map<string, number>()
const texts = new Map<string, string>()

/** So lange wird gewartet, bis die Liste geladen und wieder lang genug ist */
const RESTORE_MS = 5000

/** Direkt aufgerufene Adressen haben alle den Schlüssel "default", deshalb gehört der Pfad dazu */
function useEntryKey(): string {
  const { key, pathname } = useLocation()
  return `${key} ${pathname}`
}

export function ScrollMemory() {
  const { pathname } = useLocation()
  const key = useEntryKey()
  const type = useNavigationType()
  const current = useRef({ key, pathname })
  const restoring = useRef(false)

  useEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    const onScroll = () => {
      if (!restoring.current) positions.set(current.current.key, window.scrollY)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  useLayoutEffect(() => {
    const samePage = current.current.pathname === pathname
    current.current = { key, pathname }

    if (type !== 'POP') {
      // Neue Seite beginnt oben. Nur Filter geändert (gleiche Seite): Position behalten
      if (!samePage) window.scrollTo(0, 0)
      positions.set(key, window.scrollY)
      return
    }

    const target = positions.get(key) ?? 0
    const started = Date.now()
    let frame = 0
    restoring.current = true
    const stop = () => {
      restoring.current = false
      cancelAnimationFrame(frame)
      for (const e of ['touchstart', 'wheel', 'keydown'] as const) window.removeEventListener(e, stop)
    }
    const attempt = () => {
      const max = document.documentElement.scrollHeight - window.innerHeight
      window.scrollTo(0, Math.min(target, Math.max(0, max)))
      if (max >= target || Date.now() - started > RESTORE_MS) stop()
      else frame = requestAnimationFrame(attempt)
    }
    // Wer selbst scrollt oder tippt, wird nicht mehr verschoben
    for (const e of ['touchstart', 'wheel', 'keydown'] as const) window.addEventListener(e, stop, { passive: true })
    attempt()
    return stop
  }, [key, pathname, type])

  return null
}

/** Wie useState für Suchfelder, der Text ist beim Zurückgehen aber noch da. */
export function useRememberedText(initial = '') {
  const key = useEntryKey()
  const [text, setText] = useState(() => texts.get(key) ?? initial)
  useEffect(() => {
    texts.set(key, text)
  }, [key, text])
  return [text, setText] as const
}
