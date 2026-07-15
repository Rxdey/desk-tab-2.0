import Dexie, { type EntityTable, type Table } from 'dexie'

import type { SyncChannelState, SyncLog, SyncSettings, WebDavConnectionConfig } from '@/lib/sync-core'
import type { DesktopProfile } from '@/types/desktop'

export type PersistedAsset = {
  /** 资源唯一标识。 */
  id: string
  /** 资源类型。 */
  type: 'icon' | 'wallpaper' | 'widget'
  /** 资源名称。 */
  name: string
  /** Blob 数据。 */
  blob: Blob
  /** 内容 SHA-256，旧资源首次用于备份时补全。 */
  sha256?: string
  /** Blob MIME 类型。 */
  mimeType?: string
  /** Blob 字节长度。 */
  size?: number
  /** 创建时间戳。 */
  createdAt: number
  /** 更新时间戳。 */
  updatedAt?: number
}

export class DeskTabDatabase extends Dexie {
  profiles!: EntityTable<DesktopProfile, 'id'>
  assets!: EntityTable<PersistedAsset, 'id'>
  syncSettings!: EntityTable<SyncSettings, 'id'>
  syncChannels!: EntityTable<SyncChannelState, 'channel'>
  syncLogs!: Table<SyncLog, number>
  webDavConnections!: EntityTable<WebDavConnectionConfig, 'id'>

  constructor() {
    super('desk-tab')

    this.version(1).stores({
      profiles: 'id, updatedAt',
      assets: 'id, type, createdAt',
    })

    this.version(2).stores({
      profiles: 'id, updatedAt',
      assets: 'id, type, createdAt, sha256',
    })

    this.version(3).stores({
      profiles: 'id, updatedAt',
      assets: 'id, type, createdAt, sha256',
      syncSettings: 'id, updatedAt',
      syncChannels: 'channel, status, updatedAt',
      syncLogs: '++id, createdAt, channel, action',
    })

    this.version(4).stores({
      profiles: 'id, updatedAt',
      assets: 'id, type, createdAt, sha256',
      syncSettings: 'id, updatedAt',
      syncChannels: 'channel, status, updatedAt',
      syncLogs: '++id, createdAt, channel, action',
      webDavConnections: 'id, updatedAt',
    })
  }
}

export const deskTabDb = new DeskTabDatabase()
