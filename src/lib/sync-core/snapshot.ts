import { assetsRepository } from '@/data/repositories/assets.repository'
import {
  collectBackupAssetReferences,
  createDesktopBackupData,
  createWallpaperBackupData,
  getTextByteLength,
  hashText,
  rewriteDesktopItemAssets,
  rewriteIconAsset,
  rewriteWallpaperAssets,
} from '@/lib/backup-core'
import type { DesktopProfile } from '@/types/desktop'

import { stableStringify } from './stable-json'
import type { SyncChannel, SyncSnapshotSummary } from './types'

const createAssetReference = (sha256: string) => `sha256:${sha256}`

/** 创建不含本地 localKey 的稳定同步快照，只读取资源元数据，不读取媒体内容。 */
export const createSyncSnapshot = async (
  channel: SyncChannel,
  profile: DesktopProfile,
): Promise<SyncSnapshotSummary> => {
  const desktopData =
    channel === 'desktop' ? createDesktopBackupData(profile) : undefined
  const wallpaperData =
    channel === 'wallpaper' ? createWallpaperBackupData(profile) : undefined
  const references = collectBackupAssetReferences(desktopData, wallpaperData)
  const assetsResult = await assetsRepository.getAssets(
    Array.from(references.keys()),
  )
  if (!assetsResult.success) throw new Error(assetsResult.error)

  const assetReferenceMap = new Map<string, string>()
  const uniqueAssets = new Map<string, number>()
  const syncAssets = new Map<string, SyncSnapshotSummary['assets'][number]>()
  assetsResult.data.forEach((asset) => {
    if (!asset.sha256) throw new Error(`资源缺少 SHA-256：${asset.id}`)
    assetReferenceMap.set(asset.id, createAssetReference(asset.sha256))
    uniqueAssets.set(asset.sha256, asset.size ?? asset.blob.size)
    if (!syncAssets.has(asset.sha256)) {
      syncAssets.set(asset.sha256, {
        sha256: asset.sha256,
        type: asset.type,
        name: asset.name,
        mimeType: asset.mimeType ?? (asset.blob.type || 'application/octet-stream'),
        size: asset.size ?? asset.blob.size,
      })
    }
  })

  const payload = desktopData
    ? {
        ...desktopData,
        customSearchEngines: desktopData.customSearchEngines.map((engine) => ({
          ...engine,
          icon: rewriteIconAsset(engine.icon, assetReferenceMap),
        })),
        panels: desktopData.panels.map((panel) => ({
          ...panel,
          items: panel.items.map((item) =>
            rewriteDesktopItemAssets(item, assetReferenceMap),
          ),
        })),
      }
    : {
        ...wallpaperData!,
        customItems: wallpaperData!.customItems.map((item) =>
          rewriteWallpaperAssets(item, assetReferenceMap),
        ),
      }
  const payloadText = stableStringify(payload)

  return {
    channel,
    payload,
    payloadText,
    payloadHash: await hashText(payloadText),
    assetCount: uniqueAssets.size,
    totalBytes:
      getTextByteLength(payloadText) +
      Array.from(uniqueAssets.values()).reduce(
        (total, size) => total + size,
        0,
      ),
    assets: Array.from(syncAssets.values()).sort((a, b) =>
      a.sha256.localeCompare(b.sha256),
    ),
  }
}
