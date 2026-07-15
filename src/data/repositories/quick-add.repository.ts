import { deskTabDb } from '@/data/local/db'
import type { SyncChannelState } from '@/lib/sync-core'
import type { DesktopProfile } from '@/types/desktop'

import type { RepositoryResult } from './desktop.repository'
import { createDefaultSyncChannelState } from './sync.repository'

export const QUICK_ADD_PROFILE_CONFLICT = '桌面数据已变化，请重试'

type CommitQuickAddParams = {
  /** 应用落位前读取到的档案更新时间；null 表示数据库尚无档案。 */
  expectedUpdatedAt: number | null
  /** 已完成快捷方式落位的新档案。 */
  profile: DesktopProfile
}

/**
 * 原子提交 Popup 新增结果与桌面同步脏标记。
 * 图标资源在调用前写入，事务失败时由上层负责回收。
 */
export const quickAddRepository = {
  async commit({
    expectedUpdatedAt,
    profile,
  }: CommitQuickAddParams): Promise<RepositoryResult<DesktopProfile>> {
    try {
      const savedProfile = await deskTabDb.transaction(
        'rw',
        deskTabDb.profiles,
        deskTabDb.syncSettings,
        deskTabDb.syncChannels,
        async () => {
          const currentProfile = await deskTabDb.profiles.get(profile.id)
          if ((currentProfile?.updatedAt ?? null) !== expectedUpdatedAt) {
            throw new Error(QUICK_ADD_PROFILE_CONFLICT)
          }

          const now = Date.now()
          const nextProfile: DesktopProfile = { ...profile, updatedAt: now }
          await deskTabDb.profiles.put(nextProfile)

          const currentChannel =
            (await deskTabDb.syncChannels.get('desktop')) ??
            createDefaultSyncChannelState('desktop')
          const settings = await deskTabDb.syncSettings.get('default')
          const nextChannel: SyncChannelState = {
            ...currentChannel,
            dirty: true,
            preferRemoteOnFirstSync: false,
            status: settings?.enabled ? 'dirty' : 'disabled',
            error: null,
            updatedAt: now,
          }
          await deskTabDb.syncChannels.put(nextChannel)

          return nextProfile
        },
      )
      return { success: true, data: savedProfile }
    } catch (error) {
      console.error('提交 Popup 快捷方式失败', error)
      return {
        success: false,
        error:
          error instanceof Error && error.message === QUICK_ADD_PROFILE_CONFLICT
            ? QUICK_ADD_PROFILE_CONFLICT
            : '保存快捷方式失败',
      }
    }
  },
}
