import { assetsRepository } from '@/data/repositories/assets.repository'
import { collectProfileAssetReferences } from '@/lib/backup-core'
import type { DesktopProfile, DesktopWallpaperItem } from '@/types/desktop'

/** 删除单个上传壁纸关联的本地资源。 */
export const removeWallpaperAsset = (item: DesktopWallpaperItem) => {
  if (item.source !== 'upload' || !item.localKey) return
  void assetsRepository.removeAsset(item.localKey).then((result) => {
    if (!result.success) console.error('删除本地壁纸资源失败', result.error)
  })
}

/** 根据最终 Profile 引用关系异步清理无用资源。 */
export const cleanupUnusedAssetsForProfile = (profile: DesktopProfile) => {
  void assetsRepository
    .removeUnusedAssets(
      new Set(collectProfileAssetReferences(profile).keys()),
    )
    .then((result) => {
      if (!result.success) console.error('清理无用本地资源失败', result.error)
    })
}
