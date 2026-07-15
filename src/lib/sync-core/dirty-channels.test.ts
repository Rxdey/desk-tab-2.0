import { describe, expect, it } from 'vitest'

import { createDefaultProfile } from '@/constants/desktop'

import { getChangedSyncChannels } from './dirty-channels'

describe('getChangedSyncChannels', () => {
  it('相同 Profile 不标脏', () => {
    const profile = createDefaultProfile()
    expect(getChangedSyncChannels(profile, profile)).toEqual([])
  })

  it('桌面配置变化只标记桌面通道', () => {
    const previous = createDefaultProfile()
    const profile = {
      ...previous,
      grid: { ...previous.grid, row: previous.grid.row + 1 },
    }
    expect(getChangedSyncChannels(profile, previous)).toEqual(['desktop'])
  })

  it('壁纸变化只标记壁纸通道', () => {
    const previous = createDefaultProfile()
    const profile = {
      ...previous,
      wallpaper: {
        ...previous.wallpaper,
        strategy: { ...previous.wallpaper.strategy },
      },
    }
    expect(getChangedSyncChannels(profile, previous)).toEqual(['wallpaper'])
  })

  it('完整导入类变化同时标记两个通道', () => {
    const previous = createDefaultProfile()
    const profile = {
      ...previous,
      panels: [...previous.panels],
      wallpaper: { ...previous.wallpaper },
    }
    expect(getChangedSyncChannels(profile, previous)).toEqual([
      'wallpaper',
      'desktop',
    ])
  })
})
