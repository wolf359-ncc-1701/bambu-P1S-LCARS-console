import { expect, it, vi } from 'vitest'
import { archiveKey, jobArchive, ftpQueue } from './thumbnail'

const fake = vi.hoisted(() => ({
  client: { connectOptions: { serial: 'A' }, device: { print: { task_id: '1', subtask_name: 'test' } as any } },
  read: vi.fn(async () => new Uint8Array([42])),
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
