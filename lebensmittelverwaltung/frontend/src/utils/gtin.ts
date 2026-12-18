// Prüfziffer nach GS1 für EAN-8, UPC-A, EAN-13, GTIN-14 (identisch zu backend/app/gtin.py)

export function normalizeBarcode(raw: string): string {
  return raw.replace(/[\s-]/g, '')
}

export function isValidGtin(raw: string): boolean {
  const code = normalizeBarcode(raw)
  if (!/^\d+$/.test(code) || ![8, 12, 13, 14].includes(code.length)) return false
  const digits = code.split('').map(Number)
  const check = digits.pop()!
  let total = 0
  digits.reverse().forEach((d, i) => {
    total += d * (i % 2 === 0 ? 3 : 1)
  })
  return (10 - (total % 10)) % 10 === check
}

/** UPC-E (8 Stellen, Nummernsystem 0/1) in UPC-A (12 Stellen) umwandeln; sonst null */
export function expandUpcE(code: string): string | null {
  if (!/^[01]\d{7}$/.test(code)) return null
  const ns = code[0]
  const d = code.slice(1, 7)
  const check = code[7]
  const last = d[5]
  let body: string
  if ('012'.includes(last)) body = d.slice(0, 2) + last + '0000' + d.slice(2, 5)
  else if (last === '3') body = d.slice(0, 3) + '00000' + d.slice(3, 5)
  else if (last === '4') body = d.slice(0, 4) + '00000' + d[4]
  else body = d.slice(0, 5) + '0000' + last
  const upcA = ns + body + check
  return isValidGtin(upcA) ? upcA : null
}

/** Nur Codes mit gültiger Prüfziffer annehmen (schützt vor Fehllesungen).
 *  UPC-E wird in die volle UPC-A-Form umgewandelt. */
export function acceptScannedCode(raw: string): string | null {
  const code = raw.trim()
  if (!/^\d{8}$/.test(code) && !/^\d{12,14}$/.test(code)) return null
  if (isValidGtin(code)) return code
  return code.length === 8 ? expandUpcE(code) : null
}
