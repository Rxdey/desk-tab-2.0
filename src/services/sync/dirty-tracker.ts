import { type SyncChannel, getChangedSyncChannels } from '@/lib/sync-core'
import { useDesktopProfileStore } from '@/store/modules/desktop-profile.store'

let stopTracker: (() => void) | null = null
let suppressionCount = 0

/** 仅订阅 Profile 修改并标脏，不计算 Hash、不触发同步。 */
export const startDesktopSyncDirtyTracker = (
  markDirty: (channels: SyncChannel[]) => void,
) => {
  if (stopTracker) return stopTracker
  stopTracker = useDesktopProfileStore.subscribe((state, previousState) => {
    if (suppressionCount > 0 || !state.isHydrated) return
    const channels = getChangedSyncChannels(
      state.profile,
      previousState.profile,
    )
    if (channels.length > 0) markDirty(channels)
  })
  return stopTracker
}

/** 远端采用或清空数据时，避免把系统动作误判为用户修改。 */
export const runWithoutSyncDirtyTracking = async <T>(
  task: () => Promise<T>,
) => {
  suppressionCount += 1
  try {
    return await task()
  } finally {
    suppressionCount = Math.max(0, suppressionCount - 1)
  }
}
