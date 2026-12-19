import type { LocalRec } from '../timelapse/store'

type RecordingRow = { name: string, st: string, local: LocalRec | null }

// Shelf order is newest recording first. Never substitute a different recording
// for an explicit selection, even while a download or refresh is in progress.
export function playbackTarget(rows: RecordingRow[], selection: string, source: string) {
  const playable = (row: RecordingRow) => {
    const rec = row.local
    return row.st === 'local' && rec && (!rec.source || rec.source === source)
      && rec.offsets.length >= 2 && rec.offsets.length === rec.sizes.length
  }
  const row = selection ? rows.find(r => r.name === selection) : rows.find(playable)
  return row && playable(row) ? row.local : null
}
