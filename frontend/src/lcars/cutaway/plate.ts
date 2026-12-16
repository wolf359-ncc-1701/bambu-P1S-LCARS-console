import type { CutawayId, CutawayReading } from '../cutawayTelemetry'
import { sequence } from './anchors'
import { assembly } from './assembly'
import { group, ink as c, label, n, path, place, rect, repeat, ring, solid, use } from './drawing'
import { cornerTicks, frame, grey, grid, profile } from './frame'
import type { Callout, Layout } from './layout'
import { captions, type Translator } from './lexicon'
import { bloom, materials } from './materials'
import { sections } from './sections'

export const isFan = (key: CutawayId) => key === 'aux' || key === 'part' || key === 'exhaust'

export function notation(id: CutawayId, reading: CutawayReading, t: Translator) {
  const { value, target, reason, source, state } = reading
  const fan = isFan(id)
  const unit = fan ? '%' : '°C'
  const ready = value != null && Number.isFinite(value)
  const digits = ready ? value.toFixed(fan ? 0 : 1) : '—'
  const requested = target != null && Number.isFinite(target) && !fan ? target.toFixed(1) + '°' : ''
  const condition = reason ? t(reason) : t(state)
  const note = !ready ? condition : requested ? t('target') + '  ' + requested :
    fan ? t('level') : source === 'external' ? t('external') : condition
  const origin = source === 'none' ? condition : t(source)
  const text = ready ? `${t(id)}   ${digits}${unit}   ${note}` + (note === condition ? '' : '   ' + condition)
    : t(id) + '   ' + condition
  return { digits, unit, condition, origin, note, text, ready }
}

function register(row: Callout, t: Translator) {
  const { id, left, centre, code, row: {x, w} } = row
  const stem = left ? x : x + w - 73
  const start = left ? x + 91 : x + w - 91
  const side = left ? 'start' : 'end'
  const far = left ? x + w - 10 : x + 10
  const dir = left ? 1 : -1
  const valueEnd = left ? x + w - 78 : x + w - 170
  const inside = left ? x + w : x
  const fan = isFan(id)
  return group(
    rect(stem, -86, 73, 172, 'currentColor') +
    label(stem + 59, 66, code, 33, '#000', 'end') +
    rect(stem + 11, -74, 10, 10, '#000') +
    repeat(3, i => rect(stem + 30, -73 + i * 8, i === 0 ? 30 : 22, 3.2, '#000')) +
    rect(left ? x + 80 : x, -86, w - 80, 7, grey.dim) +
    rect(left ? start - 11 : start - 48, -86, 58, 7, 'currentColor') +
    label(start, -39, t(id), 34, grey.bright, side) +
    label(far, -40, '', 24, grey.text, left ? 'end' : 'start', 'class="p1-status p1-small"') +
    label(valueEnd, 40, '—', 77, 'currentColor', 'end', 'class="p1-digits"') +
    label(valueEnd + 8, 39, fan ? '%' : '°C', 36, grey.text) +
    (fan ? group(repeat(10, i =>
      rect(start + dir * i * 14 - (left ? 0 : 8), 69 - i * 1.45, 9, 8 + i * 1.45, grey.dim)), 'class="p1-meter"')
      : path(`M${start} 62h${dir * 40}m${dir * 6} 0h${dir * 14}`, 'currentColor', 6)) +
    label(far, 77, '', 27, grey.text, left ? 'end' : 'start', 'class="p1-note p1-small"') +
    solid(`M${inside} 0l${-dir * 13} -9v18Z`, 'currentColor', 'class="p1-wedge"') +
    path(`M${stem + 12} -21h20v29M${stem + 59} 8H${stem + 40}V-21`, '#000', 3, 'none', 'class="p1-regmark"'),
  `transform="translate(0 ${centre})" data-register="${id}" class="p1-register"`)
}

function overlay(row: Callout) {
  const { probe: [u, v], id, code, left, centre, leader, row: box } = row
  const dir = left ? -1 : 1
  const pos = left ? box.x + box.w + 32 : box.x - 32
  return group(
    profile(leader) + path(leader, 'currentColor', 2.8, 'none', 'class="p1-pulse" pathLength="1"') +
    place(pos, centre,
      rect(-19, -16, 38, 32, '#000', 'currentColor', 1.5) +
      label(0, 9, code, 21, 'currentColor', 'middle')) +
    place(u, v,
      group(bloom(0, 0, 67, 67, true, .66), 'class="p1-active-only"') +
      ring(16, '#000', '#020a10', 4, 'fill-opacity=".48"') + ring(15.5, 'none', 'currentColor', 2.6) +
      ring(5, c.core) + rect(dir * 24 - 4, -3, 8, 6, 'currentColor') +
      group(cornerTicks(27), 'class="p1-active-only"')),
  `class="p1-lead" data-lead="${id}"`)
}

function enlargement(layout: Layout, row: Callout, t: Translator) {
  const { mid } = layout
  const { id, code } = row
  const anchors = sections[id].marks
  const mag = 2.19
  const pins = anchors.map(([mx, my], i) => {
    const top = i !== 2
    const dir = i === 0 ? -1 : 1
    const x = n(mx * mag), y = n(my * mag)
    const leg = top ? -293 : 293
    const margin = top ? 449 : 375
    const kink = n(x + dir * Math.min(42, margin - 16 - Math.abs(x)))
    const text = captions[id][i]
    return profile(`M${x} ${y}V${leg + (top ? 42 : -42)}L${kink} ${leg}H${dir * margin}`) +
      place(x, y, ring(9, '#000', c.fire, 2.2) + ring(3.5, c.pearl)) +
      rect(dir * margin - 4, leg - 4, 8, 8, c.ice) +
      label(dir * (margin - 1), leg + (top ? -16 : 48), t(text), 38, c.ice, top && i === 0 ? 'start' : 'end')
  }).join('')
  return group(
    label(0, -416, 'SEC   /   ' + code, 26, grey.text, 'middle') +
    label(0, -353, t(id), 60, c.fire, 'middle') +
    group(cornerTicks(238), 'transform="scale(1.68 1)" color="#45819c"') +
    place(0, 0, use('detail-' + id), mag) +
    pins +
    label(-375, 310, '', 62, c.fire, 'start', 'data-detail-digits=""') +
    label(-375, 356, '', 30, grey.bright, 'start', 'data-detail-status=""') +
    label(0, 409, t('schematic'), 27, grey.text, 'middle'),
  `class="p1-section" transform="translate(${mid} 538)" data-section="${id}" color="#ff9c73"`)
}

export function plate(layout: Layout, t: Translator, demo: boolean, embedded: boolean) {
  const { w, mid, rows, detail } = layout
  const defs = materials() + sequence.map(id => group(sections[id].paint(), `id="p1-detail-${id}"`)).join('')
  return `<svg class="p1-ink" width="100%" height="100%" viewBox="0 0 ${w} 1080" xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" aria-hidden="true"><defs>${defs}</defs>` +
    grid(layout) +
    group(place(mid, 0, assembly()) + rows.map(overlay).join(''), 'class="p1-overview"') +
    group(rows.map(r => enlargement(layout, r, t)).join(''), 'class="p1-details"') +
    frame(layout, t, demo, embedded) +
    rows.map(r => register(r, t)).join('') +
    // The miniature is a switch to a different scale, not a second source of geometry.
    place((detail + 16) / 2, 905, sequence.map(id =>
      group(use('detail-' + id), `class="p1-mini" data-mini="${id}"`)).join(''), .99) +
    '</svg>'
}
