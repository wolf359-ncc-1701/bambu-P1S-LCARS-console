/* Pure input rules for LKeypad: integer mode (decimals = 0) and decimal mode (decimals > 0). */

export const formatKeypadInit = (value: number | undefined, decimals: number): string => {
  if (value === undefined || !Number.isFinite(value)) return ''
  const d = Math.max(0, Math.floor(decimals))
  return d > 0 ? String(Number(value.toFixed(d))) : String(Math.round(value))
}

export const defaultKeypadMaxLen = (max: number, decimals: number): number => {
  const d = Math.max(0, Math.floor(decimals))
  if (d === 0) return 3
  return Math.max(2, String(Math.floor(Math.abs(max))).length) + 1 + d
}

export const canPressDot = (state: { value: string, fresh: boolean, maxLen: number, decimals: number }): boolean => {
  if (state.decimals <= 0) return false
  if (state.fresh) return state.maxLen >= 2
  if (state.value.includes('.')) return false
  if (state.value === '') return state.maxLen >= 2
  return state.value.length + 1 < state.maxLen
}

export const stepKeypad = (
  state: { value: string, fresh: boolean, maxLen: number, decimals: number },
  key: string,
): { value: string, fresh: boolean } => {
  const { maxLen, decimals } = state
  if (state.fresh) {
    if (key === '<') return { value: '', fresh: false }
    if (key === '.') return canPressDot(state) ? { value: '0.', fresh: false } : { value: state.value, fresh: true }
    return { value: key, fresh: false }
  }
  if (key === '<') return { value: state.value.slice(0, -1), fresh: false }
  if (key === '.') {
    if (!canPressDot(state)) return { value: state.value, fresh: false }
    return { value: state.value === '' ? '0.' : `${state.value}.`, fresh: false }
  }
  const dot = state.value.indexOf('.')
  if (dot >= 0) {
    if (state.value.length - dot - 1 >= decimals || state.value.length >= maxLen) {
      return { value: state.value, fresh: false }
    }
    return { value: state.value + key, fresh: false }
  }
  if (state.value === '0') return { value: key, fresh: false }
  if (state.value.length >= maxLen) return { value: state.value, fresh: false }
  return { value: state.value + key, fresh: false }
}

export const keypadValid = (
  value: string,
  min: number,
  max: number,
  decimals: number,
): { outOfRange: boolean, canSet: boolean } => {
  if (value === '') return { outOfRange: false, canSet: false }
  const incomplete = value.endsWith('.')
  const n = Number(value)
  if (!Number.isFinite(n)) return { outOfRange: false, canSet: false }
  const outOfRange = n < min || n > max
  const dot = value.indexOf('.')
  const tooManyDecimals = dot >= 0 && (decimals <= 0 || value.length - dot - 1 > decimals)
  return { outOfRange, canSet: !incomplete && !tooManyDecimals && !outOfRange }
}
