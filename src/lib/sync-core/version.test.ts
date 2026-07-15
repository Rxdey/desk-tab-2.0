import { describe, expect, it } from 'vitest'

import type { SyncHead } from './types'
import { resolveSyncVersion } from './version'

const createHead = (patch: Partial<SyncHead> = {}): SyncHead => ({
  protocolVersion: 2,
  channel: 'desktop',
  snapshotId: 'snapshot-base',
  parentSnapshotId: null,
  revision: 1,
  payloadHash: 'hash-base',
  deviceId: 'device-a',
  createdAt: 1,
  ...patch,
})

describe('resolveSyncVersion', () => {
  it('远端不存在时上传本地快照', () => {
    expect(
      resolveSyncVersion({
        localPayloadHash: 'hash-local',
        baseSnapshotId: null,
        basePayloadHash: null,
        remoteHead: null,
      }),
    ).toBe('upload')
  })

  it('本地与远端 Hash 相同时无需处理', () => {
    expect(
      resolveSyncVersion({
        localPayloadHash: 'hash-same',
        baseSnapshotId: 'snapshot-old',
        basePayloadHash: 'hash-old',
        remoteHead: createHead({ payloadHash: 'hash-same' }),
      }),
    ).toBe('none')
  })

  it('只有本地偏离共同基线时上传', () => {
    expect(
      resolveSyncVersion({
        localPayloadHash: 'hash-local',
        baseSnapshotId: 'snapshot-base',
        basePayloadHash: 'hash-base',
        remoteHead: createHead(),
      }),
    ).toBe('upload')
  })

  it('只有远端偏离共同基线时拉取', () => {
    expect(
      resolveSyncVersion({
        localPayloadHash: 'hash-base',
        baseSnapshotId: 'snapshot-base',
        basePayloadHash: 'hash-base',
        remoteHead: createHead({
          snapshotId: 'snapshot-remote',
          parentSnapshotId: 'snapshot-base',
          payloadHash: 'hash-remote',
        }),
      }),
    ).toBe('pull')
  })

  it('双方都偏离共同基线时进入冲突', () => {
    expect(
      resolveSyncVersion({
        localPayloadHash: 'hash-local',
        baseSnapshotId: 'snapshot-base',
        basePayloadHash: 'hash-base',
        remoteHead: createHead({
          snapshotId: 'snapshot-remote',
          parentSnapshotId: 'snapshot-base',
          payloadHash: 'hash-remote',
        }),
      }),
    ).toBe('conflict')
  })

  it('没有共同基线且远端内容不同时要求人工选择', () => {
    expect(
      resolveSyncVersion({
        localPayloadHash: 'hash-local',
        baseSnapshotId: null,
        basePayloadHash: null,
        remoteHead: createHead(),
      }),
    ).toBe('conflict')
  })

  it('新设备没有共同基线时优先采用已有远端版本', () => {
    expect(
      resolveSyncVersion({
        localPayloadHash: 'hash-new-device',
        baseSnapshotId: null,
        basePayloadHash: null,
        remoteHead: createHead(),
        preferRemoteWithoutBaseline: true,
      }),
    ).toBe('pull')
  })
})
