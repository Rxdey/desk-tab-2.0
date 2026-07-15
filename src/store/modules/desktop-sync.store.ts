import { create } from 'zustand'

import { DEFAULT_WEBDAV_BASE_PATH } from '@/constants/sync'
import {
  createDefaultSyncChannelState,
  createDefaultSyncSettings,
  createDefaultWebDavConnection,
  syncRepository,
} from '@/data/repositories/sync.repository'
import { createAsyncOnceGate } from '@/lib/sync-core'
import type {
  SyncChannel,
  SyncChannelState,
  SyncDirection,
  SyncHistoryResult,
  SyncLog,
  SyncOperationResult,
  SyncSettings,
  SyncTrigger,
  WebDavConnectionConfig,
} from '@/lib/sync-core'
import {
  createWebDavSyncTransport,
  getWebDavAccessMode,
  startDesktopSyncDirtyTracker,
  syncService,
  testWebDavConnection,
} from '@/services/sync'
import { useBackendServiceStore } from '@/store/modules/backend-service.store'

import { runSyncChannelOperation } from './desktop-sync-operation'

type DesktopSyncStore = {
  isHydrated: boolean
  settings: SyncSettings
  connection: WebDavConnectionConfig
  channels: Record<SyncChannel, SyncChannelState>
  logs: SyncLog[]
  operatingChannel: SyncChannel | null
  bootstrap: () => Promise<boolean>
  saveConnection: (
    connection: Omit<
      WebDavConnectionConfig,
      'id' | 'verifiedAt' | 'writeMode' | 'verifiedAccessMode' | 'updatedAt'
    >,
  ) => Promise<SyncOperationResult>
  testConnection: () => Promise<SyncOperationResult>
  setEnabled: (enabled: boolean) => Promise<SyncOperationResult>
  markDirty: (channels: SyncChannel[]) => void
  synchronize: (
    channel: SyncChannel,
    trigger?: SyncTrigger,
    force?: SyncDirection,
  ) => Promise<SyncOperationResult>
  force: (
    channel: SyncChannel,
    direction: SyncDirection,
  ) => Promise<SyncOperationResult>
  listHistory: (channel: SyncChannel) => Promise<SyncHistoryResult>
  restoreHistory: (
    channel: SyncChannel,
    snapshotId: string,
  ) => Promise<SyncOperationResult>
  deleteHistory: (
    channel: SyncChannel,
    snapshotId: string,
  ) => Promise<SyncOperationResult>
  clearLogs: () => Promise<SyncOperationResult>
  resetAfterClear: () => Promise<void>
}

const createDefaultChannels = (): Record<SyncChannel, SyncChannelState> => ({
  desktop: createDefaultSyncChannelState('desktop'),
  wallpaper: createDefaultSyncChannelState('wallpaper'),
})

const runBootstrapOnce = createAsyncOnceGate<boolean>()
const channelChangeVersions: Record<SyncChannel, number> = {
  desktop: 0,
  wallpaper: 0,
}

const isConnectionVerifiedForCurrentMode = (
  connection: WebDavConnectionConfig,
) =>
  !!connection.verifiedAt &&
  !!connection.writeMode &&
  connection.verifiedAccessMode === getWebDavAccessMode()

export const useDesktopSyncStore = create<DesktopSyncStore>((set, get) => {
  const runChannelOperation = (
    channel: SyncChannel,
    trigger: SyncTrigger,
    operation: Parameters<typeof runSyncChannelOperation>[0]['operation'],
  ) =>
    runSyncChannelOperation({
      channel,
      trigger,
      operation,
      readState: get,
      updateState: set,
      getChangeVersion: () => channelChangeVersions[channel],
    })

  return {
    isHydrated: false,
    settings: createDefaultSyncSettings(),
    connection: createDefaultWebDavConnection(),
    channels: createDefaultChannels(),
    logs: [],
    operatingChannel: null,

    bootstrap: () =>
      runBootstrapOnce(async () => {
        const result = await syncRepository.hydrate()
        if (!result.success) {
          console.error('同步模块初始化失败', result.error)
          set({ isHydrated: true })
          return false
        }
        let hydrated = result.data
        const accessMode = getWebDavAccessMode()
        if (
          hydrated.connection.verifiedAt &&
          hydrated.connection.verifiedAccessMode !== accessMode
        ) {
          const now = Date.now()
          const connection: WebDavConnectionConfig = {
            ...hydrated.connection,
            verifiedAt: null,
            writeMode: null,
            verifiedAccessMode: null,
            updatedAt: now,
          }
          const settings = {
            ...hydrated.settings,
            enabled: false,
            updatedAt: now,
          }
          const channels = Object.fromEntries(
            (['desktop', 'wallpaper'] as const).map((channel) => [
              channel,
              {
                ...hydrated.channels[channel],
                status: 'disabled' as const,
                error: null,
                updatedAt: now,
              },
            ]),
          ) as Record<SyncChannel, SyncChannelState>
          const persistResult = await syncRepository.saveConnectionState(
            connection,
            settings,
            channels,
          )
          if (!persistResult.success) {
            console.error('重置 WebDAV 访问方式验证失败', persistResult.error)
          }
          hydrated = { ...hydrated, connection, settings, channels }
        }
        set({ isHydrated: true, ...hydrated })
        startDesktopSyncDirtyTracker((channels) => get().markDirty(channels))
        if (
          hydrated.settings.enabled &&
          isConnectionVerifiedForCurrentMode(hydrated.connection)
        ) {
          await get().synchronize('desktop', 'startup')
        }
        return true
      }),

    saveConnection: async (input) => {
      const current = get().connection
      const changed =
        current.server !== input.server.trim() ||
        current.basePath !== input.basePath.trim() ||
        current.username !== input.username.trim() ||
        current.password !== input.password
      const connection: WebDavConnectionConfig = {
        id: 'default',
        server: input.server.trim().replace(/\/+$/, ''),
        basePath: input.basePath.trim() || DEFAULT_WEBDAV_BASE_PATH,
        username: input.username.trim(),
        password: input.password,
        verifiedAt: changed ? null : current.verifiedAt,
        writeMode: changed ? null : current.writeMode,
        verifiedAccessMode: changed ? null : current.verifiedAccessMode,
        updatedAt: Date.now(),
      }
      if (!connection.server || !connection.username || !connection.password) {
        return {
          success: false,
          error: '请完整填写 WebDAV 地址、账号和应用密码',
        }
      }
      const settings = changed
        ? { ...get().settings, enabled: false, updatedAt: Date.now() }
        : get().settings
      const channels = changed ? createDefaultChannels() : get().channels
      const persistResult = await syncRepository.saveConnectionState(
        connection,
        settings,
        channels,
      )
      if (!persistResult.success) return persistResult
      set({ connection, settings, channels })
      return {
        success: true,
        message: changed
          ? '配置已保存，请测试连接后开启同步。'
          : '配置已保存。',
      }
    },

    testConnection: async () => {
      const connection = get().connection
      if (!connection.server || !connection.username || !connection.password) {
        return { success: false, error: '请先保存完整的 WebDAV 配置' }
      }
      try {
        const { accessMode, writeMode } = await testWebDavConnection(
          useBackendServiceStore.getState().origin,
          connection,
        )
        const verified = {
          ...connection,
          writeMode,
          verifiedAccessMode: accessMode,
          verifiedAt: Date.now(),
          updatedAt: Date.now(),
        }
        const result = await syncRepository.saveConnection(verified)
        if (!result.success) return result
        set({ connection: verified })
        return {
          success: true,
          message:
            `${accessMode === 'direct' ? '扩展直连' : '后端代理'}验证成功；${
              writeMode === 'strict'
                ? '当前使用严格版本保护。'
                : '服务不支持条件写入，已启用兼容模式。'
            }`,
        }
      } catch (error) {
        console.error('测试 WebDAV 连接失败', error)
        return {
          success: false,
          error: error instanceof Error ? error.message : 'WebDAV 连接测试失败',
        }
      }
    },

    setEnabled: async (enabled) => {
      if (
        enabled &&
          !isConnectionVerifiedForCurrentMode(get().connection)
      )
        return { success: false, error: '请先完成 WebDAV 连接测试' }
      const settings = { ...get().settings, enabled, updatedAt: Date.now() }
      const channels = Object.fromEntries(
        (['desktop', 'wallpaper'] as const).map((channel) => [
          channel,
          {
            ...get().channels[channel],
            status: enabled
              ? get().channels[channel].dirty
                ? 'dirty'
                : 'clean'
              : 'disabled',
            error: null,
            updatedAt: Date.now(),
          },
        ]),
      ) as Record<SyncChannel, SyncChannelState>
      const persistResult = await syncRepository.saveSettingsAndChannels(
        settings,
        channels,
      )
      if (!persistResult.success) return persistResult
      set({ settings, channels })
      return enabled
        ? get().synchronize('desktop', 'enable')
        : { success: true, message: '同步已关闭。' }
    },

    markDirty: (changedChannels) => {
      if (!get().isHydrated || changedChannels.length === 0) return
      const channels = { ...get().channels }
      let stateChanged = false
      for (const channel of new Set(changedChannels)) {
        channelChangeVersions[channel] += 1
        const current = channels[channel]
        const status = get().settings.enabled ? 'dirty' : 'disabled'
        if (
          current.dirty &&
          !current.preferRemoteOnFirstSync &&
          current.status === status &&
          current.error === null
        )
          continue
        stateChanged = true
        channels[channel] = {
          ...current,
          dirty: true,
          preferRemoteOnFirstSync: false,
          status,
          error: null,
          updatedAt: Date.now(),
        }
        void syncRepository.saveChannel(channels[channel]).then((result) => {
          if (!result.success) console.error('保存同步脏标记失败', result.error)
        })
      }
      if (stateChanged) set({ channels })
    },

    synchronize: (channel, trigger = 'manual', force) =>
      runChannelOperation(
        channel,
        trigger,
        (profile, current, transport, deviceId) =>
          syncService.synchronize(
            profile,
            current,
            trigger,
            transport,
            deviceId,
            force,
          ),
      ),

    force: (channel, direction) =>
      get().synchronize(channel, 'manual', direction),

    listHistory: async (channel) => {
      if (!isConnectionVerifiedForCurrentMode(get().connection)) {
        return { success: false, error: 'WebDAV 连接尚未验证' }
      }
      try {
        const transport = createWebDavSyncTransport(
          get().connection,
          useBackendServiceStore.getState().origin,
        )
        return { success: true, data: await transport.listHistory(channel) }
      } catch (error) {
        console.error('读取 WebDAV 历史版本失败', error)
        return {
          success: false,
          error: error instanceof Error ? error.message : '读取历史版本失败',
        }
      }
    },

    restoreHistory: (channel, snapshotId) =>
      runChannelOperation(
        channel,
        'manual',
        (profile, current, transport, deviceId) =>
          syncService.restoreHistory(
            profile,
            current,
            snapshotId,
            transport,
            deviceId,
          ),
      ),

    deleteHistory: async (channel, snapshotId) => {
      if (!isConnectionVerifiedForCurrentMode(get().connection)) {
        return { success: false, error: 'WebDAV 连接尚未验证' }
      }
      if (get().operatingChannel)
        return { success: false, error: '已有同步操作正在进行' }
      set({ operatingChannel: channel })
      try {
        const transport = createWebDavSyncTransport(
          get().connection,
          useBackendServiceStore.getState().origin,
        )
        await transport.deleteHistory(channel, snapshotId)
        const logResult = await syncRepository.addLog({
          channel,
          trigger: 'manual',
          action: 'delete-history',
          message: '已删除一个远端历史版本。',
          createdAt: Date.now(),
        })
        if (!logResult.success)
          console.error('保存历史删除日志失败', logResult.error)
        set({
          operatingChannel: null,
          logs: logResult.success
            ? [logResult.data, ...get().logs].slice(0, 100)
            : get().logs,
        })
        return { success: true, message: '历史版本已删除。' }
      } catch (error) {
        console.error('删除 WebDAV 历史版本失败', error)
        set({ operatingChannel: null })
        return {
          success: false,
          error: error instanceof Error ? error.message : '删除历史版本失败',
        }
      }
    },

    clearLogs: async () => {
      const result = await syncRepository.clearLogs()
      if (!result.success) return result
      set({ logs: [] })
      return { success: true, message: '同步日志已清空。' }
    },

    resetAfterClear: async () => {
      channelChangeVersions.desktop = 0
      channelChangeVersions.wallpaper = 0
      set({
        isHydrated: true,
        settings: createDefaultSyncSettings(),
        connection: get().connection,
        channels: createDefaultChannels(),
        logs: [],
        operatingChannel: null,
      })
    },
  }
})
