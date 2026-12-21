import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { ConsumeSheet } from '../components/ConsumeSheet'
import { describePackages, openRest, parsePackageAmount } from '../utils/packages'

afterEach(() => cleanup())

describe('Flaschen', () => {
  it('rechnet die angebrochene Flasche aus', () => {
    expect(openRest(1360, 700)).toBe(660)
    expect(openRest(1400, 700)).toBe(700)
    expect(openRest(300, 700)).toBe(300)
    expect(openRest(300, null)).toBeNull()
  })
  it('beschreibt den Bestand in Flaschen', () => {
    expect(describePackages(1400, 'ml', 700)).toBe('2 Flaschen')
    expect(describePackages(1360, 'ml', 700)).toBe('1 Flasche + 1 angebrochene (660 ml)')
    expect(describePackages(300, 'ml', 700)).toBe('1 angebrochene Flasche (300 ml)')
    expect(describePackages(5, 'Stk', 700)).toBeNull()
  })
  it('liest die Packungsgröße', () => {
    expect(parsePackageAmount('0,7 l', 'ml')).toBe(700)
    expect(parsePackageAmount('70 cl', 'ml')).toBe(700)
    expect(parsePackageAmount('6 x 0,33 l', 'ml')).toBeNull()
  })
})

describe('Ausbuchen-Auswahl', () => {
  it('bietet Portionen, „Flasche leer“ und freie Menge', () => {
    const onPick = vi.fn()
    render(<ConsumeSheet title="Gin" unit="ml" packageAmount={700} available={1360} firstBatch={1360} onPick={onPick} onClose={vi.fn()} />)
    fireEvent.click(screen.getByRole('button', { name: '4 cl' }))
    expect(onPick).toHaveBeenLastCalledWith(40)
    fireEvent.click(screen.getByRole('button', { name: /Flasche leer/ }))
    expect(onPick).toHaveBeenLastCalledWith(660)
    fireEvent.change(screen.getByLabelText('Menge in ml'), { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: 'Ausbuchen' }))
    expect(onPick).toHaveBeenLastCalledWith(25)
  })
  it('weist ohne Flaschengröße auf das Eintragen hin', () => {
    render(<ConsumeSheet title="Rum" unit="ml" packageAmount={null} available={500} firstBatch={500} onPick={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByText(/Flaschengröße ein/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Flasche leer/ })).toBeNull()
  })
})
