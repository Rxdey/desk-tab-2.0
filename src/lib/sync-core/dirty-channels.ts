import type { DesktopProfile } from '@/types/desktop'

import type { SyncChannel } from './types'

/** 根据 Profile 一级引用判断本次修改影响哪个同步通道。 */
export const getChangedSyncChannels = (
  profile: DesktopProfile,
  previousProfile: DesktopProfile,
): SyncChannel[] => {
  const channels: SyncChannel[] = []
  if (profile.wallpaper !== previousProfile.wallpaper)
    channels.push('wallpaper')

  if (
    profile.name !== previousProfile.name ||
    profile.grid !== previousProfile.grid ||
    profile.searchBar !== previousProfile.searchBar ||
    profile.searchEngines !== previousProfile.searchEngines ||
    profile.mask !== previousProfile.mask ||
    profile.display !== previousProfile.display ||
    profile.iconStyle !== previousProfile.iconStyle ||
    profile.panels !== previousProfile.panels
  ) {
    channels.push('desktop')
  }
  return channels
}
