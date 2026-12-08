import { describe, expect, it } from 'vitest'
import { canPressDot, defaultKeypadMaxLen, formatKeypadInit, keypadValid, stepKeypad } from './keypad'

describe('keypad decimal & integer input', () => {
  it('formats initial values according to decimals', () => {
    expect(formatKeypadInit(42.5, 1)).toBe('42.5')
    expect(formatKeypadInit(42.0, 1)).toBe('42')
    expect(formatKeypadInit(42.6, 0)).toBe('43')
    expect(formatKeypadInit(undefined, 1)).toBe('')
    expect(formatKeypadInit(Number.NaN, 1)).toBe('')
  })

  it('computes default maxLen', () => {
    expect(defaultKeypadMaxLen(300, 0)).toBe(3)
    expect(defaultKeypadMaxLen(80, 1)).toBe(4)
  })

  it('replaces fresh value and steps through decimal entry', () => {
    const maxLen = defaultKeypadMaxLen(80, 1)
    let st = { value: formatKeypadInit(42.5, 1), fresh: true, maxLen, decimals: 1 }

    // typing first digit replaces fresh value
    st = { ...st, ...stepKeypad(st, '3') }
    expect(st.value).toBe('3')
    expect(st.fresh).toBe(false)

    st = { ...st, ...stepKeypad(st, '.') }
    expect(st.value).toBe('3.')
    expect(canPressDot(st)).toBe(false)

    st = { ...st, ...stepKeypad(st, '5') }
    expect(st.value).toBe('3.5')

    // extra decimal digit blocked (decimals: 1)
    st = { ...st, ...stepKeypad(st, '9') }
    expect(st.value).toBe('3.5')
  })

  it('handles dot on fresh or zero values and backspace recovery', () => {
    const base = { value: '45', fresh: true, maxLen: 4, decimals: 1 }
    let st = { ...base, ...stepKeypad(base, '.') }
    expect(st.value).toBe('0.')
    st = { ...st, ...stepKeypad(st, '5') }
    expect(st.value).toBe('0.5')

    // zero handling
    const zero = { value: '0', fresh: false, maxLen: 4, decimals: 1 }
    expect(stepKeypad(zero, '.').value).toBe('0.')
    expect(stepKeypad(zero, '5').value).toBe('5')

    // second dot ignored, deleting dot re-enables dot
    let twoDots = { value: '4.', fresh: false, maxLen: 4, decimals: 1 }
    expect(stepKeypad(twoDots, '.').value).toBe('4.')
    twoDots = { ...twoDots, ...stepKeypad(twoDots, '<') }
    expect(twoDots.value).toBe('4')
    expect(canPressDot(twoDots)).toBe(true)
  })

  it('refuses dot when no room for a fractional digit or in integer mode', () => {
    const full = { value: '456', fresh: false, maxLen: 4, decimals: 1 }
    expect(canPressDot(full)).toBe(false)
    expect(stepKeypad(full, '.').value).toBe('456')

    const intMode = { value: '45', fresh: false, maxLen: 3, decimals: 0 }
    expect(canPressDot(intMode)).toBe(false)
    expect(stepKeypad(intMode, '.').value).toBe('45')
  })

  it('validates decimal strings and trailing dots', () => {
    expect(keypadValid('42.5', 0, 80, 1)).toEqual({ outOfRange: false, canSet: true })
    expect(keypadValid('42.', 0, 80, 1)).toEqual({ outOfRange: false, canSet: false })
    expect(keypadValid('80.1', 0, 80, 1)).toEqual({ outOfRange: true, canSet: false })
    expect(keypadValid('80.0', 0, 80, 1)).toEqual({ outOfRange: false, canSet: true })
    expect(keypadValid('', 0, 80, 1)).toEqual({ outOfRange: false, canSet: false })
  })
})
