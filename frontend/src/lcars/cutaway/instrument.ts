/** Standalone drawing and interaction. All application imports are type-only.
 * The host supplies immutable snapshots and two explicit navigation callbacks.
 * No store, network, native bridge, clock or printer command is reachable here. */
import type { CutawayId, CutawayReading } from '../cutawayTelemetry'
import { sequence } from './anchors'
import { diagramLayout, type Action, type Box } from './layout'
import { language, translate } from './lexicon'
import { notation, plate } from './plate'

export type Readings = Record<CutawayId, CutawayReading>
export interface Options {
  width: number
  lang: string
  demo: boolean
  embedded: boolean
  onBack: () => void
  onPanel: (id: CutawayId) => void
  onTap?: () => void
}
export interface View {
  selected: CutawayId
  enlarged: boolean
  glass: boolean
  optics: boolean
  depth: boolean
}
export const defaultView = (): View => ({
  selected: 'nozzle', enlarged: false, glass: true, optics: true, depth: false,
})

const attr = (el: Element, key: string, value: string) => {
  if (el.getAttribute(key) !== value) el.setAttribute(key, value)
}
const print = (el: Element, value: string) => {
  if (el.textContent !== value) el.textContent = value
}
const active = (el: Element, on: boolean) => el.classList.toggle('p1-selected', on)
const press = (el: Element, on: boolean) => attr(el, 'aria-pressed', String(on))
const actions: Action[] = ['enlarge', 'glass', 'optics', 'depth', 'panel', 'back']

export function mountCutaway(host: HTMLElement, options: Options, view = defaultView()) {
  const layout = diagramLayout(options.width)
  const t = translate(language(options.lang))
  const { embedded, demo } = options
  const root = document.createElement('div')
  root.className = 'p1-cutaway'
  root.tabIndex = -1
  root.setAttribute('role', 'group')
  root.setAttribute('aria-label', 'P1S ' + t('title') + ' ' + (demo ? t('demo') : t('read')))
  // Only geometry, a bounded numeric width and compile-time captions enter the SVG.
  // Neither printer strings nor sensor values are parsed as markup.
  root.innerHTML = plate(layout, t, demo, embedded)
  const find = (selector: string, parent: Element = root) => parent.querySelector(selector)!
  const say = document.createElement('span')
  say.className = 'p1-announcer'
  say.setAttribute('aria-live', 'polite')
  say.setAttribute('aria-atomic', 'true')
  root.appendChild(say)
  function button(bounds: Box, key: string, description: string, callback: () => void) {
    const el = document.createElement('button')
    el.type = 'button'
    el.className = 'p1-key'
    el.style.left = (100 * bounds.x / layout.w) + '%'
    el.style.top = (100 * bounds.y / 1080) + '%'
    el.style.width = (100 * bounds.w / layout.w) + '%'
    el.style.height = (100 * bounds.h / 1080) + '%'
    el.dataset.key = key
    el.setAttribute('aria-label', description)
    el.addEventListener('click', callback)
    root.appendChild(el)
    return el
  }

  const controls = {} as Record<Action, HTMLButtonElement>
  const selection = layout.rows.map(row => {
    const { id } = row
    const reg = find(`[data-register="${id}"]`)
    const section = find(`[data-section="${id}"]`)
    const key = button(row.row, id, t(id), () => choose(id))
    // The duplicate target on the drawing shares the register's keyboard stop.
    const point = button(row.touch, 'point-' + id, t(id), () => choose(id, true))
    point.tabIndex = -1
    point.classList.add('p1-point')
    return {
      id, key, point, reg, section,
      lead: find(`[data-lead="${id}"]`), mini: find(`[data-mini="${id}"]`),
      note: find('.p1-note', reg), state: find('.p1-status', reg), number: find('.p1-digits', reg),
      meter: Array.from(reg.querySelectorAll('.p1-meter rect')),
      sectionValue: find('[data-detail-digits]', section), sectionState: find('[data-detail-status]', section),
      stream: root.querySelector(`[data-stream="${id}"]`),
      zone: find(`[data-zone="${id}"]`),
      status: '', origin: '', spoken: '',
    }
  })
  for (const action of actions) {
    const description = action === 'panel' && !embedded ? t('scenarios') : t(action)
    controls[action] = button(layout.actions[action], action, description, () => run(action))
  }
  const zones = Array.from(root.querySelectorAll<SVGGElement>('[data-zone]'))
  const origin = find('[data-origin]')
  const mini = find('[data-mini-caption]')
  const expand = find('[data-expand]')

  function updateCaption() {
    const slot = selection[sequence.indexOf(view.selected)]
    const missing = slot.reg.classList.contains('p1-unavailable')
    const name = missing ? t(slot.id === 'chamber' ? 'external' : 'printer') : t('status')
    print(origin, name + '   /   ' + slot.origin)
    print(mini, layout.rows[sequence.indexOf(view.selected)].code + '   /   ' + t(view.selected))
    if (embedded) attr(controls.panel, 'aria-label', t(view.selected) + ' ' + t('panel'))
    return slot.spoken
  }

  function render(announce = true) {
    root.classList.toggle('p1-expanded', view.enlarged)
    for (const entry of selection) {
      const focused = entry.id === view.selected
      for (const el of [entry.lead, entry.reg, entry.mini, entry.section]) active(el, focused)
      entry.point.disabled = view.enlarged
      press(entry.key, focused)
      press(entry.point, focused)
    }
    for (const zone of zones) active(zone, zone.dataset.zone === view.selected)
    for (const name of ['optics', 'glass', 'depth'] as const) {
      root.classList.toggle('p1-show-' + name, view[name])
      active(find(`[data-switch="${name}"]`), view[name])
      press(controls[name], view[name])
      controls[name].disabled = view.enlarged && name !== 'optics'
    }
    const title = t(view.enlarged ? 'collapse' : 'enlarge')
    const back = t(!embedded && !view.enlarged ? 'reset' : 'back')
    print(find('[data-return]'), back)
    attr(controls.back, 'aria-label', back)
    print(expand, title)
    attr(controls.enlarge, 'aria-label', title + ' ' + t(view.selected))
    attr(controls.enlarge, 'aria-expanded', String(view.enlarged))
    const spoken = updateCaption()
    if (announce) print(say, (view.enlarged ? t('section') : t('title')) + '   ' + spoken)
  }
  function choose(id: CutawayId, fromDrawing = false) {
    // The trace starts at the control the operator actually touched.
    root.classList.toggle('p1-from-drawing', fromDrawing)
    view.selected = id
    options.onTap?.()
    render()
  }
  function run(action: Action) {
    options.onTap?.()
    if (action === 'back') {
      if (!view.enlarged) return options.onBack()
      view.enlarged = false
    } else if (action === 'panel') {
      return options.onPanel(view.selected)
    } else if (action === 'enlarge') {
      view.enlarged = !view.enlarged
    } else {
      view[action] = !view[action]
    }
    render()
  }
  function onKey(e: KeyboardEvent) {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return
    if (e.key === 'Escape') {
      e.preventDefault()
      run('back')
      return
    }
    const dir = ['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 :
      ['ArrowDown', 'ArrowRight'].includes(e.key) ? 1 : 0
    const index = dir ? (sequence.indexOf(view.selected) + dir + sequence.length) % sequence.length :
      /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : -1
    if (index < 0) return
    e.preventDefault()
    choose(sequence[index])
    selection[index].key.focus()
  }
  // Mount only once. Each push changes just the affected text, flags and level bars.
  function update(values: Readings) {
    for (const entry of selection) {
      const input = values[entry.id]
      const f = notation(entry.id, input, t)
      const key = f.text + '/' + f.origin + '/' + input.state
      if (key === entry.status) continue
      entry.status = key
      entry.origin = f.origin
      entry.spoken = f.text
      print(entry.number, f.digits)
      print(entry.state, f.condition)
      print(entry.note, !f.ready ? (entry.id === 'chamber' ? t('external') : '') :
        f.note === f.condition ? '' : f.note)
      print(entry.sectionValue, f.digits + ' ' + f.unit)
      print(entry.sectionState, f.note === f.condition ? f.note : f.note + '   /   ' + f.condition)
      for (const el of [entry.point, entry.key]) attr(el, 'aria-label', f.text)
      for (const el of [entry.reg, entry.lead]) attr(el, 'data-state', f.ready ? input.state : 'off')
      entry.reg.classList.toggle('p1-unavailable', !f.ready)
      entry.meter.forEach((bar, i) => active(bar, f.ready && i < Math.round((input.value ?? 0) / 10)))
      if (entry.stream) entry.stream.classList.toggle('p1-blowing', f.ready && (input.value ?? 0) > 0)
      // Only the soft reflected light follows the reported temperature. The
      // metal edge and the selection cursor still identify an unpowered part.
      if (entry.id === 'nozzle' || entry.id === 'bed') {
        const span = entry.id === 'nozzle' ? 165 : 60
        const intensity = f.ready ? Math.max(0, Math.min(1, ((input.value ?? 0) - 25) / span)) : 0
        attr(entry.zone, 'style', '--p1-heat:' + intensity.toFixed(2))
      }
    }
    updateCaption()
  }
  render(false)
  host.appendChild(root)
  root.addEventListener('keydown', onKey)
  return {
    update, view,
    focus: () => root.focus(),
    destroy() {
      root.removeEventListener('keydown', onKey)
      root.remove()
    },
  }
}
