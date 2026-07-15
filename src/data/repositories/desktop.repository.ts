import { deskTabDb } from '@/data/local/db'
import { mergeDesktopProfiles } from '@/lib/desktop-core/profile-merge'
import type { DesktopProfile } from '@/types/desktop'

export type RepositoryResult<T> =
  | {
      success: true
      data: T
    }
  | {
      success: false
      error: string
    }

/** 桌面档案仓储，隔离 IndexedDB 细节，后续可切到云同步数据源。 */
export const desktopRepository = {
  async getProfile(id: string): Promise<RepositoryResult<DesktopProfile | null>> {
    try {
      const profile = await deskTabDb.profiles.get(id)
      return { success: true, data: profile ?? null }
    } catch (error) {
      console.error('读取桌面档案失败', error)
      return { success: false, error: '读取桌面档案失败' }
    }
  },

  async saveProfile(
    profile: DesktopProfile,
    baseProfile?: DesktopProfile | null,
  ): Promise<RepositoryResult<DesktopProfile>> {
    try {
      const nextProfile = await deskTabDb.transaction(
        'rw',
        deskTabDb.profiles,
        async () => {
          const persisted = await deskTabDb.profiles.get(profile.id)
          const merged =
            persisted &&
            baseProfile &&
            persisted.updatedAt !== baseProfile.updatedAt
              ? mergeDesktopProfiles(baseProfile, profile, persisted)
              : profile
          const nextUpdatedAt = Math.max(
            Date.now(),
            (persisted?.updatedAt ?? 0) + 1,
          )
          const next = { ...merged, updatedAt: nextUpdatedAt }
          await deskTabDb.profiles.put(next)
          return next
        },
      )
      return { success: true, data: nextProfile }
    } catch (error) {
      console.error('保存桌面档案失败', error)
      return { success: false, error: '保存桌面档案失败' }
    }
  },

  async clearAllData(): Promise<RepositoryResult<boolean>> {
    try {
      await deskTabDb.transaction(
        'rw',
        deskTabDb.profiles,
        deskTabDb.assets,
        deskTabDb.syncSettings,
        deskTabDb.syncChannels,
        deskTabDb.syncLogs,
        async () => {
          await deskTabDb.profiles.clear()
          await deskTabDb.assets.clear()
          await deskTabDb.syncSettings.clear()
          await deskTabDb.syncChannels.clear()
          await deskTabDb.syncLogs.clear()
        },
      )
      return { success: true, data: true }
    } catch (error) {
      console.error('清空本地数据失败', error)
      return { success: false, error: '清空本地数据失败' }
    }
  },
}
