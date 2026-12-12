import fs from 'node:fs'
import path from 'node:path'
import type { RouteCase } from './types'

const dynamicParamDefaults: Record<string, string> = {
  ams_id: '0',
  tray_id: '0',
  serial: 'chrome-layout-diff-device',
}

export const expandRoutePath = (path: string) => (
  path.replace(/:([A-Za-z0-9_]+)/g, (_match, key: string) => dynamicParamDefaults[key] ?? `fixture-${key}`)
)

export const parseLayoutRoutes = (source: string): RouteCase[] => {
  // Actual LCARS components include nested meta objects and device editor children.
  const routes: RouteCase[] = []
  for (const match of source.matchAll(/path:\s*['"]([^'"]+)['"],\s*name:\s*ROUTE_NAME\.(\w+),\s*component:/g)) {
    const [, raw, name] = match
    const path = raw.startsWith('/') ? raw : '/setting/device/' + raw
    routes.push({ name: name.toLowerCase().replace(/_/g, '-'), path: expandRoutePath(path) })
  }
  for (const mode of ['fans', 'speed', 'chamber', 'align']) {
    routes.push({ name: 'control-' + mode, path: '/control?m=' + mode })
  }
  return routes
}

export const getLayoutRoutes = (rootDir = process.cwd()): RouteCase[] => {
  const routeFile = path.join(rootDir, 'frontend/src/lcars/routes.ts')
  return parseLayoutRoutes(fs.readFileSync(routeFile, 'utf8'))
}

export const filterRoutes = (selectedPaths: string[] | undefined): RouteCase[] => {
  const allRoutes = getLayoutRoutes()
  if (!selectedPaths?.length) return allRoutes

  const selected = new Set(selectedPaths)
  return allRoutes.filter(route => selected.has(route.path) || selected.has(route.name))
}
