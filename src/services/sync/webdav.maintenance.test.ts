import { describe, expect, it, vi } from 'vitest'

import type { RemoteStat } from './webdav.client'
import {
  type WebDavMaintenanceClient,
  maintainWebDavHistory,
} from './webdav.maintenance'

const HASH_A = 'a'.repeat(64)
const HASH_B = 'b'.repeat(64)
const HASH_C = 'c'.repeat(64)

const createStat = (basename: string, index: number): RemoteStat => ({
  filename: basename,
  basename,
  type: 'file',
  size: 1,
  lastmod: new Date(1_000 + index * 1_000).toISOString(),
  etag: null,
  mime: 'application/json',
})

const createHead = (channel: 'desktop' | 'wallpaper', snapshotId: string) => ({
  protocolVersion: 2,
  channel,
  snapshotId,
  parentSnapshotId: null,
  revision: 1,
  payloadHash: 'd'.repeat(64),
  deviceId: 'device-test',
  createdAt: 1,
})

const createSnapshot = (channel: 'desktop' | 'wallpaper', sha256: string) => ({
  protocolVersion: 2,
  channel,
  payloadHash: 'd'.repeat(64),
  payload: {},
  assets: [
    {
      sha256,
      type: channel === 'desktop' ? 'icon' : 'wallpaper',
      name: sha256,
      mimeType: 'application/octet-stream',
      size: 1,
    },
  ],
})

describe('maintainWebDavHistory', () => {
  it('按通道保留快照并只删除超过宽限期的未引用对象', async () => {
    const desktopFiles = ['d1.json', 'd2.json', 'd3.json', 'd4.json'].map(
      (name, index) => createStat(name, index),
    )
    const wallpaperFiles = ['w1.json', 'w2.json', 'w3.json', 'w4.json'].map(
      (name, index) => createStat(name, index),
    )
    const objectFiles = [HASH_A, HASH_B, HASH_C].map((name, index) =>
      createStat(name, index),
    )
    const responses = new Map<string, unknown>([
      ['/desktop/latest.json', createHead('desktop', 'd4')],
      ['/wallpaper/latest.json', createHead('wallpaper', 'w4')],
      ...['d2', 'd3', 'd4'].map(
        (id) =>
          [
            `/desktop/snapshots/${id}.json`,
            createSnapshot('desktop', HASH_A),
          ] as const,
      ),
      ...['w2', 'w3', 'w4'].map(
        (id) =>
          [
            `/wallpaper/snapshots/${id}.json`,
            createSnapshot('wallpaper', HASH_B),
          ] as const,
      ),
      [
        '/gc/candidates.json',
        {
          version: 1,
          candidates: {
            [HASH_C]: { firstSeenAt: 1, lastSeenAt: 1 },
          },
        },
      ],
    ])
    const remove = vi.fn(async () => undefined)
    const client: WebDavMaintenanceClient = {
      exists: vi.fn(async () => true),
      list: vi.fn(async (path) =>
        path === '/desktop/snapshots'
          ? desktopFiles
          : path === '/wallpaper/snapshots'
            ? wallpaperFiles
            : objectFiles,
      ),
      download: vi.fn(
        async (path) => new Response(JSON.stringify(responses.get(path))),
      ),
      remove,
      mkdir: vi.fn(async () => undefined),
      upload: vi.fn(async () => ({ ok: true, etag: null })),
    }

    await maintainWebDavHistory(client)

    expect(remove).toHaveBeenCalledWith('/desktop/snapshots/d1.json')
    expect(remove).toHaveBeenCalledWith('/wallpaper/snapshots/w1.json')
    expect(remove).toHaveBeenCalledWith(`/objects/${HASH_C}`)
    expect(remove).not.toHaveBeenCalledWith(`/objects/${HASH_A}`)
    expect(remove).not.toHaveBeenCalledWith(`/objects/${HASH_B}`)
  })
})
