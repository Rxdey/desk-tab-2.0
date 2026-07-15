import { z } from 'zod'

import type { SyncChannel } from '@/lib/sync-core'

import type { RemoteStat, WebDavClient } from './webdav-client.types'
import { syncHeadSchema, syncSnapshotSchema } from './webdav.schemas'

export type WebDavMaintenanceClient = Pick<
  WebDavClient,
  'exists' | 'list' | 'download' | 'remove' | 'mkdir' | 'upload'
>

const SNAPSHOT_LIMITS: Record<SyncChannel, number> = {
  desktop: 3,
  wallpaper: 3,
}
const OBJECT_DELETE_GRACE_MS = 24 * 60 * 60 * 1000
const MAX_OBJECT_DELETES_PER_RUN = 20
const OBJECT_NAME_PATTERN = /^[a-f\d]{64}$/i
const GC_CANDIDATES_PATH = '/gc/candidates.json'

const gcCandidatesSchema = z.object({
  version: z.literal(1),
  candidates: z.record(
    z.string().regex(/^[a-f\d]{64}$/i),
    z.object({
      firstSeenAt: z.number().finite(),
      lastSeenAt: z.number().finite(),
    }),
  ),
})

type SnapshotFile = {
  path: string
  snapshotId: string
  stat: RemoteStat
}

const getModifiedTime = (stat: RemoteStat) => {
  const timestamp = Date.parse(stat.lastmod)
  return Number.isFinite(timestamp) ? timestamp : 0
}

const listSnapshotFiles = async (
  client: WebDavMaintenanceClient,
  channel: SyncChannel,
) => {
  const directory = `/${channel}/snapshots`
  if (!(await client.exists(directory))) return []
  return (await client.list(directory))
    .filter((stat) => stat.type === 'file' && stat.basename.endsWith('.json'))
    .map((stat): SnapshotFile => ({
      path: `${directory}/${stat.basename}`,
      snapshotId: stat.basename.slice(0, -'.json'.length),
      stat,
    }))
    .sort((a, b) => getModifiedTime(b.stat) - getModifiedTime(a.stat))
}

/** 保留指定数量快照，并确保 latest 当前指向的快照不会被删除。 */
const selectRetainedSnapshots = (
  files: SnapshotFile[],
  currentSnapshotId: string | null,
  limit: number,
) => {
  if (
    currentSnapshotId &&
    !files.some((file) => file.snapshotId === currentSnapshotId)
  ) {
    throw new Error(
      `远端当前快照尚不可见，已跳过本次清理：${currentSnapshotId}`,
    )
  }
  const retained = files.slice(0, limit)
  const current = currentSnapshotId
    ? files.find((file) => file.snapshotId === currentSnapshotId)
    : undefined
  if (
    current &&
    !retained.some((file) => file.snapshotId === current.snapshotId)
  ) {
    retained[Math.max(0, limit - 1)] = current
  }
  return new Map(retained.map((file) => [file.snapshotId, file])).values()
}

const readGcCandidates = async (client: WebDavMaintenanceClient) => {
  if (!(await client.exists(GC_CANDIDATES_PATH))) {
    return gcCandidatesSchema.parse({ version: 1, candidates: {} })
  }
  return gcCandidatesSchema.parse(
    await (await client.download(GC_CANDIDATES_PATH)).json(),
  )
}

const writeGcCandidates = async (
  client: WebDavMaintenanceClient,
  candidates: Record<string, { firstSeenAt: number; lastSeenAt: number }>,
) => {
  await client.mkdir('/gc')
  await client.upload(
    GC_CANDIDATES_PATH,
    new Blob([JSON.stringify({ version: 1, candidates })]),
    { contentType: 'application/json' },
  )
}

/**
 * 成功上传后清理远端历史。
 * 快照是对象引用的唯一真相；候选表只用于避免删除正在上传或刚失去引用的对象。
 */
export const maintainWebDavHistory = async (
  client: WebDavMaintenanceClient,
) => {
  const referencedHashes = new Set<string>()
  for (const channel of ['desktop', 'wallpaper'] as const) {
    const latestPath = `/${channel}/latest.json`
    const head = (await client.exists(latestPath))
      ? syncHeadSchema.parse(await (await client.download(latestPath)).json())
      : null
    const files = await listSnapshotFiles(client, channel)
    const retained = Array.from(
      selectRetainedSnapshots(
        files,
        head?.snapshotId ?? null,
        SNAPSHOT_LIMITS[channel],
      ),
    )
    for (const file of retained) {
      const snapshot = syncSnapshotSchema.parse(
        await (await client.download(file.path)).json(),
      )
      if (snapshot.channel !== channel) {
        throw new Error(
          `远端快照通道不匹配，已跳过本次清理：${file.snapshotId}`,
        )
      }
      snapshot.assets.forEach((asset) =>
        referencedHashes.add(asset.sha256.toLowerCase()),
      )
    }
    const retainedIds = new Set(retained.map((file) => file.snapshotId))
    for (const file of files) {
      if (!retainedIds.has(file.snapshotId)) await client.remove(file.path)
    }
  }

  const now = Date.now()
  const previous = await readGcCandidates(client)
  const nextCandidates: Record<
    string,
    { firstSeenAt: number; lastSeenAt: number }
  > = {}
  let deletedCount = 0
  const objects = (await client.exists('/objects'))
    ? await client.list('/objects')
    : []
  for (const object of objects) {
    const sha256 = object.basename.toLowerCase()
    if (object.type !== 'file' || !OBJECT_NAME_PATTERN.test(sha256)) continue
    if (referencedHashes.has(sha256)) continue

    const candidate = previous.candidates[sha256]
    if (
      candidate &&
      now - candidate.firstSeenAt >= OBJECT_DELETE_GRACE_MS &&
      deletedCount < MAX_OBJECT_DELETES_PER_RUN
    ) {
      await client.remove(`/objects/${object.basename}`)
      deletedCount += 1
      continue
    }
    nextCandidates[sha256] = {
      firstSeenAt: candidate?.firstSeenAt ?? now,
      lastSeenAt: now,
    }
  }
  await writeGcCandidates(client, nextCandidates)
}
