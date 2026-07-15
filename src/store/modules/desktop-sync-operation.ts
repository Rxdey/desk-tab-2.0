import { assetsRepository } from '@/data/repositories/assets.repository'
import { desktopRepository } from '@/data/repositories/desktop.repository'
import { syncRepository } from '@/data/repositories/sync.repository'
import { collectProfileAssetReferences } from '@/lib/backup-core'
import {
  hasSyncSessionChanged,
  preserveConcurrentDirtyState,
  type SyncChannel,
  type SyncChannelState,
  type SyncLog,
  type SyncOperationResult,
  type SyncSettings,
  type SyncTransport,
  type SyncTrigger,
  type WebDavConnectionConfig,
} from '@/lib/sync-core'
import {
  LocalSyncConflictError,
  getWebDavAccessMode,
  runWithoutSyncDirtyTracking,
  type SyncOutcome,
  syncService,
  createWebDavSyncTransport,
} from '@/services/sync'
import { useBackendServiceStore } from '@/store/modules/backend-service.store'
import { useDesktopProfileStore } from '@/store/modules/desktop-profile.store'
import type { DesktopProfile } from '@/types/desktop'

export type SyncChannelOperation = (
  profile: DesktopProfile,
  current: SyncChannelState,
  transport: SyncTransport,
  deviceId: string,
) => Promise<SyncOutcome>

type SyncOperationStoreState = {
  settings: SyncSettings
  connection: WebDavConnectionConfig
  channels: Record<SyncChannel, SyncChannelState>
  logs: SyncLog[]
  operatingChannel: SyncChannel | null
}

type RunSyncChannelOperationOptions = {
  channel: SyncChannel
  trigger: SyncTrigger
  operation: SyncChannelOperation
  readState: () => SyncOperationStoreState
  updateState: (state: Partial<SyncOperationStoreState>) => void
  getChangeVersion: () => number
}

/** 统一提交普通同步与历史恢复结果，避免两条远端操作链产生状态差异。 */
export const runSyncChannelOperation = async ({
  channel,
  trigger,
  operation,
  readState,
  updateState,
  getChangeVersion,
}: RunSyncChannelOperationOptions): Promise<SyncOperationResult> => {
  const initialState = readState()
  if (!initialState.settings.enabled) return { success: false, error: '请先开启同步' }
  if (
    !initialState.connection.verifiedAt ||
    !initialState.connection.writeMode ||
    initialState.connection.verifiedAccessMode !== getWebDavAccessMode()
  ) {
    return { success: false, error: 'WebDAV 连接尚未验证' }
  }
  if (initialState.operatingChannel) return { success: false, error: '已有同步操作正在进行' }

  const current = initialState.channels[channel]
  const profileAtStart = useDesktopProfileStore.getState().profile
  const changeVersionAtStart = getChangeVersion()
  updateState({
    operatingChannel: channel,
    channels: {
      ...initialState.channels,
      [channel]: { ...current, status: 'syncing', error: null },
    },
  })

  try {
    const transport = createWebDavSyncTransport(
      readState().connection,
      useBackendServiceStore.getState().origin,
    )
    const outcome = await operation(
      profileAtStart,
      current,
      transport,
      readState().settings.deviceId,
    )
    if (outcome.profile) {
      const changedDuringSync = hasSyncSessionChanged(
        changeVersionAtStart,
        getChangeVersion(),
        profileAtStart,
        useDesktopProfileStore.getState().profile,
      )
      if (changedDuringSync) {
        await assetsRepository.removeAssets(outcome.stagedAssetIds ?? [])
        throw new LocalSyncConflictError()
      }
      const saveResult = await desktopRepository.saveProfile(outcome.profile)
      if (!saveResult.success) {
        await assetsRepository.removeAssets(outcome.stagedAssetIds ?? [])
        throw new Error(saveResult.error)
      }
      const changedWhileSaving = hasSyncSessionChanged(
        changeVersionAtStart,
        getChangeVersion(),
        profileAtStart,
        useDesktopProfileStore.getState().profile,
      )
      if (changedWhileSaving) {
        const restoreResult = await desktopRepository.saveProfile(
          useDesktopProfileStore.getState().profile,
        )
        await assetsRepository.removeAssets(outcome.stagedAssetIds ?? [])
        if (!restoreResult.success) {
          throw new Error(`恢复同步期间的本地数据失败：${restoreResult.error}`)
        }
        throw new LocalSyncConflictError()
      }
      await runWithoutSyncDirtyTracking(async () => {
        useDesktopProfileStore.getState().adoptImportedProfile(outcome.profile!)
      })
      const cleanupResult = await assetsRepository.removeUnusedAssets(
        new Set(collectProfileAssetReferences(outcome.profile).keys()),
      )
      if (!cleanupResult.success) {
        console.error('同步拉取后清理无用资源失败', cleanupResult.error)
      }
    }

    const finalChannel = preserveConcurrentDirtyState(
      outcome.channel,
      getChangeVersion() !== changeVersionAtStart,
    )
    const logResult = await syncRepository.addLog(outcome.log)
    const channelResult = await syncRepository.saveChannel(finalChannel)
    const log = logResult.success ? logResult.data : outcome.log
    if (!logResult.success) console.error('保存同步日志失败', logResult.error)
    const latestState = readState()
    updateState({
      operatingChannel: null,
      channels: { ...latestState.channels, [channel]: finalChannel },
      logs: [log, ...latestState.logs].slice(0, 100),
    })
    if (!channelResult.success) {
      return { success: false, error: `同步已完成，但${channelResult.error}` }
    }
    return outcome.channel.status === 'conflict'
      ? { success: false, error: outcome.log.message }
      : { success: true, message: outcome.log.message }
  } catch (error) {
    const outcome = syncService.createErrorOutcome(current, trigger, error)
    const logResult = await syncRepository.addLog(outcome.log)
    const channelResult = await syncRepository.saveChannel(outcome.channel)
    if (!logResult.success) console.error('保存同步错误日志失败', logResult.error)
    if (!channelResult.success) console.error('保存同步错误状态失败', channelResult.error)
    const latestState = readState()
    updateState({
      operatingChannel: null,
      channels: { ...latestState.channels, [channel]: outcome.channel },
      logs: [
        logResult.success ? logResult.data : outcome.log,
        ...latestState.logs,
      ].slice(0, 100),
    })
    return { success: false, error: outcome.log.message }
  }
}
