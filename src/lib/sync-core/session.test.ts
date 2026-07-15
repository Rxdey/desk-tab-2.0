import { describe, expect, it } from 'vitest'

import { createDefaultProfile } from '@/constants/desktop'
import { createDefaultSyncChannelState } from '@/data/repositories/sync.repository'

import {
  hasSyncSessionChanged,
  preserveConcurrentDirtyState,
} from './session'

describe('同步会话并发保护', () => {
  it('Profile 引用或通道版本变化时识别为并发修改', () => {
    const profile = createDefaultProfile()
    expect(hasSyncSessionChanged(1, 1, profile, profile)).toBe(false)
    expect(hasSyncSessionChanged(1, 2, profile, profile)).toBe(true)
    expect(hasSyncSessionChanged(1, 1, profile, { ...profile })).toBe(true)
  })

  it('成功结果不会清除同步过程中产生的新修改', () => {
    const clean = {
      ...createDefaultSyncChannelState('desktop'),
      dirty: false,
      status: 'clean' as const,
    }
    expect(preserveConcurrentDirtyState(clean, true)).toMatchObject({
      dirty: true,
      status: 'dirty',
    })
  })

  it('冲突状态不会被普通脏状态覆盖', () => {
    const conflict = {
      ...createDefaultSyncChannelState('desktop'),
      status: 'conflict' as const,
    }
    expect(preserveConcurrentDirtyState(conflict, true)).toBe(conflict)
  })
})
