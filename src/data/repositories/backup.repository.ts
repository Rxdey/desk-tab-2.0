import { deskTabDb } from '@/data/local/db'
import type { DesktopProfile } from '@/types/desktop'

import type { RepositoryResult } from './desktop.repository'

/** 备份恢复仓储，提供 Profile 与资源清理的一次性提交边界。 */
export const backupRepository = {
  async commitImportedProfile(
    profile: DesktopProfile,
    retainedAssetIds: Set<string>,
  ): Promise<RepositoryResult<DesktopProfile>> {
    try {
      const nextProfile = { ...profile, updatedAt: Date.now() }
      await deskTabDb.transaction('rw', deskTabDb.profiles, deskTabDb.assets, async () => {
        await deskTabDb.profiles.put(nextProfile)
        const allAssetIds = await deskTabDb.assets.toCollection().primaryKeys()
        const unusedIds = allAssetIds.filter((id) => !retainedAssetIds.has(String(id)))
        if (unusedIds.length > 0) await deskTabDb.assets.bulkDelete(unusedIds)
      })
      return { success: true, data: nextProfile }
    } catch (error) {
      console.error('提交导入备份失败', error)
      return { success: false, error: '提交导入备份失败，当前数据未被替换' }
    }
  },
}
