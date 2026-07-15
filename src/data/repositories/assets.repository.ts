import { deskTabDb } from '@/data/local/db'
import type { PersistedAsset } from '@/data/local/db'
import { hashBlob } from '@/lib/backup-core/hash'

import type { RepositoryResult } from './desktop.repository'

const createAssetId = (type: 'icon' | 'wallpaper' | 'widget') => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${type}_${crypto.randomUUID()}`
  }

  return `${type}_${Date.now()}_${Math.random().toString(16).slice(2)}`
}

export type SaveAssetParams = {
  /** 资源类型。 */
  type: 'icon' | 'wallpaper' | 'widget'
  /** 资源名称。 */
  name: string
  /** Blob 数据。 */
  blob: Blob
  /** 已可信校验的 SHA-256，导入备份时避免重复计算。 */
  sha256?: string
}

const normalizeAssetMetadata = async (asset: PersistedAsset): Promise<PersistedAsset> => {
  if (asset.sha256 && asset.mimeType !== undefined && asset.size !== undefined) return asset
  const now = Date.now()
  return {
    ...asset,
    sha256: asset.sha256 ?? await hashBlob(asset.blob),
    mimeType: asset.mimeType ?? asset.blob.type ?? 'application/octet-stream',
    size: asset.size ?? asset.blob.size,
    updatedAt: asset.updatedAt ?? now,
  }
}

/** 本地资源仓储，隔离 Dexie 表结构，后续可替换为云端资源存储。 */
export const assetsRepository = {
  async saveAsset({
    type,
    name,
    blob,
    sha256,
  }: SaveAssetParams): Promise<RepositoryResult<string>> {
    try {
      const id = createAssetId(type)
      const now = Date.now()
      await deskTabDb.assets.put({
        id,
        type,
        name,
        blob,
        sha256: sha256 ?? await hashBlob(blob),
        mimeType: blob.type || 'application/octet-stream',
        size: blob.size,
        createdAt: now,
        updatedAt: now,
      })
      return { success: true, data: id }
    } catch (error) {
      console.error('保存本地资源失败', error)
      return { success: false, error: '保存本地资源失败' }
    }
  },

  async getAssets(ids: string[]): Promise<RepositoryResult<PersistedAsset[]>> {
    try {
      const records = await deskTabDb.assets.bulkGet(ids)
      const missingIds = ids.filter((_, index) => !records[index])
      if (missingIds.length > 0) {
        return { success: false, error: `本地资源不存在：${missingIds.join(', ')}` }
      }

      const assets: PersistedAsset[] = []
      for (const record of records) {
        if (!record) continue
        const normalized = await normalizeAssetMetadata(record)
        assets.push(normalized)
        if (normalized !== record) await deskTabDb.assets.put(normalized)
      }
      return { success: true, data: assets }
    } catch (error) {
      console.error('批量读取本地资源失败', error)
      return { success: false, error: '批量读取本地资源失败' }
    }
  },

  async removeAssets(ids: string[]): Promise<RepositoryResult<boolean>> {
    try {
      if (ids.length > 0) await deskTabDb.assets.bulkDelete(ids)
      return { success: true, data: true }
    } catch (error) {
      console.error('批量删除本地资源失败', error)
      return { success: false, error: '批量删除本地资源失败' }
    }
  },

  async getAssetBlob(id: string): Promise<RepositoryResult<Blob | null>> {
    try {
      const asset = await deskTabDb.assets.get(id)
      return { success: true, data: asset?.blob ?? null }
    } catch (error) {
      console.error('读取本地资源失败', error)
      return { success: false, error: '读取本地资源失败' }
    }
  },

  async getAssetBySha256(sha256: string): Promise<RepositoryResult<PersistedAsset | null>> {
    try {
      const asset = await deskTabDb.assets.where('sha256').equals(sha256).first()
      return { success: true, data: asset ? await normalizeAssetMetadata(asset) : null }
    } catch (error) {
      console.error('按哈希读取本地资源失败', error)
      return { success: false, error: '读取本地资源失败' }
    }
  },

  async removeAsset(id: string): Promise<RepositoryResult<boolean>> {
    try {
      await deskTabDb.assets.delete(id)
      return { success: true, data: true }
    } catch (error) {
      console.error('删除本地资源失败', error)
      return { success: false, error: '删除本地资源失败' }
    }
  },

  async removeUnusedAssets(
    usedAssetIds: Set<string>,
  ): Promise<RepositoryResult<{ removedCount: number; removedIds: string[] }>> {
    try {
      const assets = await deskTabDb.assets.toArray()
      const unusedIds = assets
        .map((asset) => asset.id)
        .filter((id) => !usedAssetIds.has(id))

      if (unusedIds.length > 0) {
        await deskTabDb.assets.bulkDelete(unusedIds)
      }

      return {
        success: true,
        data: {
          removedCount: unusedIds.length,
          removedIds: unusedIds,
        },
      }
    } catch (error) {
      console.error('清理无用本地资源失败', error)
      return { success: false, error: '清理无用本地资源失败' }
    }
  },
}
