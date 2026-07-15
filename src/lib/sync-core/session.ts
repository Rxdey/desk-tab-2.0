import type { SyncChannelState } from './types'

/** 判断同步开始后，当前同步通道是否又发生了本地变化。 */
export const hasSyncSessionChanged = (
  versionAtStart: number,
  currentVersion: number,
) =>
  versionAtStart !== currentVersion

/** 成功结果不能覆盖同步过程中产生的新脏标记。 */
export const preserveConcurrentDirtyState = (
  channel: SyncChannelState,
  changedDuringSync: boolean,
): SyncChannelState =>
  changedDuringSync && channel.status === 'clean'
    ? {
        ...channel,
        dirty: true,
        status: 'dirty',
        updatedAt: Date.now(),
      }
    : channel
