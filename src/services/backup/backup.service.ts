import { DESKTOP_PROFILE_SCHEMA_VERSION } from '@/constants/desktop'
import { assetsRepository } from '@/data/repositories/assets.repository'
import { backupRepository } from '@/data/repositories/backup.repository'
import {
  buildImportedProfile,
  collectBackupAssetReferences,
  collectProfileAssetReferences,
  createDesktopBackupData,
  createWallpaperBackupData,
  getTextByteLength,
  hashText,
  type BackupInspection,
  type BackupImportMode,
  type BackupManifest,
  type BackupPayloadEntry,
  type BackupPayloadKind,
  type BackupResult,
  type BackupScope,
  type ExportSummary,
  type ImportSummary,
} from '@/lib/backup-core'
import type { DesktopProfile } from '@/types/desktop'

import {
  discardBackupArchiveDestination,
  inspectBackupArchive,
  prepareBackupArchiveDestination,
  readVerifiedBackupAssets,
  writeBackupArchive,
  type BackupArchiveDestination,
} from './backup-archive'

const createPackageId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `backup_${Date.now()}_${Math.random().toString(16).slice(2)}`
}

const formatTimestamp = (date = new Date()) => {
  const pad = (value: number) => String(value).padStart(2, '0')
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    '-',
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join('')
}

const getBackupFileName = (scope: BackupScope) => {
  const label = scope === 'desktop' ? 'desktop' : scope === 'wallpaper' ? 'wallpapers' : 'full'
  return `desktab-${label}-${formatTimestamp()}.zip`
}

export type PreparedBackupExport = {
  /** 最终导出文件名。 */
  fileName: string
  /** 已由用户确认的文件保存目标。 */
  destination: BackupArchiveDestination
}

/** 先取得保存目标，用户取消时不进入 ZIP 生成阶段。 */
const prepareExportBackup = async (
  scope: BackupScope,
): Promise<BackupResult<PreparedBackupExport>> => {
  const fileName = getBackupFileName(scope)
  const destinationResult = await prepareBackupArchiveDestination(fileName)
  if (!destinationResult.success) return destinationResult
  return {
    success: true,
    data: { fileName, destination: destinationResult.data },
  }
}

const createPayloadEntry = async (
  kind: BackupPayloadKind,
  text: string,
): Promise<BackupPayloadEntry> => ({
  kind,
  path: kind === 'desktop' ? 'data/desktop.json' : 'data/wallpaper.json',
  size: getTextByteLength(text),
  sha256: await hashText(text),
})

/** 本地备份服务，编排快照、ZIP 与 IndexedDB，不持有 UI 状态。 */
export const backupService = {
  prepareExportBackup,

  inspectBackup(file: File) {
    if (!file.name.toLowerCase().endsWith('.zip')) {
      return Promise.resolve({
        success: false as const,
        error: '仅支持 .zip 格式的 DeskTab 备份文件',
      })
    }
    return inspectBackupArchive(file)
  },

  async exportBackup(
    scope: BackupScope,
    profile: DesktopProfile,
    preparedExport?: PreparedBackupExport,
  ): Promise<BackupResult<ExportSummary>> {
    let destination: BackupArchiveDestination | undefined
    try {
      const preparedResult = preparedExport
        ? { success: true as const, data: preparedExport }
        : await prepareExportBackup(scope)
      if (!preparedResult.success) return preparedResult
      const { fileName } = preparedResult.data
      destination = preparedResult.data.destination
      const desktopData = scope === 'desktop' || scope === 'full'
        ? createDesktopBackupData(profile)
        : undefined
      const wallpaperData = scope === 'wallpaper' || scope === 'full'
        ? createWallpaperBackupData(profile)
        : undefined
      const payloadTexts = new Map<BackupPayloadKind, string>()
      if (desktopData) payloadTexts.set('desktop', JSON.stringify(desktopData))
      if (wallpaperData) payloadTexts.set('wallpaper', JSON.stringify(wallpaperData))

      const payloads: BackupPayloadEntry[] = []
      for (const [kind, text] of payloadTexts) {
        payloads.push(await createPayloadEntry(kind, text))
      }

      const references = collectBackupAssetReferences(desktopData, wallpaperData)
      const assetResult = await assetsRepository.getAssets(Array.from(references.keys()))
      if (!assetResult.success) {
        await discardBackupArchiveDestination(destination)
        return assetResult
      }
      const assets = assetResult.data
      const manifestAssets: BackupManifest['assets'] = assets.map((asset) => {
        if (!asset.sha256) throw new Error(`资源缺少 SHA-256：${asset.id}`)
        return {
          sourceId: asset.id,
          sha256: asset.sha256,
          type: references.get(asset.id) ?? asset.type,
          name: asset.name,
          mimeType: asset.mimeType ?? asset.blob.type ?? 'application/octet-stream',
          size: asset.size ?? asset.blob.size,
          path: `objects/${asset.sha256}`,
        }
      })
      const manifest: BackupManifest = {
        format: 'desktab-backup',
        formatVersion: 2,
        profileSchemaVersion: DESKTOP_PROFILE_SCHEMA_VERSION,
        packageId: createPackageId(),
        scope,
        exportedAt: Date.now(),
        payloads,
        assets: manifestAssets,
      }
      const writeResult = await writeBackupArchive({
        fileName,
        manifest,
        payloadTexts,
        assets,
        destination,
      })
      if (!writeResult.success) {
        await discardBackupArchiveDestination(destination)
        return writeResult
      }

      const uniqueAssetBytes = Array.from(
        new Map(manifestAssets.map((asset) => [asset.sha256, asset.size])).values(),
      ).reduce((total, size) => total + size, 0)
      return {
        success: true,
        data: {
          scope,
          fileName,
          assetCount: manifestAssets.length,
          totalBytes: payloads.reduce((total, payload) => total + payload.size, 0) + uniqueAssetBytes,
        },
      }
    } catch (error) {
      console.error('导出本地备份失败', error)
      await discardBackupArchiveDestination(destination)
      return { success: false, error: '导出本地备份失败' }
    }
  },

  async importBackup(
    file: File,
    inspection: BackupInspection,
    mode: BackupImportMode,
    currentProfile: DesktopProfile,
  ): Promise<BackupResult<ImportSummary>> {
    const stagedAssetIds: string[] = []
    try {
      const currentAssetHashes = new Map<string, string>()
      if (inspection.wallpaperData && mode === 'merge') {
        const currentReferences = collectProfileAssetReferences(currentProfile)
        const currentAssetsResult = await assetsRepository.getAssets(Array.from(currentReferences.keys()))
        if (currentAssetsResult.success) {
          currentAssetsResult.data.forEach((asset) => {
            if (asset.sha256) currentAssetHashes.set(asset.id, asset.sha256)
          })
        } else {
          console.warn('读取现有资源哈希失败，将跳过本地壁纸内容去重', currentAssetsResult.error)
        }
      }

      const assetIdMap = new Map<string, string>()
      const importedAssetHashes = new Map(
        inspection.manifest.assets.map((asset) => [asset.sourceId, asset.sha256]),
      )
      const readResult = await readVerifiedBackupAssets(
        file,
        inspection.manifest,
        async (sha256, blob, entries) => {
          for (const entry of entries) {
            const saveResult = await assetsRepository.saveAsset({
              type: entry.type,
              name: entry.name,
              blob,
              sha256,
            })
            if (!saveResult.success) throw new Error(saveResult.error)
            stagedAssetIds.push(saveResult.data)
            assetIdMap.set(entry.sourceId, saveResult.data)
          }
        },
      )
      if (!readResult.success) {
        await assetsRepository.removeAssets(stagedAssetIds)
        return readResult
      }

      const summary = buildImportedProfile({
        currentProfile,
        mode,
        desktopData: inspection.desktopData,
        wallpaperData: inspection.wallpaperData,
        assetIdMap,
        importedAssetHashes,
        currentAssetHashes,
      })
      const retainedAssetIds = new Set(collectProfileAssetReferences(summary.profile).keys())
      const commitResult = await backupRepository.commitImportedProfile(
        summary.profile,
        retainedAssetIds,
      )
      if (!commitResult.success) {
        await assetsRepository.removeAssets(stagedAssetIds)
        return commitResult
      }
      return {
        success: true,
        data: { ...summary, profile: commitResult.data },
      }
    } catch (error) {
      console.error('导入本地备份失败', error)
      await assetsRepository.removeAssets(stagedAssetIds)
      return { success: false, error: '导入本地备份失败，当前数据未被替换' }
    }
  },
}
