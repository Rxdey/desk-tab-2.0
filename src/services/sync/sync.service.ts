import { assetsRepository } from '@/data/repositories/assets.repository'
import {
  buildImportedProfile,
  collectBackupAssetReferences,
  desktopBackupDataSchema,
  hashBlob,
  hashText,
  wallpaperBackupDataSchema,
} from '@/lib/backup-core'
import {
  type SyncChannelState,
  type SyncDirection,
  type SyncLog,
  type SyncSnapshotSummary,
  type SyncTransport,
  type SyncTrigger,
  createSyncSnapshot,
  resolveSyncVersion,
  restoreSyncAssetMimeType,
  stableStringify,
} from '@/lib/sync-core'
import type { DesktopProfile } from '@/types/desktop'

import { WebDavRequestError } from './webdav-client.types'

export type SyncOutcome = {
  channel: SyncChannelState
  log: SyncLog
  profile?: DesktopProfile
  /** 拉取阶段写入的临时资源，采用或放弃 Profile 后由 store 清理。 */
  stagedAssetIds?: string[]
}

export class LocalSyncConflictError extends Error {
  constructor() {
    super('同步期间本地数据发生变化，本次远端结果未覆盖本地。')
    this.name = 'LocalSyncConflictError'
  }
}

const createLog = (
  snapshot: SyncSnapshotSummary,
  trigger: SyncTrigger,
  action: SyncLog['action'],
  message: string,
): SyncLog => ({
  channel: snapshot.channel,
  trigger,
  action,
  message,
  payloadHash: snapshot.payloadHash,
  assetCount: snapshot.assetCount,
  totalBytes: snapshot.totalBytes,
  createdAt: Date.now(),
})

const cleanChannel = (
  current: SyncChannelState,
  snapshot: SyncSnapshotSummary,
  baseSnapshotId: string,
  basePayloadHash: string,
  remoteEtag: string,
): SyncChannelState => ({
  ...current,
  dirty: false,
  preferRemoteOnFirstSync: false,
  baseSnapshotId,
  basePayloadHash,
  lastObservedHash: snapshot.payloadHash,
  remoteEtag,
  status: 'clean',
  lastCheckedAt: Date.now(),
  lastActionAt: Date.now(),
  error: null,
  updatedAt: Date.now(),
})

const uploadAssets = async (
  snapshot: SyncSnapshotSummary,
  transport: SyncTransport,
) => {
  for (const entry of snapshot.assets) {
    if (await transport.hasObject(entry.sha256)) continue
    const result = await assetsRepository.getAssetBySha256(entry.sha256)
    if (!result.success) throw new Error(result.error)
    if (!result.data) throw new Error(`本地缺少同步资源：${entry.sha256}`)
    await transport.putObject(entry.sha256, result.data.blob)
  }
}

const SHA256_ASSET_REFERENCE_PATTERN = /^sha256:([a-f\d]{64})$/i

/** 确认远端负载的每个本地资源引用都能由资源清单恢复。 */
const validateRemoteAssetReferences = (
  desktopData: ReturnType<typeof desktopBackupDataSchema.parse> | undefined,
  wallpaperData: ReturnType<typeof wallpaperBackupDataSchema.parse> | undefined,
  remoteAssets: SyncSnapshotSummary['assets'],
) => {
  const declaredHashes = new Set(
    remoteAssets.map((asset) => asset.sha256.toLowerCase()),
  )
  const references = collectBackupAssetReferences(desktopData, wallpaperData)
  for (const localKey of references.keys()) {
    const match = SHA256_ASSET_REFERENCE_PATTERN.exec(localKey)
    if (!match) {
      throw new Error(
        '远端快照包含旧版资源引用，无法安全恢复，请从资源完整的设备强制上传。',
      )
    }
    if (!declaredHashes.has(match[1].toLowerCase())) {
      throw new Error(`远端快照缺少图标或媒体资源声明：${match[1]}`)
    }
  }
}

const pullSnapshot = async (
  profile: DesktopProfile,
  channel: SyncChannelState['channel'],
  snapshotId: string,
  transport: SyncTransport,
) => {
  const remote = await transport.getSnapshot(channel, snapshotId)
  if (remote.protocolVersion !== 2 || remote.channel !== channel) {
    throw new Error('远端同步快照版本或通道不兼容')
  }
  if (
    (await hashText(stableStringify(remote.payload))) !== remote.payloadHash
  ) {
    throw new Error('远端同步快照校验失败')
  }
  const desktopData =
    channel === 'desktop'
      ? desktopBackupDataSchema.parse(remote.payload)
      : undefined
  const wallpaperData =
    channel === 'wallpaper'
      ? wallpaperBackupDataSchema.parse(remote.payload)
      : undefined
  validateRemoteAssetReferences(desktopData, wallpaperData, remote.assets)
  const stagedIds: string[] = []
  const assetIdMap = new Map<string, string>()
  try {
    for (const entry of remote.assets) {
      const blob = await transport.getObject(entry.sha256)
      if (blob.size !== entry.size || (await hashBlob(blob)) !== entry.sha256) {
        throw new Error(`远端资源校验失败：${entry.name}`)
      }
      const saved = await assetsRepository.saveAsset({
        type: entry.type,
        name: entry.name,
        blob: restoreSyncAssetMimeType(blob, entry.mimeType),
        sha256: entry.sha256,
      })
      if (!saved.success) throw new Error(saved.error)
      stagedIds.push(saved.data)
      assetIdMap.set(`sha256:${entry.sha256}`, saved.data)
    }
    const imported = buildImportedProfile({
      currentProfile: profile,
      mode: 'replace',
      desktopData,
      wallpaperData,
      assetIdMap,
      importedAssetHashes: new Map(),
      currentAssetHashes: new Map(),
    })
    return { profile: imported.profile, stagedAssetIds: stagedIds }
  } catch (error) {
    await assetsRepository.removeAssets(stagedIds)
    throw error
  }
}

/** 真实同步协调服务：完整快照、对象去重与 ETag 条件更新。 */
export const syncService = {
  async synchronize(
    profile: DesktopProfile,
    current: SyncChannelState,
    trigger: SyncTrigger,
    transport: SyncTransport,
    deviceId: string,
    force?: SyncDirection,
  ): Promise<SyncOutcome> {
    const snapshot = await createSyncSnapshot(current.channel, profile)
    const remote = await transport.getHead(current.channel)
    const decision =
      force ??
      resolveSyncVersion({
        localPayloadHash: snapshot.payloadHash,
        baseSnapshotId: current.baseSnapshotId,
        basePayloadHash: current.basePayloadHash,
        remoteHead: remote?.head ?? null,
        preferRemoteWithoutBaseline: current.preferRemoteOnFirstSync,
      })

    if (decision === 'conflict') {
      const channel = {
        ...current,
        status: 'conflict' as const,
        lastCheckedAt: Date.now(),
        error: '本地与远端都已变化，请选择强制拉取或强制上传。',
        updatedAt: Date.now(),
      }
      return {
        channel,
        log: createLog(snapshot, trigger, 'conflict', channel.error),
      }
    }
    if (decision === 'none') {
      if (!remote) throw new Error('远端版本状态异常')
      return {
        channel: cleanChannel(
          current,
          snapshot,
          remote.head.snapshotId,
          remote.head.payloadHash,
          remote.etag,
        ),
        log: createLog(
          snapshot,
          trigger,
          'check-clean',
          '本地与远端版本一致。',
        ),
      }
    }
    if (decision === 'upload') {
      await uploadAssets(snapshot, transport)
      const uploaded = await transport.putSnapshot({
        channel: current.channel,
        snapshot,
        deviceId,
        expectedEtag: remote?.etag ?? null,
        parentHead: remote?.head ?? null,
      })
      if (!uploaded) throw new Error('远端版本写入失败')
      await transport.maintainRemote?.().catch((error: unknown) => {
        console.error('WebDAV 同步已完成，但远端历史清理失败', error)
      })
      return {
        channel: cleanChannel(
          current,
          snapshot,
          uploaded.head.snapshotId,
          uploaded.head.payloadHash,
          uploaded.etag,
        ),
        log: createLog(
          snapshot,
          trigger,
          force ? 'force-upload' : 'upload',
          '已上传到 WebDAV。',
        ),
      }
    }
    if (!remote) throw new Error('远端没有可拉取的版本')
    const pulled = await pullSnapshot(
      profile,
      current.channel,
      remote.head.snapshotId,
      transport,
    )
    const pulledSnapshot = await createSyncSnapshot(
      current.channel,
      pulled.profile,
    )
    return {
      profile: pulled.profile,
      stagedAssetIds: pulled.stagedAssetIds,
      channel: cleanChannel(
        current,
        pulledSnapshot,
        remote.head.snapshotId,
        remote.head.payloadHash,
        remote.etag,
      ),
      log: createLog(
        pulledSnapshot,
        trigger,
        force ? 'force-pull' : 'pull',
        '已从 WebDAV 拉取并覆盖本地对应数据。',
      ),
    }
  },

  /** 将指定历史内容恢复到本地，并基于远端当前版本发布一个新的快照。 */
  async restoreHistory(
    profile: DesktopProfile,
    current: SyncChannelState,
    snapshotId: string,
    transport: SyncTransport,
    deviceId: string,
  ): Promise<SyncOutcome> {
    const remote = await transport.getHead(current.channel)
    if (!remote) throw new Error('远端没有可恢复的版本')
    if (remote.head.snapshotId === snapshotId)
      throw new Error('所选历史已经是当前版本')

    const restored = await pullSnapshot(
      profile,
      current.channel,
      snapshotId,
      transport,
    )
    try {
      const snapshot = await createSyncSnapshot(
        current.channel,
        restored.profile,
      )
      await uploadAssets(snapshot, transport)
      const uploaded = await transport.putSnapshot({
        channel: current.channel,
        snapshot,
        deviceId,
        expectedEtag: remote.etag,
        parentHead: remote.head,
      })
      if (!uploaded) throw new Error('恢复后的远端版本写入失败')
      await transport.maintainRemote?.().catch((error: unknown) => {
        console.error('历史版本已恢复，但远端历史清理失败', error)
      })
      return {
        profile: restored.profile,
        stagedAssetIds: restored.stagedAssetIds,
        channel: cleanChannel(
          current,
          snapshot,
          uploaded.head.snapshotId,
          uploaded.head.payloadHash,
          uploaded.etag,
        ),
        log: createLog(
          snapshot,
          'manual',
          'restore-history',
          '历史版本已恢复，并保存为新的当前版本。',
        ),
      }
    } catch (error) {
      await assetsRepository.removeAssets(restored.stagedAssetIds)
      throw error
    }
  },

  createErrorOutcome(
    current: SyncChannelState,
    trigger: SyncTrigger,
    error: unknown,
  ) {
    const conflict =
      error instanceof LocalSyncConflictError ||
      (error instanceof WebDavRequestError && error.status === 412)
    const message = conflict
      ? error.message
      : error instanceof Error
        ? error.message
        : 'WebDAV 同步失败'
    console.error('WebDAV 同步失败', error)
    return {
      channel: {
        ...current,
        status: conflict ? ('conflict' as const) : ('error' as const),
        error: message,
        lastCheckedAt: Date.now(),
        updatedAt: Date.now(),
      },
      log: {
        channel: current.channel,
        trigger,
        action: conflict ? ('conflict' as const) : ('error' as const),
        message,
        createdAt: Date.now(),
      },
    }
  },
}
