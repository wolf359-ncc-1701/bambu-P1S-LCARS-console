import { describe, expect, it } from 'vitest'
import { parseList } from './FTPSClient'

describe('printer FTPS directory listing', () => {
  it('keeps the full name and embedded spaces for voice lookup and preview', () => {
    const rows = parseList([
      'total 999',
      '-rw-r--r--    1 1000 1000 1048576 Aug  9 10:00 P1S  DUCT.gcode.3mf',
      '-rw-r--r-- 1 root root 122399 Dec 18  2025 打印机 支架 (2).3mf',
      '-rw-r--r-- 1 root root 762 2026-12-19 12:11:59 BRACKET 0.gcode.3mf',
      'drwxr-xr-x 2 1000 1000 4096 Jan 01 00:00 cache',
    ].join('\r\n'))
    expect(rows).toEqual([
      { name: 'P1S  DUCT.gcode.3mf', size: 1048576, rawModifiedAt: 'Aug  9 10:00', isDirectory: false },
      { name: '打印机 支架 (2).3mf', size: 122399, rawModifiedAt: 'Dec 18  2025', isDirectory: false },
      { name: 'BRACKET 0.gcode.3mf', size: 762, rawModifiedAt: '2026-12-19 12:11:59', isDirectory: false },
      { name: 'cache', size: 4096, rawModifiedAt: 'Jan 01 00:00', isDirectory: true },
    ])
  })

  it('never treats a truncated line as a file', () => {
    expect(parseList('-rw-r--r-- 1 root root 42 Nov  3 15:16\r\n')).toEqual([])
  })
})
