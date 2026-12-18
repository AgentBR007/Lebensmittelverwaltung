import { describe, expect, it } from 'vitest'

import { acceptScannedCode, expandUpcE, isValidGtin } from '../utils/gtin'

describe('Barcode-Prüfung', () => {
  it('erkennt gültige EAN/UPC', () => {
    for (const c of ['3017624010701', '4006381333931', '96385074', '036000291452']) {
      expect(isValidGtin(c)).toBe(true)
    }
  })
  it('lehnt falsche Prüfziffer ab', () => {
    expect(isValidGtin('3017624010702')).toBe(false)
    expect(isValidGtin('123')).toBe(false)
  })
  it('wandelt UPC-E in UPC-A um', () => {
    expect(expandUpcE('04252614')).toBe('042100005264')
    expect(acceptScannedCode('04252614')).toBe('042100005264')
  })
  it('nimmt nur sinnvolle Scans an', () => {
    expect(acceptScannedCode('4006381333931')).toBe('4006381333931')
    expect(acceptScannedCode('4006381333932')).toBeNull()
    expect(acceptScannedCode('hello')).toBeNull()
  })
})
