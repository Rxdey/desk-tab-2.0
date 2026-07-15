import {
  DEFAULT_WEBDAV_BASE_PATH,
  DEFAULT_WEBDAV_SERVER,
} from '@/constants/sync'
import { DEFAULT_PROFILE_ID } from '@/constants/desktop'
import { deskTabDb } from '@/data/local/db'
import type {
  SyncChannel,
  SyncChannelState,
  SyncLog,
  SyncSettings,
  WebDavConnectionConfig,
} from '@/lib/sync-core'

import type { RepositoryResult } from './desktop.repository'

const SYNC_LOG_LIMIT = 100

const createDeviceId = () => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `device_${crypto.randomUUID()}`
  }
  return `device_${Date.now()}_${Math.random().toString(16).slice(2)}`
}

export const createDefaultSyncSettings = (): SyncSettings => ({
  id: 'default',
  enabled: false,
  mode: 'webdav',
  deviceId: createDeviceId(),
  updatedAt: Date.now(),
})

export const createDefaultWebDavConnection = (): WebDavConnectionConfig => ({
  id: 'default',
  server: DEFAULT_WEBDAV_SERVER,
  basePath: DEFAULT_WEBDAV_BASE_PATH,
  username: '',
  password: '',
  verifiedAt: null,
  writeMode: null,
  verifiedAccessMode: null,
  updatedAt: Date.now(),
})

export const createDefaultSyncChannelState = (
  channel: SyncChannel,
  preferRemoteOnFirstSync = true,
): SyncChannelState => ({
  channel,
  dirty: true,
  preferRemoteOnFirstSync,
  baseSnapshotId: null,
  basePayloadHash: null,
  lastObservedHash: null,
  remoteEtag: null,
  status: 'disabled',
  lastCheckedAt: null,
  lastActionAt: null,
  error: null,
  updatedAt: Date.now(),
})

/** 同步设备状态仓储；WebDAV 凭据仅保存在本机独立表中。 */
export const syncRepository = {
  async hydrate(): Promise<
    RepositoryResult<{
      settings: SyncSettings
      connection: WebDavConnectionConfig
      channels: Record<SyncChannel, SyncChannelState>
      logs: SyncLog[]
    }>
  > {
    try {
      return await deskTabDb.transaction(
        'rw',
        deskTabDb.syncSettings,
        deskTabDb.syncChannels,
        deskTabDb.syncLogs,
        deskTabDb.webDavConnections,
        deskTabDb.profiles,
        async () => {
          const savedSettings = await deskTabDb.syncSettings.get('default')
          const settings: SyncSettings = savedSettings
            ? { ...savedSettings, mode: 'webdav' }
            : createDefaultSyncSettings()
          const connection =
            (await deskTabDb.webDavConnections.get('default')) ??
            createDefaultWebDavConnection()
          const isLegacyEmptyConnection =
            !connection.server.trim() && connection.basePath === '/DeskTab'
          const normalizedConnection: WebDavConnectionConfig = {
            ...connection,
            server: connection.server.trim() || DEFAULT_WEBDAV_SERVER,
            basePath: isLegacyEmptyConnection
              ? DEFAULT_WEBDAV_BASE_PATH
              : connection.basePath.trim() || DEFAULT_WEBDAV_BASE_PATH,
            writeMode: connection.writeMode ?? null,
            verifiedAccessMode: connection.verifiedAccessMode ?? null,
          }
          const savedDesktop = await deskTabDb.syncChannels.get('desktop')
          const savedWallpaper = await deskTabDb.syncChannels.get('wallpaper')
          const hasPersistedProfile = !!await deskTabDb.profiles.get(
            DEFAULT_PROFILE_ID,
          )
          const desktop = savedDesktop
            ? {
                ...savedDesktop,
                preferRemoteOnFirstSync:
                  savedDesktop.preferRemoteOnFirstSync ?? false,
              }
            : createDefaultSyncChannelState('desktop', !hasPersistedProfile)
          const wallpaper = savedWallpaper
            ? {
                ...savedWallpaper,
                preferRemoteOnFirstSync:
                  savedWallpaper.preferRemoteOnFirstSync ?? false,
              }
            : createDefaultSyncChannelState('wallpaper', !hasPersistedProfile)
          await deskTabDb.syncSettings.put(settings)
          await deskTabDb.webDavConnections.put(normalizedConnection)
          await deskTabDb.syncChannels.bulkPut([desktop, wallpaper])
          const logs = await deskTabDb.syncLogs
            .orderBy('createdAt')
            .reverse()
            .limit(SYNC_LOG_LIMIT)
            .toArray()
          return {
            success: true,
            data: { settings, connection: normalizedConnection, channels: { desktop, wallpaper }, logs },
          }
        },
      )
    } catch (error) {
      console.error('恢复同步状态失败', error)
      return { success: false, error: '恢复同步状态失败' }
    }
  },

  async saveConnection(connection: WebDavConnectionConfig): Promise<RepositoryResult<WebDavConnectionConfig>> {
    try {
      await deskTabDb.webDavConnections.put(connection)
      return { success: true, data: connection }
    } catch (error) {
      console.error('保存 WebDAV 配置失败', error)
      return { success: false, error: '保存 WebDAV 配置失败' }
    }
  },

  async saveSettings(
    settings: SyncSettings,
  ): Promise<RepositoryResult<SyncSettings>> {
    try {
      await deskTabDb.syncSettings.put(settings)
      return { success: true, data: settings }
    } catch (error) {
      console.error('保存同步设置失败', error)
      return { success: false, error: '保存同步设置失败' }
    }
  },

  async saveConnectionState(
    connection: WebDavConnectionConfig,
    settings: SyncSettings,
    channels: Record<SyncChannel, SyncChannelState>,
  ): Promise<RepositoryResult<boolean>> {
    try {
      await deskTabDb.transaction(
        'rw',
        deskTabDb.webDavConnections,
        deskTabDb.syncSettings,
        deskTabDb.syncChannels,
        async () => {
          await deskTabDb.webDavConnections.put(connection)
          await deskTabDb.syncSettings.put(settings)
          await deskTabDb.syncChannels.bulkPut(Object.values(channels))
        },
      )
      return { success: true, data: true }
    } catch (error) {
      console.error('保存 WebDAV 连接与同步状态失败', error)
      return { success: false, error: '保存 WebDAV 连接与同步状态失败' }
    }
  },

  async saveSettingsAndChannels(
    settings: SyncSettings,
    channels: Record<SyncChannel, SyncChannelState>,
  ): Promise<RepositoryResult<boolean>> {
    try {
      await deskTabDb.transaction(
        'rw',
        deskTabDb.syncSettings,
        deskTabDb.syncChannels,
        async () => {
          await deskTabDb.syncSettings.put(settings)
          await deskTabDb.syncChannels.bulkPut(Object.values(channels))
        },
      )
      return { success: true, data: true }
    } catch (error) {
      console.error('保存同步开关与通道状态失败', error)
      return { success: false, error: '保存同步开关与通道状态失败' }
    }
  },

  async saveChannel(
    channel: SyncChannelState,
  ): Promise<RepositoryResult<SyncChannelState>> {
    try {
      await deskTabDb.syncChannels.put(channel)
      return { success: true, data: channel }
    } catch (error) {
      console.error('保存同步通道状态失败', error)
      return { success: false, error: '保存同步通道状态失败' }
    }
  },

  async addLog(log: SyncLog): Promise<RepositoryResult<SyncLog>> {
    try {
      const id = await deskTabDb.syncLogs.add(log)
      const staleIds = await deskTabDb.syncLogs
        .orderBy('createdAt')
        .reverse()
        .offset(SYNC_LOG_LIMIT)
        .primaryKeys()
      if (staleIds.length > 0) await deskTabDb.syncLogs.bulkDelete(staleIds)
      return { success: true, data: { ...log, id } }
    } catch (error) {
      console.error('记录同步日志失败', error)
      return { success: false, error: '记录同步日志失败' }
    }
  },

  async clearLogs(): Promise<RepositoryResult<boolean>> {
    try {
      await deskTabDb.syncLogs.clear()
      return { success: true, data: true }
    } catch (error) {
      console.error('清空同步日志失败', error)
      return { success: false, error: '清空同步日志失败' }
    }
  },

}
