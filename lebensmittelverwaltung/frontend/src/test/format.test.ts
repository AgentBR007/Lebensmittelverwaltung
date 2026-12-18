import { describe, expect, it } from 'vitest'

import {
  addDays,
  daysUntil,
  expiryLabel,
  expiryLevel,
  formatDate,
  formatQuantity,
  parseQuantity,
  toIsoDate,
} from '../utils/format'

const today = new Date(2026, 11, 18) // 18.12.2026

describe('Mengen im deutschen Format', () => {
  it('formatiert mit Komma', () => {
    expect(formatQuantity(1.5, 'kg')).toBe('1,5 kg')
    expect(formatQuantity(2, 'Stk')).toBe('2 Stk')
    expect(formatQuantity(1250)).toBe('1.250')
  })
  it('liest Komma und Punkt', () => {
    expect(parseQuantity('1,5')).toBe(1.5)
    expect(parseQuantity('2')).toBe(2)
    expect(parseQuantity(' 0.25 ')).toBe(0.25)
  })
  it('lehnt Ungültiges ab', () => {
    expect(parseQuantity('0')).toBeNull()
    expect(parseQuantity('-1')).toBeNull()
    expect(parseQuantity('abc')).toBeNull()
    expect(parseQuantity('')).toBeNull()
  })
})

describe('Datum im deutschen Format', () => {
  it('zeigt TT.MM.JJJJ', () => {
    expect(formatDate('2026-12-24')).toBe('24.12.2026')
  })
  it('rechnet ohne Zeitzonenfehler', () => {
    expect(toIsoDate(addDays(today, 14))).toBe('2027-01-01')
    expect(daysUntil('2026-12-20', today)).toBe(2)
  })
  it('bewertet das MHD', () => {
    expect(expiryLevel('2026-12-17', today)).toBe('expired')
    expect(expiryLevel('2026-12-21', today)).toBe('soon')
    expect(expiryLevel('2027-01-10', today)).toBe('ok')
    expect(expiryLabel('2026-12-18', today)).toBe('MHD heute')
    expect(expiryLabel('2026-12-19', today)).toBe('MHD morgen')
    expect(expiryLabel('2026-12-16', today)).toBe('seit 2 Tagen abgelaufen')
    expect(expiryLabel('2027-02-01', today)).toBe('MHD 01.02.2027')
  })
})
