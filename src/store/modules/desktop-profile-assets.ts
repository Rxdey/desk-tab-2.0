import { DEFAULT_PROFILE_ID } from '@/constants/desktop'
import { assetsRepository } from '@/data/repositories/assets.repository'
import { desktopRepository } from '@/data/repositories/desktop.repository'
import { collectProfileAssetReferences } from '@/lib/backup-core'
import type { DesktopProfile, DesktopWallpaperItem } from '@/types/desktop'

/** 删除单个上传壁纸关联的本地资源。 */
export const removeWallpaperAsset = (item: DesktopWallpaperItem) => {
  if (item.source !== 'upload' || !item.localKey) return
  scheduleUnusedAssetCleanup()
}

let cleanupTimer: ReturnType<typeof setTimeout> | null = null

/** 延迟到 Profile 自动保存后，再根据数据库中的最新引用清理资源。 */
export const scheduleUnusedAssetCleanup = () => {
  if (cleanupTimer) clearTimeout(cleanupTimer)
  cleanupTimer = setTimeout(() => {
    cleanupTimer = null
    void import('./desktop-profile.store').then(async ({ flushDesktopProfilePersistence }) => {
      if (!await flushDesktopProfilePersistence()) return
      const profileResult = await desktopRepository.getProfile(DEFAULT_PROFILE_ID)
      if (!profileResult.success || !profileResult.data) {
        if (!profileResult.success) {
          console.error('读取最新桌面档案以清理资源失败', profileResult.error)
        }
        return
      }
      const result = await assetsRepository.removeUnusedAssets(
        new Set(collectProfileAssetReferences(profileResult.data).keys()),
      )
      if (!result.success) console.error('清理无用本地资源失败', result.error)
    })
  }, 800)
}

/** 兼容 Store 现有调用；清理时不使用可能过期的传入快照。 */
export const cleanupUnusedAssetsForProfile = (_profile: DesktopProfile) => {
  scheduleUnusedAssetCleanup()
}
