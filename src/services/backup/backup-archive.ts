import {
  BlobReader,
  BlobWriter,
  TextReader,
  TextWriter,
  ZipReader,
  ZipWriter,
  type FileEntry,
} from '@zip.js/zip.js'

import type { PersistedAsset } from '@/data/local/db'
import {
  backupManifestSchema,
  collectBackupAssetReferences,
  desktopBackupDataSchema,
  getTextByteLength,
  hashBlob,
  hashText,
  validateDesktopBackupStructure,
  validateWallpaperBackupStructure,
  wallpaperBackupDataSchema,
  type BackupInspection,
  type BackupManifest,
  type BackupPayloadKind,
  type BackupResult,
  type DesktopBackupData,
  type WallpaperBackupData,
} from '@/lib/backup-core'

const MANIFEST_PATH = 'manifest.json'
const MAX_ARCHIVE_ENTRY_COUNT = 10_000
const MAX_JSON_BYTES = 10 * 1024 * 1024

type ExportArchiveParams = {
  /** 保存文件名。 */
  fileName: string
  /** 备份清单。 */
  manifest: BackupManifest
  /** JSON 负载文本。 */
  payloadTexts: Map<BackupPayloadKind, string>
  /** 需要写入的本地资源。 */
  assets: PersistedAsset[]
  /** 用户点击导出时预先获取的保存目标。 */
  destination: BackupArchiveDestination
}

type SaveFilePickerWindow = Window & {
  showSaveFilePicker?: (options: {
    suggestedName: string
    types: Array<{
      description: string
      accept: Record<string, string[]>
    }>
  }) => Promise<{
    createWritable: () => Promise<WritableStream<Uint8Array>>
  }>
}

export type BackupArchiveDestination =
  | { kind: 'stream'; writable: WritableStream<Uint8Array> }
  | { kind: 'blob' }

/** 放弃尚未完成的流式目标；Blob 回退模式无需处理。 */
export const discardBackupArchiveDestination = async (
  destination?: BackupArchiveDestination,
) => {
  if (destination?.kind !== 'stream') return
  try {
    await destination.writable.abort()
  } catch (error) {
    console.error('取消未完成备份文件失败', error)
  }
}

const parseJson = (value: string, errorMessage: string): BackupResult<unknown> => {
  try {
    return { success: true, data: JSON.parse(value) as unknown }
  } catch (error) {
    console.error(errorMessage, error)
    return { success: false, error: errorMessage }
  }
}

const getFileEntries = async (file: File) => {
  const reader = new ZipReader(new BlobReader(file))
  try {
    const entries = await reader.getEntries()
    return entries.filter((entry): entry is FileEntry => !entry.directory)
  } finally {
    await reader.close()
  }
}

const readEntryText = async (file: File, path: string) => {
  const reader = new ZipReader(new BlobReader(file))
  try {
    const entries = await reader.getEntries()
    const entry = entries.find((item): item is FileEntry => !item.directory && item.filename === path)
    return entry ? await entry.getData(new TextWriter()) : null
  } finally {
    await reader.close()
  }
}

const isSafeArchivePath = (path: string) =>
  path.length > 0 &&
  !path.startsWith('/') &&
  !path.startsWith('\\') &&
  !path.includes('..') &&
  !path.includes('\\')

const getRequiredPayloadKinds = (scope: BackupManifest['scope']): BackupPayloadKind[] =>
  scope === 'full' ? ['desktop', 'wallpaper'] : [scope]

/** 检查备份结构和 JSON 负载，二进制哈希在确认导入后逐个验证。 */
export const inspectBackupArchive = async (file: File): Promise<BackupResult<BackupInspection>> => {
  try {
    const entries = await getFileEntries(file)
    if (entries.length === 0 || entries.length > MAX_ARCHIVE_ENTRY_COUNT) {
      return { success: false, error: '备份文件为空或包含过多条目' }
    }
    if (entries.some((entry) => !isSafeArchivePath(entry.filename))) {
      return { success: false, error: '备份文件包含非法路径' }
    }
    const entryMap = new Map(entries.map((entry) => [entry.filename, entry]))
    if (entryMap.size !== entries.length) {
      return { success: false, error: '备份文件包含重复路径' }
    }

    const manifestEntry = entryMap.get(MANIFEST_PATH)
    if (!manifestEntry || manifestEntry.uncompressedSize > MAX_JSON_BYTES) {
      return { success: false, error: '备份清单不存在或体积异常' }
    }
    const manifestText = await readEntryText(file, MANIFEST_PATH)
    if (!manifestText || getTextByteLength(manifestText) > MAX_JSON_BYTES) {
      return { success: false, error: '备份清单不存在或体积异常' }
    }
    const parsedManifest = parseJson(manifestText, '备份清单不是有效 JSON')
    if (!parsedManifest.success) return parsedManifest
    const manifestResult = backupManifestSchema.safeParse(parsedManifest.data)
    if (!manifestResult.success) {
      console.error('备份清单校验失败', manifestResult.error)
      return { success: false, error: '备份格式或版本不受支持' }
    }
    const manifest = manifestResult.data as BackupManifest
    if (
      manifest.payloads.some((payload) =>
        payload.path !== (payload.kind === 'desktop' ? 'data/desktop.json' : 'data/wallpaper.json')) ||
      manifest.assets.some((asset) => asset.path !== `objects/${asset.sha256}`)
    ) {
      return { success: false, error: '备份清单包含无效内容路径' }
    }
    const requiredKinds = getRequiredPayloadKinds(manifest.scope)
    if (
      manifest.payloads.length !== requiredKinds.length ||
      requiredKinds.some((kind) => !manifest.payloads.some((entry) => entry.kind === kind))
    ) {
      return { success: false, error: '备份范围与负载内容不一致' }
    }

    const allowedPaths = new Set([MANIFEST_PATH])
    manifest.payloads.forEach((entry) => allowedPaths.add(entry.path))
    manifest.assets.forEach((entry) => allowedPaths.add(entry.path))
    if (entries.some((entry) => !allowedPaths.has(entry.filename))) {
      return { success: false, error: '备份文件包含未声明内容' }
    }

    const sourceIds = new Set<string>()
    for (const asset of manifest.assets) {
      if (sourceIds.has(asset.sourceId)) return { success: false, error: '备份包含重复资源 ID' }
      sourceIds.add(asset.sourceId)
      const entry = entryMap.get(asset.path)
      if (!entry || entry.uncompressedSize !== asset.size) {
        return { success: false, error: `资源缺失或大小不一致：${asset.name}` }
      }
      if (entry.compressionMethod !== 0) {
        return { success: false, error: '备份中的媒体资源不允许压缩存储' }
      }
    }

    let desktopData: DesktopBackupData | undefined
    let wallpaperData: WallpaperBackupData | undefined
    for (const payload of manifest.payloads) {
      const entry = entryMap.get(payload.path)
      if (!entry || entry.uncompressedSize !== payload.size || payload.size > MAX_JSON_BYTES) {
        return { success: false, error: `备份负载缺失或大小异常：${payload.kind}` }
      }
      const text = await readEntryText(file, payload.path)
      if (text === null || await hashText(text) !== payload.sha256) {
        return { success: false, error: `备份负载校验失败：${payload.kind}` }
      }
      const parsed = parseJson(text, `备份负载不是有效 JSON：${payload.kind}`)
      if (!parsed.success) return parsed
      if (payload.kind === 'desktop') {
        const result = desktopBackupDataSchema.safeParse(parsed.data)
        if (!result.success) {
          console.error('桌面备份负载校验失败', result.error)
          return { success: false, error: '桌面备份数据结构无效' }
        }
        desktopData = result.data as DesktopBackupData
        const structureError = validateDesktopBackupStructure(desktopData)
        if (structureError) return { success: false, error: structureError }
      } else {
        const result = wallpaperBackupDataSchema.safeParse(parsed.data)
        if (!result.success) {
          console.error('壁纸备份负载校验失败', result.error)
          return { success: false, error: '壁纸备份数据结构无效' }
        }
        wallpaperData = result.data as WallpaperBackupData
        const structureError = validateWallpaperBackupStructure(wallpaperData)
        if (structureError) return { success: false, error: structureError }
      }
    }

    const referencedAssets = collectBackupAssetReferences(desktopData, wallpaperData)
    if (
      referencedAssets.size !== manifest.assets.length ||
      Array.from(referencedAssets).some(([sourceId, type]) =>
        !manifest.assets.some((asset) => asset.sourceId === sourceId && asset.type === type))
    ) {
      return { success: false, error: '备份资源清单与配置引用不一致' }
    }

    return {
      success: true,
      data: {
        manifest,
        desktopData,
        wallpaperData,
        fileSize: file.size,
        panelCount: desktopData?.panels.length ?? 0,
        itemCount: desktopData?.panels.reduce((count, panel) => count + panel.items.length, 0) ?? 0,
        wallpaperCount: wallpaperData?.customItems.length ?? 0,
        assetCount: manifest.assets.length,
      },
    }
  } catch (error) {
    console.error('读取备份文件失败', error)
    return { success: false, error: '无法读取备份文件，请确认文件未损坏' }
  }
}

/** 顺序读取并校验包内二进制对象。 */
export const readVerifiedBackupAssets = async (
  file: File,
  manifest: BackupManifest,
  onObject: (
    sha256: string,
    blob: Blob,
    entries: BackupManifest['assets'],
  ) => Promise<void>,
): Promise<BackupResult<boolean>> => {
  const reader = new ZipReader(new BlobReader(file))
  try {
    const entries = await reader.getEntries()
    const entryMap = new Map(
      entries.filter((entry): entry is FileEntry => !entry.directory).map((entry) => [entry.filename, entry]),
    )
    const handledHashes = new Set<string>()
    for (const asset of manifest.assets) {
      if (handledHashes.has(asset.sha256)) continue
      const entry = entryMap.get(asset.path)
      if (!entry) return { success: false, error: `备份资源缺失：${asset.name}` }
      const blob = await entry.getData(new BlobWriter(asset.mimeType || 'application/octet-stream'))
      if (blob.size !== asset.size || await hashBlob(blob) !== asset.sha256) {
        return { success: false, error: `备份资源校验失败：${asset.name}` }
      }
      await onObject(
        asset.sha256,
        blob,
        manifest.assets.filter((item) => item.sha256 === asset.sha256),
      )
      handledHashes.add(asset.sha256)
    }
    return { success: true, data: true }
  } catch (error) {
    console.error('读取备份资源失败', error)
    return { success: false, error: '读取备份资源失败' }
  } finally {
    await reader.close()
  }
}

const populateArchive = async <T>(
  writer: ZipWriter<T>,
  manifest: BackupManifest,
  payloadTexts: Map<BackupPayloadKind, string>,
  assets: PersistedAsset[],
) => {
  await writer.add(MANIFEST_PATH, new TextReader(JSON.stringify(manifest)), { level: 6 })
  for (const payload of manifest.payloads) {
    const text = payloadTexts.get(payload.kind)
    if (text === undefined) throw new Error(`缺少导出负载：${payload.kind}`)
    await writer.add(payload.path, new TextReader(text), { level: 6 })
  }
  const assetById = new Map(assets.map((asset) => [asset.id, asset]))
  const writtenHashes = new Set<string>()
  for (const assetEntry of manifest.assets) {
    if (writtenHashes.has(assetEntry.sha256)) continue
    const asset = assetById.get(assetEntry.sourceId)
    if (!asset) throw new Error(`缺少本地资源：${assetEntry.sourceId}`)
    await writer.add(assetEntry.path, new BlobReader(asset.blob), { level: 0 })
    writtenHashes.add(assetEntry.sha256)
  }
}

const triggerBlobDownload = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = fileName
  anchor.click()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}

/** 在用户点击事件仍有效时获取保存目标，避免异步打包后失去文件选择权限。 */
export const prepareBackupArchiveDestination = async (
  fileName: string,
): Promise<BackupResult<BackupArchiveDestination>> => {
  const picker = (window as SaveFilePickerWindow).showSaveFilePicker
  if (!picker) return { success: true, data: { kind: 'blob' } }
  try {
    const handle = await picker({
      suggestedName: fileName,
      types: [{ description: 'DeskTab ZIP 备份', accept: { 'application/zip': ['.zip'] } }],
    })
    return { success: true, data: { kind: 'stream', writable: await handle.createWritable() } }
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return { success: false, error: '已取消导出', canceled: true }
    }
    console.error('打开备份保存位置失败', error)
    return { success: false, error: '无法打开备份保存位置' }
  }
}

/** 写入本地备份文件；Chrome 使用流式保存，其余浏览器回退为 Blob 下载。 */
export const writeBackupArchive = async ({
  fileName,
  manifest,
  payloadTexts,
  assets,
  destination,
}: ExportArchiveParams): Promise<BackupResult<boolean>> => {
  try {
    if (destination.kind === 'stream') {
      const writer = new ZipWriter<unknown>(destination.writable)
      await populateArchive(writer, manifest, payloadTexts, assets)
      await writer.close()
      return { success: true, data: true }
    }

    const blobWriter = new BlobWriter('application/zip')
    const writer = new ZipWriter(blobWriter)
    await populateArchive(writer, manifest, payloadTexts, assets)
    const blob = await writer.close()
    triggerBlobDownload(blob, fileName)
    return { success: true, data: true }
  } catch (error) {
    console.error('写入本地备份失败', error)
    return { success: false, error: '写入本地备份失败' }
  }
}
