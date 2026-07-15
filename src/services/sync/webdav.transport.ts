import type {
  PutSyncSnapshotParams,
  RemoteHeadResult,
  SyncChannel,
  SyncHead,
  SyncHistoryEntry,
  SyncSnapshot,
  SyncTransport,
  WebDavConnectionConfig,
} from '@/lib/sync-core'

import {
  type WebDavClient,
  WebDavRequestError,
} from './webdav-client.types'
import { maintainWebDavHistory } from './webdav.maintenance'
import { syncHeadSchema, syncSnapshotSchema } from './webdav.schemas'

const channelPath = (channel: SyncChannel, suffix: string) =>
  `/${channel}/${suffix}`
const COMPATIBLE_MOVE_FALLBACK_STATUSES = new Set([404, 405, 409, 501])
const SNAPSHOT_FILE_PATTERN = /^([a-f\d-]+)\.json$/i

const parseRemoteTime = (value: string) => {
  const timestamp = Date.parse(value)
  return Number.isFinite(timestamp) ? timestamp : 0
}

/** 真实 WebDAV transport；远端文件格式与同步决策相互独立。 */
export class WebDavSyncTransport implements SyncTransport {
  private readonly client: WebDavClient
  private readonly config: WebDavConnectionConfig

  constructor(client: WebDavClient, config: WebDavConnectionConfig) {
    this.client = client
    this.config = config
  }

  async getHead(channel: SyncChannel): Promise<RemoteHeadResult> {
    const path = channelPath(channel, 'latest.json')
    if (!(await this.client.exists(path))) return null
    const response = await this.client.download(path)
    const head = syncHeadSchema.parse(await response.json()) as SyncHead
    if (head.channel !== channel) throw new Error('远端 head 通道不匹配')
    const etag =
      response.headers.get('etag') ?? (await this.client.stat(path)).etag
    if (!etag) throw new Error('远端版本文件缺少 ETag')
    return { head, etag }
  }

  async getSnapshot(
    channel: SyncChannel,
    snapshotId: string,
  ): Promise<SyncSnapshot> {
    const response = await this.client.download(
      channelPath(channel, `snapshots/${snapshotId}.json`),
    )
    const snapshot = syncSnapshotSchema.parse(
      await response.json(),
    ) as SyncSnapshot
    if (snapshot.channel !== channel) throw new Error('远端快照通道不匹配')
    return snapshot
  }

  async putSnapshot(params: PutSyncSnapshotParams): Promise<RemoteHeadResult> {
    const snapshotId = crypto.randomUUID()
    const now = Date.now()
    const head: SyncHead = {
      protocolVersion: 2,
      channel: params.channel,
      snapshotId,
      parentSnapshotId: params.parentHead?.snapshotId ?? null,
      revision: (params.parentHead?.revision ?? 0) + 1,
      payloadHash: params.snapshot.payloadHash,
      deviceId: params.deviceId,
      createdAt: now,
    }
    const snapshot: SyncSnapshot = {
      protocolVersion: 2,
      channel: params.channel,
      payloadHash: params.snapshot.payloadHash,
      payload: params.snapshot.payload,
      assets: params.snapshot.assets,
    }
    await this.client.mkdir(channelPath(params.channel, 'snapshots'))
    await this.client.upload(
      channelPath(params.channel, `snapshots/${snapshotId}.json`),
      new Blob([JSON.stringify(snapshot)]),
      { ifNoneMatch: '*', contentType: 'application/json' },
    )
    const latestPath = channelPath(params.channel, 'latest.json')
    let result: { ok: boolean; etag: string | null }
    if (this.config.writeMode === 'compatible') {
      const observed = await this.getHead(params.channel)
      const unchanged = params.parentHead
        ? observed?.head.snapshotId === params.parentHead.snapshotId &&
          observed.head.payloadHash === params.parentHead.payloadHash
        : observed === null
      if (!unchanged) {
        throw new WebDavRequestError('远端版本在写入前发生变化', 412)
      }
      const temporaryPath = channelPath(
        params.channel,
        `.latest-${snapshotId}.tmp`,
      )
      const headBlob = new Blob([JSON.stringify(head)])
      try {
        result = await this.client.upload(temporaryPath, headBlob, {
          contentType: 'application/json',
        })
        try {
          await this.client.move(temporaryPath, latestPath)
          result = { ...result, etag: null }
        } catch (error) {
          if (
            !(error instanceof WebDavRequestError) ||
            !COMPATIBLE_MOVE_FALLBACK_STATUSES.has(error.status)
          ) {
            throw error
          }

          // 部分兼容 WebDAV 的 MOVE 不可用或存在可见性延迟，版本复核后降级为直接覆盖。
          console.warn(
            'WebDAV 无法使用 MOVE 更新 latest.json，已降级为兼容写入',
            error,
          )
          result = await this.client.upload(latestPath, headBlob, {
            contentType: 'application/json',
          })
        }
      } finally {
        if (await this.client.exists(temporaryPath).catch(() => false)) {
          await this.client
            .remove(temporaryPath)
            .catch((cleanupError) =>
              console.error('清理 WebDAV 临时 head 失败', cleanupError),
            )
        }
      }
    } else {
      result = await this.client.upload(
        latestPath,
        new Blob([JSON.stringify(head)]),
        params.expectedEtag
          ? { ifMatch: params.expectedEtag, contentType: 'application/json' }
          : { ifNoneMatch: '*', contentType: 'application/json' },
      )
    }
    const etag = result.etag ?? (await this.client.stat(latestPath)).etag
    if (!etag) throw new Error('更新远端版本后未取得 ETag')
    return { head, etag }
  }

  hasObject(sha256: string) {
    return this.client.exists(`/objects/${sha256}`)
  }

  async putObject(sha256: string, blob: Blob) {
    await this.client.mkdir('/objects')
    await this.client.upload(`/objects/${sha256}`, blob, {
      ifNoneMatch: '*',
      contentType: blob.type,
    })
  }

  async getObject(sha256: string) {
    return (await this.client.download(`/objects/${sha256}`)).blob()
  }

  async listHistory(channel: SyncChannel): Promise<SyncHistoryEntry[]> {
    const directory = channelPath(channel, 'snapshots')
    if (!(await this.client.exists(directory))) return []

    const current = await this.getHead(channel)
    const files = (await this.client.list(directory))
      .flatMap((stat) => {
        const match =
          stat.type === 'file'
            ? SNAPSHOT_FILE_PATTERN.exec(stat.basename)
            : null
        return match ? [{ stat, snapshotId: match[1] }] : []
      })
      .sort(
        (a, b) =>
          parseRemoteTime(b.stat.lastmod) - parseRemoteTime(a.stat.lastmod),
      )

    const history: SyncHistoryEntry[] = []
    // 历史最多仅保留三份，顺序读取可避免同时拉取多份元数据。
    for (const file of files) {
      const snapshot = await this.getSnapshot(channel, file.snapshotId)
      history.push({
        channel,
        snapshotId: file.snapshotId,
        payloadHash: snapshot.payloadHash,
        createdAt:
          current?.head.snapshotId === file.snapshotId
            ? current.head.createdAt
            : parseRemoteTime(file.stat.lastmod),
        snapshotSize: file.stat.size,
        assetCount: snapshot.assets.length,
        assetBytes: snapshot.assets.reduce(
          (total, asset) => total + asset.size,
          0,
        ),
        isCurrent: current?.head.snapshotId === file.snapshotId,
      })
    }
    return history
  }

  async deleteHistory(channel: SyncChannel, snapshotId: string) {
    if (!/^[a-f\d-]+$/i.test(snapshotId)) throw new Error('历史快照 ID 无效')
    const current = await this.getHead(channel)
    if (current?.head.snapshotId === snapshotId) {
      throw new Error('当前版本不能删除，请先恢复其他历史版本')
    }
    const path = channelPath(channel, `snapshots/${snapshotId}.json`)
    if (!(await this.client.exists(path)))
      throw new Error('历史版本不存在或已被删除')
    await this.client.remove(path)
    await maintainWebDavHistory(this.client)
  }

  maintainRemote() {
    return maintainWebDavHistory(this.client)
  }
}
