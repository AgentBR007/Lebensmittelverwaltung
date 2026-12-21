import { describe, expect, it } from 'vitest'

import { formatDateDigits, parseGermanDate } from '../utils/format'

describe('MHD eintippen', () => {
  it('setzt Punkte automatisch', () => {
    expect(formatDateDigits('2')).toBe('2')
    expect(formatDateDigits('241')).toBe('24.1')
    expect(formatDateDigits('24122026')).toBe('24.12.2026')
  })
  it('versteht übliche Schreibweisen', () => {
    expect(parseGermanDate('24.12.2026')).toBe('2026-12-24')
    expect(parseGermanDate('24.12.26')).toBe('2026-12-24')
    expect(parseGermanDate('241226')).toBe('2026-12-24')
    expect(parseGermanDate('1.2.27')).toBe('2027-02-01')
    expect(parseGermanDate('')).toBe('')
  })
  it('lehnt Unvollständiges und Unmögliches ab', () => {
    expect(parseGermanDate('24.12')).toBeNull()
    expect(parseGermanDate('24.12.202')).toBeNull()
    expect(parseGermanDate('31.02.2027')).toBeNull()
    expect(parseGermanDate('32.01.2027')).toBeNull()
  })
})
