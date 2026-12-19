import { expect, it, vi } from 'vitest'
import { strToU8, zipSync } from 'fflate'
import { activeArchiveKey, archiveKey, jobArchive, ftpQueue } from './thumbnail'
import { dropGcode, ensureGcode, gcode, gcodeIndex, readLines } from './gcode'
import { GcodeCursor } from './gcodeCursor'

const fake = vi.hoisted(() => ({
  client: { connectOptions: { serial: 'A' }, device: { print: { task_id: '1', subtask_name: 'test' } as any } },
  read: vi.fn(async (): Promise<Uint8Array> => new Uint8Array([42])),
  close: vi.fn(),
}))
vi.mock('../printer', () => ({
  client: fake.client, lanTarget: () => ({ ip: 'test' }), createFtpUrl: () => 'test',
}))
vi.mock('../stores/printer', () => ({}))
vi.mock('../utils/user', () => ({}))
vi.mock('@bambulab-p1screen/printer-api', () => ({
  FTPSClient: class {
    connect = vi.fn()
    login = vi.fn()
    downloadContent = fake.read
    close = fake.close
  },
}))

it('shares one transfer for concurrent plate consumers, then releases it', async () => {
  const key = archiveKey(fake.client.device.print)
  const [cover, code] = await Promise.all([jobArchive(key, 'test'), jobArchive(key, 'test')])
  expect(cover).toBe(code)
  expect(fake.read).toHaveBeenCalledOnce()
  expect(fake.close).toHaveBeenCalledOnce()
  expect(ftpQueue.value).toBe(0)
  await jobArchive(key, 'test')
  expect(fake.read).toHaveBeenCalledTimes(2)
})

it('does not open a queued session against another printer', async () => {
  fake.read.mockClear()
  const key = archiveKey(fake.client.device.print)
  const pending = jobArchive(key, 'test')
  fake.client.connectOptions.serial = 'B'
  expect(archiveKey(fake.client.device.print)).not.toBe(key)
  await expect(pending).rejects.toThrow()
  expect(fake.read).not.toHaveBeenCalled()
  expect(ftpQueue.value).toBe(0)
  fake.client.connectOptions.serial = 'A'
})

it('connects the running cloud task to its LAN plate when the printer reports line "0"', async () => {
  const p = fake.client.device.print
  const job = { ...p, subtask_id: 's', gcode_file: 'job.gcode.3mf', layer_num: 209, mc_print_line_number: '0' }
  fake.client.device.print = job
  fake.read.mockResolvedValueOnce(zipSync({
    'Metadata/slice_info.config': strToU8('<metadata key="index" value="2"/>'),
    'Metadata/plate_1.gcode': strToU8('M73 L209\nG1 X1'),
    'Metadata/plate_2.gcode': strToU8('G28\nM73 L209\nG1 X42\nM73 L210'),
  }))
  try {
    const key = activeArchiveKey(job, true)
    expect(key).toBe(archiveKey(job))
    await ensureGcode(key, job.subtask_name, job.gcode_file)
    const ix = gcodeIndex(activeArchiveKey({ ...job }, true))!
    const cursor = new GcodeCursor()
    cursor.report(ix, Number(job.mc_print_line_number), job.layer_num, 20000, 0)
    expect(cursor.mode).toBe('layer')
    expect(readLines(ix, cursor.line, 2).map(r => r.text)).toEqual(['M73 L209', 'G1 X42'])
    expect(gcodeIndex(activeArchiveKey(job, false))).toBeNull()
    expect(gcodeIndex(activeArchiveKey({ ...job, subtask_id: 'other' }, true))).toBeNull()
    fake.client.connectOptions.serial = 'B'
    expect(gcodeIndex(activeArchiveKey(job, true))).toBeNull()
  } finally {
    dropGcode()
    fake.client.connectOptions.serial = 'A'
    fake.client.device.print = p
  }
})

it('never substitutes another plate for an explicitly requested missing plate', async () => {
  const p = fake.client.device.print
  const job = { ...p, gcode_file: 'Metadata/plate_2.gcode' }
  fake.client.device.print = job
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {})
  fake.read.mockResolvedValueOnce(zipSync({
    'Metadata/plate_1.gcode': strToU8('M73 L1\nG1 X1'),
    'Metadata/slice_info.config': strToU8('<metadata key="index" value="1"/>'),
  }))
  try {
    const key = activeArchiveKey(job, true)
    await ensureGcode(key, job.subtask_name, job.gcode_file)
    expect(gcode.status).toBe('error')
    expect(gcodeIndex(key)).toBeNull()
    expect(warning).toHaveBeenCalledWith('[gcode]', expect.objectContaining({ message: 'no gcode' }))
  } finally {
    dropGcode()
    fake.client.device.print = p
    warning.mockRestore()
  }
})
