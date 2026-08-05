import { create } from 'zustand'

import {
  cloneDefaultSearchEngines,
  createDefaultProfile,
  DRAG_SCRATCH_PANEL_PREFIX,
  DEFAULT_GRID_CONFIG,
  DEFAULT_FOLDER_ICON_BACKGROUND,
  DEFAULT_FOLDER_TITLE,
  DEFAULT_ICON_STYLE_CONFIG,
  DEFAULT_MASK_CONFIG,
  DEFAULT_PANEL_ID,
  DEFAULT_PROFILE_ID,
  DEFAULT_SEARCH_BAR_CONFIG,
} from '@/constants/desktop'
import { assetsRepository } from '@/data/repositories/assets.repository'
import { desktopRepository } from '@/data/repositories/desktop.repository'
import { preloadProfileVisuals } from '@/services/profile/profile-visual-preload'
import { notifyDesktopProfileUpdated } from '@/services/profile/profile-updates'
import {
  calculateResizeShortcutPlan,
  calculateSwapPlan,
  calculateFolderReleasePlan,
  getVisiblePositionMap,
  isPositionVisible,
  placeItem,
  type DesktopLayoutPlan,
  type FolderReleasePlan,
} from '@/lib/desktop-core'
import { collectProfileAssetReferences } from '@/lib/backup-core'
import type {
  DesktopGridConfig,
  DesktopDisplayConfig,
  DesktopIconStyleConfig,
  DesktopMaskConfig,
  DesktopPosition,
  DesktopProfile,
  DesktopShortcutSizePreset,
  DesktopWallpaperConfig,
  DesktopWallpaperItem,
  DesktopWallpaperKind,
  FolderItem,
  SearchEngineItem,
  ShortcutItem,
  WidgetItem,
} from '@/types/desktop'

import {
  createDesktopPanelId,
  createDragScratchPanelId,
  createFolderId,
  findFirstAvailableShortcutPosition,
  findFirstAvailablePosition,
  getFolderSizePreset,
  getShortcutSizePreset,
  hasPanel,
  isEmptyPanel,
  isFolderItem,
  isDesktopLayoutSourceItem,
  isPushMovableItem,
  isShortcutItem,
  isSingleCellPosition,
  normalizeDesktopPosition,
  normalizeLayoutPlanMoves,
  normalizePanelFolders,
  normalizePushMoves,
  normalizeSingleCellPosition,
  omitPositionIds,
  validatePositionMap,
} from './desktop-profile-layout'
import {
  cloneDefaultWallpaperDefaults,
  getWallpaperPlaylist,
  getEnabledSearchEngines,
  getFallbackSearchEngineId,
  isValidSearchEngineUrl,
  normalizePersistedProfile,
  normalizeSearchEngineProfile,
} from './desktop-profile-normalization'
import {
  cleanupUnusedAssetsForProfile,
  removeWallpaperAsset,
} from './desktop-profile-assets'

type ReleaseFolderResult =
  | {
      /** 是否释放成功。 */
      success: true
      /** 文件夹释放动画和落位计划。 */
      plan: FolderReleasePlan
    }
  | {
      /** 是否释放成功。 */
      success: false
      /** 失败原因。 */
      error: string
    }

type AssetCleanupResult =
  | {
      /** 是否清理成功。 */
      success: true
      /** 删除的无引用资源数量。 */
      removedCount: number
      /** 删除的无引用资源 ID。 */
      removedIds: string[]
    }
  | {
      /** 是否清理成功。 */
      success: false
      /** 失败原因。 */
      error: string
    }

type ShortcutUpdatePatch = Partial<
  Pick<ShortcutItem, 'title' | 'href' | 'icon' | 'appearance' | 'description'>
>

type WidgetUpdatePatch = Partial<Pick<WidgetItem, 'settings' | 'assets' | 'appearance'>>

type WidgetSizeInput = {
  id: string
  spanX: number
  spanY: number
}

type SearchEngineUpdatePatch = Partial<
  Pick<SearchEngineItem, 'name' | 'url' | 'icon' | 'enabled'>
>

type WallpaperDefaultsPatch<K extends DesktopWallpaperKind> =
  Partial<DesktopWallpaperConfig['defaults'][K]>

type WallpaperItemPatch = Partial<
  Pick<
    DesktopWallpaperItem,
    'kind' | 'name' | 'source' | 'url' | 'localKey' | 'poster' | 'origin' | 'tuning'
  >
>

type DesktopProfileStore = {
  /** 当前桌面档案。 */
  profile: DesktopProfile
  /** 桌面档案是否已完成本地持久化读取。 */
  isHydrated: boolean
  /** 从 IndexedDB 读取本地桌面档案。 */
  hydrateProfile: () => Promise<boolean>
  /** 清空所有持久化数据，并将当前运行时状态恢复为默认档案。 */
  clearAllPersistedData: () => Promise<boolean>
  /** 清理 IndexedDB 中不再被当前 profile 引用的资源。 */
  cleanupUnusedAssets: () => Promise<AssetCleanupResult>
  /** 采用已经由备份服务持久化的新档案。 */
  adoptImportedProfile: (profile: DesktopProfile) => void
  /** 更新网格配置。 */
  updateGridConfig: (patch: Partial<DesktopGridConfig>) => void
  /** 恢复网格配置。 */
  resetGridConfig: () => void
  /** 更新搜索框配置。 */
  updateSearchBarConfig: (patch: Partial<DesktopProfile['searchBar']>) => void
  /** 恢复搜索框配置。 */
  resetSearchBarConfig: () => void
  /** 设置默认搜索引擎。 */
  setDefaultSearchEngine: (engineId: string) => boolean
  /** 添加搜索引擎。 */
  addSearchEngine: (engine: SearchEngineItem) => boolean
  /** 更新搜索引擎。 */
  updateSearchEngine: (
    engineId: string,
    patch: SearchEngineUpdatePatch,
  ) => boolean
  /** 删除搜索引擎。 */
  removeSearchEngine: (engineId: string) => boolean
  /** 启用或禁用搜索引擎。 */
  toggleSearchEngine: (engineId: string, enabled: boolean) => boolean
  /** 重置搜索引擎列表。 */
  resetSearchEngines: () => void
  /** 更新遮罩配置。 */
  updateMaskConfig: (patch: Partial<DesktopMaskConfig>) => void
  /** 更新桌面显示模式。 */
  updateDisplayConfig: (patch: Partial<DesktopDisplayConfig>) => void
  /** 恢复遮罩配置。 */
  resetMaskConfig: () => void
  /** 更新某类壁纸的全局默认参数。 */
  updateWallpaperDefaults: <K extends DesktopWallpaperKind>(
    kind: K,
    patch: WallpaperDefaultsPatch<K>,
  ) => void
  /** 恢复某类壁纸的全局默认参数。 */
  resetWallpaperDefaults: (kind: DesktopWallpaperKind) => void
  /** 设置当前生效壁纸。 */
  setActiveWallpaper: (wallpaperId: string) => boolean
  /** 添加壁纸条目。 */
  addWallpaperItem: (item: DesktopWallpaperItem) => boolean
  /** 更新壁纸条目。 */
  updateWallpaperItem: (wallpaperId: string, patch: WallpaperItemPatch) => boolean
  /** 删除壁纸条目。 */
  removeWallpaperItem: (wallpaperId: string) => boolean
  /** 加入或移出壁纸播放列表。 */
  toggleWallpaperInPlaylist: (wallpaperId: string, selected: boolean) => boolean
  /** 覆盖壁纸播放列表顺序。 */
  setWallpaperPlaylistIds: (ids: string[]) => boolean
  /** 设置壁纸播放模式。 */
  setWallpaperMode: (mode: DesktopWallpaperConfig['strategy']['mode']) => void
  /** 设置壁纸播放列表切换模式。 */
  setWallpaperPlaylistSwitchMode: (
    mode: NonNullable<DesktopWallpaperConfig['strategy']['playlist']>['switchMode'],
  ) => void
  /** 设置壁纸播放列表定时间隔。 */
  setWallpaperPlaylistIntervalMs: (intervalMs: number) => void
  /** 清空单个壁纸的独立显示配置，恢复跟随全局。 */
  clearWallpaperItemTuning: (wallpaperId: string) => boolean
  /** 更新图标全局外观配置。 */
  updateIconStyleConfig: (patch: Partial<DesktopIconStyleConfig>) => void
  /** 恢复图标全局外观配置。 */
  resetIconStyleConfig: () => void
  /** 在当前面板内移动项目，当前阶段只做空格放置校验。 */
  moveItemInPanel: (
    panelId: string,
    itemId: string,
    nextPosition: DesktopPosition,
  ) => boolean
  /** 将桌面顶层项目移动到指定面板空格。 */
  moveItemToPanel: (
    sourcePanelId: string,
    itemId: string,
    targetPanelId: string,
    nextPosition: DesktopPosition,
  ) => boolean
  /** 调整桌面顶层快捷方式或文件夹尺寸。 */
  resizeDesktopItemInPanel: (
    panelId: string,
    itemId: string,
    sizePreset: DesktopShortcutSizePreset,
  ) => boolean
  /** 按统一布局计划提交当前面板内的项目位置变化。 */
  applyLayoutPlanInPanel: (panelId: string, plan: DesktopLayoutPlan) => boolean
  /** 按统一布局计划将顶层项目提交到目标面板。 */
  applyLayoutPlanToPanel: (
    sourcePanelId: string,
    sourceItemId: string,
    targetPanelId: string,
    plan: DesktopLayoutPlan,
  ) => boolean
  /** 交换同一面板内两个项目的位置。 */
  swapItemsInPanel: (
    panelId: string,
    sourceItemId: string,
    targetItemId: string,
  ) => boolean
  /** 按拖拽预览方案交换同一面板内两个项目的位置。 */
  swapItemsByPlanInPanel: (
    panelId: string,
    sourceItemId: string,
    targetItemId: string,
    sourceNextPosition: DesktopPosition,
    targetNextPosition: DesktopPosition,
  ) => boolean
  /** 在同一面板内提交重排结果。 */
  pushItemsInPanel: (
    panelId: string,
    sourceItemId: string,
    sourceNextPosition: DesktopPosition,
    moves: Record<string, DesktopPosition>,
  ) => boolean
  /** 将桌面顶层项目排挤放置到目标面板。 */
  pushItemToPanel: (
    sourcePanelId: string,
    sourceItemId: string,
    targetPanelId: string,
    sourceNextPosition: DesktopPosition,
    moves: Record<string, DesktopPosition>,
  ) => boolean
  /** 将顶层快捷方式放入文件夹。 */
  moveShortcutToFolder: (
    panelId: string,
    folderId: string,
    shortcutId: string,
  ) => boolean
  /** 将顶层快捷方式跨桌面放入文件夹。 */
  moveShortcutToFolderAcrossPanels: (
    sourcePanelId: string,
    shortcutId: string,
    targetPanelId: string,
    folderId: string,
  ) => boolean
  /** 由两个顶层快捷方式创建文件夹。 */
  createFolderFromShortcuts: (
    panelId: string,
    targetShortcutId: string,
    sourceShortcutId: string,
  ) => boolean
  /** 由跨桌面的两个顶层快捷方式创建文件夹。 */
  createFolderFromShortcutsAcrossPanels: (
    sourcePanelId: string,
    sourceShortcutId: string,
    targetPanelId: string,
    targetShortcutId: string,
  ) => boolean
  /** 调整文件夹内快捷方式顺序。 */
  reorderFolderChildren: (
    panelId: string,
    folderId: string,
    shortcutId: string,
    nextIndex: number,
  ) => boolean
  /** 将文件夹内快捷方式拖出到桌面空格。 */
  moveShortcutFromFolderToDesktop: (
    sourcePanelId: string,
    folderId: string,
    shortcutId: string,
    targetPanelId: string,
    targetPosition: DesktopPosition,
  ) => boolean
  /** 将文件夹内快捷方式放入桌面文件夹。 */
  moveFolderShortcutToFolder: (
    sourcePanelId: string,
    sourceFolderId: string,
    shortcutId: string,
    targetPanelId: string,
    targetFolderId: string,
  ) => boolean
  /** 将文件夹内快捷方式与桌面快捷方式合并为新文件夹。 */
  createFolderFromFolderShortcut: (
    sourcePanelId: string,
    sourceFolderId: string,
    shortcutId: string,
    targetPanelId: string,
    targetShortcutId: string,
  ) => boolean
  /** 将文件夹内快捷方式排挤放置到桌面。 */
  pushFolderShortcutToDesktop: (
    sourcePanelId: string,
    folderId: string,
    shortcutId: string,
    targetPanelId: string,
    sourceNextPosition: DesktopPosition,
    moves: Record<string, DesktopPosition>,
  ) => boolean
  /** 添加桌面顶层快捷方式；当前面板已满时自动创建新面板。 */
  addShortcutToPanel: (
    panelId: string,
    shortcut: ShortcutItem,
  ) => { success: boolean; panelId: string; createdPanel: boolean }
  /** 添加组件；当前桌面无连续空位时自动创建新桌面。 */
  addWidgetToPanel: (
    panelId: string,
    widget: WidgetItem,
    size: WidgetSizeInput,
  ) => { success: boolean; panelId: string; createdPanel: boolean }
  /** 原子更新组件设置、资源与尺寸。 */
  updateWidgetInPanel: (
    panelId: string,
    widgetId: string,
    patch: WidgetUpdatePatch,
    size: WidgetSizeInput,
  ) => boolean
  /** 移除桌面组件。 */
  removeWidgetFromPanel: (panelId: string, widgetId: string) => boolean
  /** 更新桌面顶层快捷方式。 */
  updateShortcutInPanel: (
    panelId: string,
    shortcutId: string,
    patch: ShortcutUpdatePatch,
  ) => boolean
  /** 更新文件夹内快捷方式。 */
  updateShortcutInFolder: (
    panelId: string,
    folderId: string,
    shortcutId: string,
    patch: ShortcutUpdatePatch,
  ) => boolean
  /** 移除桌面顶层快捷方式，不允许移除文件夹。 */
  removeShortcutFromPanel: (panelId: string, shortcutId: string) => boolean
  /** 移除文件夹内快捷方式。 */
  removeShortcutFromFolder: (
    panelId: string,
    folderId: string,
    shortcutId: string,
  ) => boolean
  /** 更新桌面文件夹名称与单项外圆角。 */
  updateFolderSettings: (
    panelId: string,
    folderId: string,
    settings: {
      /** 新名称；未提供时保留原值。 */
      title?: string
      /** 单项圆角比例；null 表示恢复跟随全局。 */
      radiusRatio?: number | null
    },
  ) => boolean
  /** 更新桌面文件夹名称。 */
  renameFolder: (panelId: string, folderId: string, title: string) => boolean
  /** 更新桌面文件夹图标背景色。 */
  updateFolderIconBackground: (
    panelId: string,
    folderId: string,
    color: string,
  ) => boolean
  /** 释放桌面文件夹，将内部快捷方式散开放回当前桌面。 */
  releaseFolder: (panelId: string, folderId: string) => ReleaseFolderResult
  /** 确保拖拽期间存在一个临时空桌面。 */
  ensureDragScratchPanel: () => string
  /** 清理所有空桌面，返回修正后的当前桌面 ID。 */
  cleanupEmptyPanels: (preferredPanelId: string) => string
  /** 重置为默认桌面，方便开发阶段快速回到初始状态。 */
  resetProfile: () => void
}

let hasHydratedProfile = false
let suppressNextPersist = false
let persistTimer: ReturnType<typeof setTimeout> | null = null
let hydrateProfilePromise: Promise<boolean> | null = null
let pendingProfile: DesktopProfile | null = null
let persistedProfileBaseline: DesktopProfile | null = null
let persistInFlight: Promise<boolean> | null = null
const PROFILE_VISUAL_PRELOAD_WINDOW_MS = 48

/**
 * 在水合占位页仍显示时启动视觉资源读取。
 * 最多占用极短窗口，未完成任务会继续复用同一缓存供桌面组件读取。
 */
const brieflyPreloadProfileVisuals = async (profile: DesktopProfile) => {
  const preload = preloadProfileVisuals(profile)
  let timeoutId: ReturnType<typeof setTimeout> | null = null

  try {
    await Promise.race([
      preload.ready.catch((error: unknown) => {
        console.error('水合阶段资源预热失败', error)
      }),
      new Promise<void>((resolve) => {
        timeoutId = setTimeout(resolve, PROFILE_VISUAL_PRELOAD_WINDOW_MS)
      }),
    ])
  } finally {
    if (timeoutId) clearTimeout(timeoutId)
    preload.release()
  }
}

/** 串行写入最新 Profile，并在数据库已变化时采用仓储层的三方合并结果。 */
const persistPendingProfile = async (): Promise<boolean> => {
  if (persistInFlight) {
    const success = await persistInFlight
    return success && pendingProfile ? persistPendingProfile() : success
  }
  const profile = pendingProfile
  if (!profile) return true
  pendingProfile = null

  persistInFlight = desktopRepository
    .saveProfile(profile, persistedProfileBaseline)
    .then((result) => {
      if (!result.success) {
        console.error('自动保存桌面档案失败', result.error)
        pendingProfile ??= profile
        return false
      }

      persistedProfileBaseline = result.data
      if (!pendingProfile && useDesktopProfileStore.getState().profile === profile) {
        suppressNextPersist = true
        useDesktopProfileStore.setState({ profile: result.data })
      }
      notifyDesktopProfileUpdated()
      return true
    })
    .finally(() => {
      persistInFlight = null
    })

  const success = await persistInFlight
  return success && pendingProfile ? persistPendingProfile() : success
}

/** 立即刷新尚未写入 IndexedDB 的 Profile，页面跳转和跨页面提交前使用。 */
export const flushDesktopProfilePersistence = async () => {
  if (persistTimer) {
    clearTimeout(persistTimer)
    persistTimer = null
  }
  return persistPendingProfile()
}

export const useDesktopProfileStore = create<DesktopProfileStore>((set, get) => ({
  profile: createDefaultProfile(),
  isHydrated: false,
  hydrateProfile: async () => {
    if (hydrateProfilePromise) return hydrateProfilePromise

    hydrateProfilePromise = (async () => {
      const result = await desktopRepository.getProfile(DEFAULT_PROFILE_ID)
      if (!result.success) {
        set({ isHydrated: true })
        hasHydratedProfile = true
        return false
      }

      if (result.data) {
        const normalizedProfile = normalizePersistedProfile(result.data)
        persistedProfileBaseline = normalizedProfile
        await brieflyPreloadProfileVisuals(normalizedProfile)
        set({
          profile: normalizedProfile,
          isHydrated: true,
        })
      } else {
        persistedProfileBaseline = null
        await brieflyPreloadProfileVisuals(get().profile)
        set({ isHydrated: true })
      }

      hasHydratedProfile = true
      return true
    })()

    return hydrateProfilePromise
  },
  clearAllPersistedData: async () => {
    if (persistTimer) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
    pendingProfile = null
    if (persistInFlight) await persistInFlight
    pendingProfile = null

    const result = await desktopRepository.clearAllData()
    if (!result.success) {
      console.error('清空持久化数据失败', result.error)
      return false
    }

    if (persistTimer) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
    pendingProfile = null
    persistedProfileBaseline = null

    suppressNextPersist = true
    set({
      profile: createDefaultProfile(),
      isHydrated: true,
    })
    hasHydratedProfile = true
    notifyDesktopProfileUpdated(undefined, 'clear')
    return true
  },
  cleanupUnusedAssets: async () => {
    const flushed = await flushDesktopProfilePersistence()
    if (!flushed) {
      return {
        success: false,
        error: '桌面数据尚未保存，已取消资源清理',
      }
    }
    const result = await assetsRepository.removeUnusedAssets(
      new Set(collectProfileAssetReferences(get().profile).keys()),
    )
    if (!result.success) {
      console.error('清理无用本地资源失败', result.error)
      return {
        success: false,
        error: result.error,
      }
    }

    return {
      success: true,
      removedCount: result.data.removedCount,
      removedIds: result.data.removedIds,
    }
  },
  adoptImportedProfile: (profile) => {
    if (persistTimer) {
      clearTimeout(persistTimer)
      persistTimer = null
    }
    pendingProfile = null
    persistedProfileBaseline = profile
    suppressNextPersist = true
    set({ profile, isHydrated: true })
    hasHydratedProfile = true
  },
  updateGridConfig: (patch) =>
    set((state) => ({
      profile: {
        ...state.profile,
        grid: {
          ...state.profile.grid,
          ...patch,
        },
        updatedAt: Date.now(),
      },
    })),
  resetGridConfig: () =>
    set((state) => ({
      profile: {
        ...state.profile,
        grid: DEFAULT_GRID_CONFIG,
        updatedAt: Date.now(),
      },
    })),
  updateSearchBarConfig: (patch) =>
    set((state) => ({
      profile: {
        ...state.profile,
        searchBar: {
          ...state.profile.searchBar,
          ...patch,
        },
        updatedAt: Date.now(),
      },
    })),
  resetSearchBarConfig: () =>
    set((state) => ({
      profile: {
        ...state.profile,
        searchBar: {
          ...DEFAULT_SEARCH_BAR_CONFIG,
          engineId: getFallbackSearchEngineId(state.profile.searchEngines),
        },
        updatedAt: Date.now(),
      },
    })),
  setDefaultSearchEngine: (engineId) => {
    let success = false

    set((state) => {
      const engine = state.profile.searchEngines.find((item) => item.id === engineId)
      if (!engine) {
        console.error('设置默认搜索引擎失败，引擎不存在', engineId)
        return state
      }

      if (!engine.enabled) {
        console.error('设置默认搜索引擎失败，引擎未启用', engineId)
        return state
      }

      success = true
      return {
        profile: {
          ...state.profile,
          searchBar: {
            ...state.profile.searchBar,
            engineId,
          },
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  addSearchEngine: (engine) => {
    let success = false

    set((state) => {
      if (state.profile.searchEngines.some((item) => item.id === engine.id)) {
        console.error('添加搜索引擎失败，引擎 ID 已存在', engine.id)
        return state
      }

      if (!engine.name.trim()) {
        console.error('添加搜索引擎失败，引擎名称为空')
        return state
      }

      if (!isValidSearchEngineUrl(engine.url)) {
        console.error('添加搜索引擎失败，搜索地址必须包含 %s', engine.url)
        return state
      }

      const now = Date.now()
      const nextEngine: SearchEngineItem = {
        ...engine,
        readonly: false,
        createdAt: engine.createdAt || now,
        updatedAt: now,
      }
      success = true

      return {
        profile: normalizeSearchEngineProfile(state.profile, [
          ...state.profile.searchEngines,
          nextEngine,
        ]),
      }
    })

    return success
  },
  updateSearchEngine: (engineId, patch) => {
    let success = false

    set((state) => {
      const engine = state.profile.searchEngines.find((item) => item.id === engineId)
      if (!engine) {
        console.error('更新搜索引擎失败，引擎不存在', engineId)
        return state
      }

      if (engine.readonly) {
        console.error('更新搜索引擎失败，内置引擎不可编辑', engineId)
        return state
      }

      const nextName = patch.name ?? engine.name
      const nextUrl = patch.url ?? engine.url
      if (!nextName.trim()) {
        console.error('更新搜索引擎失败，引擎名称为空')
        return state
      }

      if (!isValidSearchEngineUrl(nextUrl)) {
        console.error('更新搜索引擎失败，搜索地址必须包含 %s', nextUrl)
        return state
      }

      if (patch.enabled === false && getEnabledSearchEngines(state.profile.searchEngines).length <= 1) {
        console.error('更新搜索引擎失败，至少需要保留一个启用引擎')
        return state
      }

      const now = Date.now()
      const nextEngines = state.profile.searchEngines.map((item) =>
        item.id === engineId
          ? {
              ...item,
              ...patch,
              name: nextName.trim(),
              url: nextUrl.trim(),
              updatedAt: now,
            }
          : item,
      )

      success = true
      const nextProfile = normalizeSearchEngineProfile(state.profile, nextEngines)
      cleanupUnusedAssetsForProfile(nextProfile)

      return {
        profile: nextProfile,
      }
    })

    return success
  },
  removeSearchEngine: (engineId) => {
    let success = false

    set((state) => {
      const engine = state.profile.searchEngines.find((item) => item.id === engineId)
      if (!engine) {
        console.error('删除搜索引擎失败，引擎不存在', engineId)
        return state
      }

      if (engine.readonly) {
        console.error('删除搜索引擎失败，内置引擎不可删除', engineId)
        return state
      }

      const nextEngines = state.profile.searchEngines.filter(
        (item) => item.id !== engineId,
      )
      if (getEnabledSearchEngines(nextEngines).length === 0) {
        console.error('删除搜索引擎失败，至少需要保留一个启用引擎')
        return state
      }

      success = true
      const nextProfile = normalizeSearchEngineProfile(state.profile, nextEngines)
      cleanupUnusedAssetsForProfile(nextProfile)

      return {
        profile: nextProfile,
      }
    })

    return success
  },
  toggleSearchEngine: (engineId, enabled) => {
    let success = false

    set((state) => {
      const engine = state.profile.searchEngines.find((item) => item.id === engineId)
      if (!engine) {
        console.error('切换搜索引擎启用状态失败，引擎不存在', engineId)
        return state
      }

      if (!enabled && getEnabledSearchEngines(state.profile.searchEngines).length <= 1) {
        console.error('切换搜索引擎启用状态失败，至少需要保留一个启用引擎')
        return state
      }

      const now = Date.now()
      const nextEngines = state.profile.searchEngines.map((item) =>
        item.id === engineId
          ? {
              ...item,
              enabled,
              updatedAt: now,
            }
          : item,
      )

      success = true
      return {
        profile: normalizeSearchEngineProfile(state.profile, nextEngines),
      }
    })

    return success
  },
  resetSearchEngines: () =>
    set((state) => {
      const nextProfile = normalizeSearchEngineProfile(
        {
          ...state.profile,
          searchBar: {
            ...state.profile.searchBar,
            engineId: DEFAULT_SEARCH_BAR_CONFIG.engineId,
          },
        },
        cloneDefaultSearchEngines(),
      )
      cleanupUnusedAssetsForProfile(nextProfile)

      return {
        profile: nextProfile,
      }
    }),
  updateMaskConfig: (patch) =>
    set((state) => ({
      profile: {
        ...state.profile,
        mask: {
          ...state.profile.mask,
          ...patch,
        },
        updatedAt: Date.now(),
      },
    })),
  resetMaskConfig: () =>
    set((state) => ({
      profile: {
        ...state.profile,
        mask: DEFAULT_MASK_CONFIG,
        updatedAt: Date.now(),
      },
    })),
  updateDisplayConfig: (patch) =>
    set((state) => ({
      profile: {
        ...state.profile,
        display: {
          ...state.profile.display,
          ...patch,
        },
        updatedAt: Date.now(),
      },
    })),
  updateWallpaperDefaults: (kind, patch) =>
    set((state) => ({
      profile: {
        ...state.profile,
        wallpaper: {
          ...state.profile.wallpaper,
          defaults: {
            ...state.profile.wallpaper.defaults,
            [kind]: {
              ...state.profile.wallpaper.defaults[kind],
              ...patch,
            },
          },
        },
        updatedAt: Date.now(),
      },
    })),
  resetWallpaperDefaults: (kind) =>
    set((state) => ({
      profile: {
        ...state.profile,
        wallpaper: {
          ...state.profile.wallpaper,
          defaults: {
            ...state.profile.wallpaper.defaults,
            [kind]: cloneDefaultWallpaperDefaults(kind),
          },
        },
        updatedAt: Date.now(),
      },
    })),
  setActiveWallpaper: (wallpaperId) => {
    let success = false

    set((state) => {
      if (!state.profile.wallpaper.items[wallpaperId]) {
        console.error('设置当前壁纸失败，壁纸不存在', wallpaperId)
        return state
      }

      success = true
      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            strategy: {
              ...state.profile.wallpaper.strategy,
              activeId: wallpaperId,
            },
          },
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  addWallpaperItem: (item) => {
    let success = false

    set((state) => {
      if (state.profile.wallpaper.items[item.id]) {
        console.error('添加壁纸失败，壁纸 ID 已存在', item.id)
        return state
      }

      if (!item.name.trim()) {
        console.error('添加壁纸失败，壁纸名称为空')
        return state
      }

      const now = Date.now()
      success = true
      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            items: {
              ...state.profile.wallpaper.items,
              [item.id]: {
                ...item,
                createdAt: item.createdAt || now,
                updatedAt: now,
              },
            },
            strategy: {
              ...state.profile.wallpaper.strategy,
              activeId: state.profile.wallpaper.strategy.activeId || item.id,
            },
          },
          updatedAt: now,
        },
      }
    })

    return success
  },
  updateWallpaperItem: (wallpaperId, patch) => {
    let success = false

    set((state) => {
      const item = state.profile.wallpaper.items[wallpaperId]
      if (!item) {
        console.error('更新壁纸失败，壁纸不存在', wallpaperId)
        return state
      }

      const nextName = patch.name ?? item.name
      if (!nextName.trim()) {
        console.error('更新壁纸失败，壁纸名称为空')
        return state
      }

      const now = Date.now()
      const nextItem = {
        ...item,
        ...patch,
        name: nextName.trim(),
        updatedAt: now,
      } as DesktopWallpaperItem

      if (
        item.source === 'upload' &&
        item.localKey &&
        item.localKey !== nextItem.localKey
      ) {
        removeWallpaperAsset(item)
      }

      success = true
      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            items: {
              ...state.profile.wallpaper.items,
              [wallpaperId]: nextItem,
            },
          },
          updatedAt: now,
        },
      }
    })

    return success
  },
  removeWallpaperItem: (wallpaperId) => {
    let success = false

    set((state) => {
      const item = state.profile.wallpaper.items[wallpaperId]
      if (!item) {
        console.error('删除壁纸失败，壁纸不存在', wallpaperId)
        return state
      }

      if (item.readonly) {
        console.error('删除壁纸失败，内置壁纸不可删除', wallpaperId)
        return state
      }

      const nextItems = { ...state.profile.wallpaper.items }
      delete nextItems[wallpaperId]

      const nextActiveId =
        state.profile.wallpaper.strategy.activeId === wallpaperId
          ? Object.keys(nextItems)[0] ?? null
          : state.profile.wallpaper.strategy.activeId

      success = true
      removeWallpaperAsset(item)

      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            items: nextItems,
            strategy: {
              ...state.profile.wallpaper.strategy,
              activeId: nextActiveId,
              playlist: state.profile.wallpaper.strategy.playlist
                ? {
                    ...state.profile.wallpaper.strategy.playlist,
                    ids: state.profile.wallpaper.strategy.playlist.ids.filter(
                      (id) => id !== wallpaperId,
                    ),
                  }
                : undefined,
            },
          },
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  toggleWallpaperInPlaylist: (wallpaperId, selected) => {
    let success = false

    set((state) => {
      if (!state.profile.wallpaper.items[wallpaperId]) {
        console.error('切换壁纸播放列表失败，壁纸不存在', wallpaperId)
        return state
      }

      const playlist = getWallpaperPlaylist(state.profile.wallpaper)
      const nextIds = selected
        ? [...playlist.ids.filter((id) => id !== wallpaperId), wallpaperId]
        : playlist.ids.filter((id) => id !== wallpaperId)

      success = true
      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            strategy: {
              ...state.profile.wallpaper.strategy,
              playlist: {
                ...playlist,
                ids: nextIds,
              },
            },
          },
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  setWallpaperPlaylistIds: (ids) => {
    let success = false

    set((state) => {
      const nextIds = ids.filter((id) => !!state.profile.wallpaper.items[id])
      const playlist = getWallpaperPlaylist(state.profile.wallpaper)

      success = true
      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            strategy: {
              ...state.profile.wallpaper.strategy,
              playlist: {
                ...playlist,
                ids: Array.from(new Set(nextIds)),
              },
            },
          },
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  setWallpaperMode: (mode) =>
    set((state) => ({
      profile: {
        ...state.profile,
        wallpaper: {
          ...state.profile.wallpaper,
          strategy: {
            ...state.profile.wallpaper.strategy,
            mode,
            playlist: getWallpaperPlaylist(state.profile.wallpaper),
          },
        },
        updatedAt: Date.now(),
      },
    })),
  setWallpaperPlaylistSwitchMode: (switchMode) =>
    set((state) => {
      const playlist = getWallpaperPlaylist(state.profile.wallpaper)

      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            strategy: {
              ...state.profile.wallpaper.strategy,
              playlist: {
                ...playlist,
                switchMode,
              },
            },
          },
          updatedAt: Date.now(),
        },
      }
    }),
  setWallpaperPlaylistIntervalMs: (intervalMs) =>
    set((state) => {
      const playlist = getWallpaperPlaylist(state.profile.wallpaper)

      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            strategy: {
              ...state.profile.wallpaper.strategy,
              playlist: {
                ...playlist,
                intervalMs,
              },
            },
          },
          updatedAt: Date.now(),
        },
      }
    }),
  clearWallpaperItemTuning: (wallpaperId) => {
    let success = false

    set((state) => {
      const item = state.profile.wallpaper.items[wallpaperId]
      if (!item) {
        console.error('清空壁纸独立配置失败，壁纸不存在', wallpaperId)
        return state
      }

      const nextItem = {
        ...item,
        tuning: undefined,
        updatedAt: Date.now(),
      } as DesktopWallpaperItem
      success = true
      return {
        profile: {
          ...state.profile,
          wallpaper: {
            ...state.profile.wallpaper,
            items: {
              ...state.profile.wallpaper.items,
              [wallpaperId]: nextItem,
            },
          },
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  updateIconStyleConfig: (patch) =>
    set((state) => ({
      profile: {
        ...state.profile,
        iconStyle: {
          ...state.profile.iconStyle,
          ...patch,
        },
        updatedAt: Date.now(),
      },
    })),
  resetIconStyleConfig: () =>
    set((state) => ({
      profile: {
        ...state.profile,
        iconStyle: DEFAULT_ICON_STYLE_CONFIG,
        updatedAt: Date.now(),
      },
    })),
  resizeDesktopItemInPanel: (panelId, itemId, sizePreset) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('调整桌面项目尺寸失败，面板不存在', panelId)
        return state
      }

      const item = panel.items.find((currentItem) => currentItem.id === itemId)
      if (!isPushMovableItem(item)) {
        console.error('调整桌面项目尺寸失败，仅支持桌面顶层快捷方式或文件夹', itemId)
        return state
      }

      const currentPosition = panel.positions[itemId]
      if (!currentPosition) {
        console.error('调整桌面项目尺寸失败，位置不存在', itemId)
        return state
      }

      const preset = item.type === 'folder'
        ? getFolderSizePreset(sizePreset)
        : getShortcutSizePreset(sizePreset)
      if (!preset) {
        console.error('调整桌面项目尺寸失败，尺寸预设不存在或不支持', {
          itemId,
          itemType: item.type,
          sizePreset,
        })
        return state
      }

      const nextPosition: DesktopPosition = {
        ...currentPosition,
        spanX: preset.spanX,
        spanY: preset.spanY,
      }
      const planResult = calculateResizeShortcutPlan({
        panelId,
        grid: state.profile.grid,
        positions: getVisiblePositionMap(panel.positions, state.profile.grid),
        sourceId: itemId,
        sourcePosition: nextPosition,
        movableItemIds: panel.items
          .filter(
            (currentItem) =>
              currentItem.id !== itemId &&
              isPushMovableItem(currentItem) &&
              !!panel.positions[currentItem.id] &&
              isPositionVisible(panel.positions[currentItem.id]!, state.profile.grid),
          )
          .map((currentItem) => currentItem.id),
      })

      if (!planResult.success) {
        console.error('调整桌面项目尺寸失败', planResult.error)
        return state
      }

      const moveResult = normalizeLayoutPlanMoves(
        panel,
        itemId,
        planResult.data.moves,
      )
      if (!moveResult.success) {
        console.error('调整桌面项目尺寸失败', moveResult.error)
        return state
      }

      const nextPositions = {
        ...panel.positions,
        ...moveResult.data,
        [itemId]: normalizeDesktopPosition(
          itemId,
          planResult.data.sourceNextPosition,
        ),
      }
      const validationError = validatePositionMap(nextPositions, state.profile.grid)
      if (validationError) {
        console.error('调整桌面项目尺寸失败', validationError)
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  positions: nextPositions,
                }
              : currentPanel,
          ),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  moveItemInPanel: (panelId, itemId, nextPosition) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('移动桌面项目失败，面板不存在', panelId)
        return state
      }

      const item = panel.items.find((node) => node.id === itemId)
      if (!item) {
        console.error('移动桌面项目失败，项目不存在', itemId)
        return state
      }

      const placeResult = placeItem(
        nextPosition,
        getVisiblePositionMap(panel.positions, state.profile.grid),
        state.profile.grid,
      )
      if (!placeResult.success) {
        console.error('移动桌面项目失败', placeResult.error)
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  positions: { ...currentPanel.positions, ...placeResult.data },
                }
              : currentPanel,
          ),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  moveItemToPanel: (sourcePanelId, itemId, targetPanelId, nextPosition) => {
    let success = false

    set((state) => {
      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('跨桌面移动项目失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const movingItem = sourcePanel.items.find((item) => item.id === itemId)
      if (!movingItem) {
        console.error('跨桌面移动项目失败，项目不存在', itemId)
        return state
      }

      if (sourcePanelId !== targetPanelId && targetPanel.items.some((item) => item.id === itemId)) {
        console.error('跨桌面移动项目失败，目标桌面已存在同 ID 项目', itemId)
        return state
      }

      const targetPositions = getVisiblePositionMap(
        sourcePanelId === targetPanelId
          ? omitPositionIds(targetPanel.positions, [itemId])
          : targetPanel.positions,
        state.profile.grid,
      )
      const nextTargetPosition: DesktopPosition = {
        ...nextPosition,
        id: itemId,
      }
      const placeResult = placeItem(nextTargetPosition, targetPositions, state.profile.grid)
      if (!placeResult.success) {
        console.error('跨桌面移动项目失败', placeResult.error)
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            if (currentPanel.id === sourcePanelId && currentPanel.id === targetPanelId) {
              return {
                ...currentPanel,
                positions: { ...currentPanel.positions, ...placeResult.data },
              }
            }

            if (currentPanel.id === sourcePanelId) {
              return normalizePanelFolders({
                ...currentPanel,
                items: currentPanel.items.filter((item) => item.id !== itemId),
                positions: omitPositionIds(currentPanel.positions, [itemId]),
              })
            }

            if (currentPanel.id === targetPanelId) {
              return {
                ...currentPanel,
                items: [
                  ...currentPanel.items,
                  {
                    ...movingItem,
                    updatedAt: Date.now(),
                  },
                ],
                  positions: { ...currentPanel.positions, ...placeResult.data },
              }
            }

            return currentPanel
          }),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  applyLayoutPlanInPanel: (panelId, plan) => {
    let success = false

    set((state) => {
      if (plan.panelId !== panelId) {
        console.error('提交布局计划失败，目标面板不一致', {
          panelId,
          planPanelId: plan.panelId,
        })
        return state
      }

      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('提交布局计划失败，面板不存在', panelId)
        return state
      }

      const sourceItem = panel.items.find((item) => item.id === plan.sourceItemId)
      const sourcePosition = panel.positions[plan.sourceItemId]
      if (!isDesktopLayoutSourceItem(sourceItem) || !sourcePosition) {
        console.error('提交布局计划失败，来源项目不可移动', plan.sourceItemId)
        return state
      }

      const moveResult = normalizeLayoutPlanMoves(panel, plan.sourceItemId, plan.moves)
      if (!moveResult.success) {
        console.error('提交布局计划失败', moveResult.error)
        return state
      }

      const nextPositions = {
        ...panel.positions,
        ...moveResult.data,
        [plan.sourceItemId]: normalizeDesktopPosition(
          plan.sourceItemId,
          plan.sourceNextPosition,
        ),
      }
      const validationError = validatePositionMap(nextPositions, state.profile.grid)
      if (validationError) {
        console.error('提交布局计划失败', validationError)
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  positions: nextPositions,
                }
              : currentPanel,
          ),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  applyLayoutPlanToPanel: (sourcePanelId, sourceItemId, targetPanelId, plan) => {
    if (sourcePanelId === targetPanelId) {
      let success = false

      set((state) => {
        if (plan.panelId !== targetPanelId || plan.sourceItemId !== sourceItemId) {
          console.error('同桌面提交布局计划失败，计划目标不一致', {
            sourceItemId,
            targetPanelId,
            plan,
          })
          return state
        }

        const panel = state.profile.panels.find((item) => item.id === targetPanelId)
        if (!panel) {
          console.error('同桌面提交布局计划失败，面板不存在', targetPanelId)
          return state
        }

        const sourceItem = panel.items.find((item) => item.id === sourceItemId)
        const sourcePosition = panel.positions[sourceItemId]
        if (!isDesktopLayoutSourceItem(sourceItem) || !sourcePosition) {
          console.error('同桌面提交布局计划失败，来源项目不可移动', sourceItemId)
          return state
        }

        const moveResult = normalizeLayoutPlanMoves(panel, sourceItemId, plan.moves)
        if (!moveResult.success) {
          console.error('同桌面提交布局计划失败', moveResult.error)
          return state
        }

        const nextPositions = {
          ...panel.positions,
          ...moveResult.data,
          [sourceItemId]: normalizeDesktopPosition(sourceItemId, plan.sourceNextPosition),
        }
        const validationError = validatePositionMap(nextPositions, state.profile.grid)
        if (validationError) {
          console.error('同桌面提交布局计划失败', validationError)
          return state
        }

        success = true

        return {
          profile: {
            ...state.profile,
            panels: state.profile.panels.map((currentPanel) =>
              currentPanel.id === targetPanelId
                ? {
                    ...currentPanel,
                    positions: nextPositions,
                  }
                : currentPanel,
            ),
            updatedAt: Date.now(),
          },
        }
      })

      return success
    }

    let success = false

    set((state) => {
      if (plan.panelId !== targetPanelId || plan.sourceItemId !== sourceItemId) {
        console.error('跨桌面提交布局计划失败，计划目标不一致', {
          sourceItemId,
          targetPanelId,
          plan,
        })
        return state
      }

      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('跨桌面提交布局计划失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const movingItem = sourcePanel.items.find((item) => item.id === sourceItemId)
      const sourcePosition = sourcePanel.positions[sourceItemId]
      if (!isDesktopLayoutSourceItem(movingItem) || !sourcePosition) {
        console.error('跨桌面提交布局计划失败，来源项目不可移动', sourceItemId)
        return state
      }

      if (targetPanel.items.some((item) => item.id === sourceItemId)) {
        console.error('跨桌面提交布局计划失败，目标桌面已存在同 ID 项目', sourceItemId)
        return state
      }

      const moveResult = normalizeLayoutPlanMoves(targetPanel, sourceItemId, plan.moves)
      if (!moveResult.success) {
        console.error('跨桌面提交布局计划失败', moveResult.error)
        return state
      }

      const nextTargetPositions = {
        ...targetPanel.positions,
        ...moveResult.data,
        [sourceItemId]: normalizeDesktopPosition(sourceItemId, plan.sourceNextPosition),
      }
      const validationError = validatePositionMap(nextTargetPositions, state.profile.grid)
      if (validationError) {
        console.error('跨桌面提交布局计划失败', validationError)
        return state
      }

      const now = Date.now()
      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            if (currentPanel.id === sourcePanelId) {
              return normalizePanelFolders({
                ...currentPanel,
                items: currentPanel.items.filter((item) => item.id !== sourceItemId),
                positions: omitPositionIds(currentPanel.positions, [sourceItemId]),
              })
            }

            if (currentPanel.id === targetPanelId) {
              return {
                ...currentPanel,
                items: [
                  ...currentPanel.items,
                  {
                    ...movingItem,
                    updatedAt: now,
                  },
                ],
                positions: nextTargetPositions,
              }
            }

            return currentPanel
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  swapItemsInPanel: (panelId, sourceItemId, targetItemId) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('交换桌面项目失败，面板不存在', panelId)
        return state
      }

      const sourceItem = panel.items.find((item) => item.id === sourceItemId)
      const targetItem = panel.items.find((item) => item.id === targetItemId)
      if (!sourceItem || !targetItem) {
        console.error('交换桌面项目失败，项目不存在', {
          sourceItemId,
          targetItemId,
        })
        return state
      }

      const swapResult = calculateSwapPlan({
        grid: state.profile.grid,
        positions: getVisiblePositionMap(panel.positions, state.profile.grid),
        sourceId: sourceItemId,
        targetId: targetItemId,
      })
      if (!swapResult.success) {
        console.error('交换桌面项目失败', swapResult.error)
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  positions: {
                    ...currentPanel.positions,
                    [sourceItemId]: swapResult.data.sourceNextPosition,
                    [targetItemId]: swapResult.data.targetNextPosition,
                  },
                }
              : currentPanel,
          ),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  swapItemsByPlanInPanel: (
    panelId,
    sourceItemId,
    targetItemId,
    sourceNextPosition,
    targetNextPosition,
  ) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('按预览交换桌面项目失败，面板不存在', panelId)
        return state
      }

      const sourceItem = panel.items.find((item) => item.id === sourceItemId)
      const targetItem = panel.items.find((item) => item.id === targetItemId)
      if (!sourceItem || !targetItem) {
        console.error('按预览交换桌面项目失败，项目不存在', {
          sourceItemId,
          targetItemId,
        })
        return state
      }

      const nextPositions = {
        ...panel.positions,
        [sourceItemId]: normalizeDesktopPosition(sourceItemId, sourceNextPosition),
        [targetItemId]: normalizeDesktopPosition(targetItemId, targetNextPosition),
      }
      const validationError = validatePositionMap(nextPositions, state.profile.grid)
      if (validationError) {
        console.error('按预览交换桌面项目失败', validationError)
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  positions: nextPositions,
                }
              : currentPanel,
          ),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  pushItemsInPanel: (panelId, sourceItemId, sourceNextPosition, moves) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('排挤桌面项目失败，面板不存在', panelId)
        return state
      }

      const sourceItem = panel.items.find((item) => item.id === sourceItemId)
      const sourcePosition = panel.positions[sourceItemId]
      if (!isPushMovableItem(sourceItem) || !sourcePosition) {
        console.error('排挤桌面项目失败，来源项目不可排挤', sourceItemId)
        return state
      }

      const moveResult = normalizePushMoves(panel, sourceItemId, moves)
      if (!moveResult.success) {
        console.error('排挤桌面项目失败', moveResult.error)
        return state
      }

      const nextPositions = {
        ...panel.positions,
        ...moveResult.data,
        [sourceItemId]: normalizeDesktopPosition(sourceItemId, sourceNextPosition),
      }
      const validationError = validatePositionMap(nextPositions, state.profile.grid)
      if (validationError) {
        console.error('排挤桌面项目失败', validationError)
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  positions: nextPositions,
                }
              : currentPanel,
          ),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  pushItemToPanel: (
    sourcePanelId,
    sourceItemId,
    targetPanelId,
    sourceNextPosition,
    moves,
  ) => {
    let success = false

    set((state) => {
      if (sourcePanelId === targetPanelId) {
        const panel = state.profile.panels.find((item) => item.id === targetPanelId)
        if (!panel) {
          console.error('跨桌面排挤失败，面板不存在', targetPanelId)
          return state
        }

        const sourceItem = panel.items.find((item) => item.id === sourceItemId)
        const sourcePosition = panel.positions[sourceItemId]
        if (!isPushMovableItem(sourceItem) || !sourcePosition) {
          console.error('跨桌面排挤失败，来源项目不可排挤', sourceItemId)
          return state
        }

        const moveResult = normalizePushMoves(panel, sourceItemId, moves)
        if (!moveResult.success) {
          console.error('跨桌面排挤失败', moveResult.error)
          return state
        }

        const nextPositions = {
          ...panel.positions,
          ...moveResult.data,
          [sourceItemId]: normalizeDesktopPosition(sourceItemId, sourceNextPosition),
        }
        const validationError = validatePositionMap(nextPositions, state.profile.grid)
        if (validationError) {
          console.error('跨桌面排挤失败', validationError)
          return state
        }

        success = true

        return {
          profile: {
            ...state.profile,
            panels: state.profile.panels.map((currentPanel) =>
              currentPanel.id === targetPanelId
                ? {
                    ...currentPanel,
                    positions: nextPositions,
                  }
                : currentPanel,
            ),
            updatedAt: Date.now(),
          },
        }
      }

      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('跨桌面排挤失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const movingItem = sourcePanel.items.find((item) => item.id === sourceItemId)
      const sourcePosition = sourcePanel.positions[sourceItemId]
      if (!isPushMovableItem(movingItem) || !sourcePosition) {
        console.error('跨桌面排挤失败，来源项目不可排挤', sourceItemId)
        return state
      }

      if (targetPanel.items.some((item) => item.id === sourceItemId)) {
        console.error('跨桌面排挤失败，目标桌面已存在同 ID 项目', sourceItemId)
        return state
      }

      const moveResult = normalizePushMoves(targetPanel, sourceItemId, moves)
      if (!moveResult.success) {
        console.error('跨桌面排挤失败', moveResult.error)
        return state
      }

      const nextTargetPositions = {
        ...targetPanel.positions,
        ...moveResult.data,
        [sourceItemId]: normalizeDesktopPosition(sourceItemId, sourceNextPosition),
      }
      const validationError = validatePositionMap(nextTargetPositions, state.profile.grid)
      if (validationError) {
        console.error('跨桌面排挤失败', validationError)
        return state
      }

      const now = Date.now()
      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            if (currentPanel.id === sourcePanelId) {
              return normalizePanelFolders({
                ...currentPanel,
                items: currentPanel.items.filter((item) => item.id !== sourceItemId),
                positions: omitPositionIds(currentPanel.positions, [sourceItemId]),
              })
            }

            if (currentPanel.id === targetPanelId) {
              return {
                ...currentPanel,
                items: [
                  ...currentPanel.items,
                  {
                    ...movingItem,
                    updatedAt: now,
                  },
                ],
                positions: nextTargetPositions,
              }
            }

            return currentPanel
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  moveShortcutToFolder: (panelId, folderId, shortcutId) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('移动到文件夹失败，面板不存在', panelId)
        return state
      }

      const folder = panel.items.find((item) => item.id === folderId)
      const shortcut = panel.items.find((item) => item.id === shortcutId)
      if (!isFolderItem(folder) || !isShortcutItem(shortcut)) {
        console.error('移动到文件夹失败，仅支持顶层快捷方式放入文件夹', {
          folderId,
          shortcutId,
        })
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            if (currentPanel.id !== panelId) return currentPanel

            return normalizePanelFolders({
              ...currentPanel,
              items: currentPanel.items
                .filter((item) => item.id !== shortcutId)
                .map((item) =>
                  item.id === folderId && item.type === 'folder'
                    ? {
                        ...item,
                        children: [
                          ...item.children,
                          {
                            ...shortcut,
                            updatedAt: Date.now(),
                          },
                        ],
                        updatedAt: Date.now(),
                      }
                    : item,
                ),
              positions: omitPositionIds(currentPanel.positions, [shortcutId]),
            })
          }),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  moveShortcutToFolderAcrossPanels: (
    sourcePanelId,
    shortcutId,
    targetPanelId,
    folderId,
  ) => {
    let success = false

    set((state) => {
      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('跨桌面移动到文件夹失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const shortcut = sourcePanel.items.find((item) => item.id === shortcutId)
      const targetFolder = targetPanel.items.find((item) => item.id === folderId)
      if (!isShortcutItem(shortcut) || !isFolderItem(targetFolder)) {
        console.error('跨桌面移动到文件夹失败，仅支持顶层快捷方式放入文件夹', {
          folderId,
          shortcutId,
        })
        return state
      }

      if (
        sourcePanelId !== targetPanelId &&
        targetPanel.items.some((item) => item.id === shortcutId)
      ) {
        console.error('跨桌面移动到文件夹失败，目标桌面已存在同 ID 顶层项目', shortcutId)
        return state
      }

      if (targetFolder.children.some((child) => child.id === shortcutId)) {
        console.error('跨桌面移动到文件夹失败，目标文件夹已存在同 ID 快捷方式', shortcutId)
        return state
      }

      const now = Date.now()
      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            const isSourcePanel = currentPanel.id === sourcePanelId
            const isTargetPanel = currentPanel.id === targetPanelId
            if (!isSourcePanel && !isTargetPanel) return currentPanel

            return normalizePanelFolders({
              ...currentPanel,
              items: currentPanel.items
                .filter((item) => !(isSourcePanel && item.id === shortcutId))
                .map((item) =>
                  isTargetPanel && item.id === folderId && item.type === 'folder'
                    ? {
                        ...item,
                        children: [
                          ...item.children,
                          {
                            ...shortcut,
                            updatedAt: now,
                          },
                        ],
                        updatedAt: now,
                      }
                    : item,
                ),
              positions: isSourcePanel
                ? omitPositionIds(currentPanel.positions, [shortcutId])
                : currentPanel.positions,
            })
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  createFolderFromShortcuts: (panelId, targetShortcutId, sourceShortcutId) => {
    let success = false

    set((state) => {
      if (targetShortcutId === sourceShortcutId) {
        console.error('创建文件夹失败，目标和来源相同', targetShortcutId)
        return state
      }

      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('创建文件夹失败，面板不存在', panelId)
        return state
      }

      const targetIndex = panel.items.findIndex((item) => item.id === targetShortcutId)
      const sourceIndex = panel.items.findIndex((item) => item.id === sourceShortcutId)
      const targetShortcut = panel.items[targetIndex]
      const sourceShortcut = panel.items[sourceIndex]
      if (!isShortcutItem(targetShortcut) || !isShortcutItem(sourceShortcut)) {
        console.error('创建文件夹失败，仅支持两个顶层快捷方式', {
          targetShortcutId,
          sourceShortcutId,
        })
        return state
      }

      const targetPosition = panel.positions[targetShortcutId]
      const sourcePosition = panel.positions[sourceShortcutId]
      if (!targetPosition || !sourcePosition) {
        console.error('创建文件夹失败，快捷方式位置不存在', {
          targetShortcutId,
          sourceShortcutId,
        })
        return state
      }

      const now = Date.now()
      const folderId = createFolderId(panel)
      const nextFolder: FolderItem = {
        id: folderId,
        type: 'folder',
        title: DEFAULT_FOLDER_TITLE,
        icon: {
          source: 'text',
          value: '',
          color: '#ffffff',
          background: DEFAULT_FOLDER_ICON_BACKGROUND,
          radius: 22,
        },
        children: [
          {
            ...targetShortcut,
            updatedAt: now,
          },
          {
            ...sourceShortcut,
            updatedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            if (currentPanel.id !== panelId) return currentPanel

            const removedBeforeTarget = sourceIndex < targetIndex ? 1 : 0
            const insertIndex = Math.max(0, targetIndex - removedBeforeTarget)
            const nextItems = currentPanel.items.filter(
              (item) => item.id !== targetShortcutId && item.id !== sourceShortcutId,
            )
            nextItems.splice(insertIndex, 0, nextFolder)
            const nextPositions = {
              ...omitPositionIds(currentPanel.positions, [
                targetShortcutId,
                sourceShortcutId,
              ]),
              [folderId]: {
                ...targetPosition,
                id: folderId,
                spanX: 1,
                spanY: 1,
              },
            }

            return normalizePanelFolders({
              ...currentPanel,
              items: nextItems,
              positions: nextPositions,
            })
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  createFolderFromShortcutsAcrossPanels: (
    sourcePanelId,
    sourceShortcutId,
    targetPanelId,
    targetShortcutId,
  ) => {
    let success = false

    set((state) => {
      if (targetShortcutId === sourceShortcutId) {
        console.error('跨桌面创建文件夹失败，目标和来源相同', targetShortcutId)
        return state
      }

      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('跨桌面创建文件夹失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const sourceIndex = sourcePanel.items.findIndex((item) => item.id === sourceShortcutId)
      const targetIndex = targetPanel.items.findIndex((item) => item.id === targetShortcutId)
      const sourceShortcut = sourcePanel.items[sourceIndex]
      const targetShortcut = targetPanel.items[targetIndex]
      if (!isShortcutItem(sourceShortcut) || !isShortcutItem(targetShortcut)) {
        console.error('跨桌面创建文件夹失败，仅支持两个顶层快捷方式', {
          targetShortcutId,
          sourceShortcutId,
        })
        return state
      }

      const sourcePosition = sourcePanel.positions[sourceShortcutId]
      const targetPosition = targetPanel.positions[targetShortcutId]
      if (!sourcePosition || !targetPosition) {
        console.error('跨桌面创建文件夹失败，快捷方式位置不存在', {
          targetShortcutId,
          sourceShortcutId,
        })
        return state
      }

      if (
        sourcePanelId !== targetPanelId &&
        targetPanel.items.some((item) => item.id === sourceShortcutId)
      ) {
        console.error('跨桌面创建文件夹失败，目标桌面已存在同 ID 顶层项目', sourceShortcutId)
        return state
      }

      const now = Date.now()
      const folderId = createFolderId(targetPanel)
      const nextFolder: FolderItem = {
        id: folderId,
        type: 'folder',
        title: DEFAULT_FOLDER_TITLE,
        icon: {
          source: 'text',
          value: '',
          color: '#ffffff',
          background: DEFAULT_FOLDER_ICON_BACKGROUND,
          radius: 22,
        },
        children: [
          {
            ...targetShortcut,
            updatedAt: now,
          },
          {
            ...sourceShortcut,
            updatedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            if (currentPanel.id !== sourcePanelId && currentPanel.id !== targetPanelId) {
              return currentPanel
            }

            if (sourcePanelId === targetPanelId && currentPanel.id === sourcePanelId) {
              const removedBeforeTarget = sourceIndex < targetIndex ? 1 : 0
              const insertIndex = Math.max(0, targetIndex - removedBeforeTarget)
              const nextItems = currentPanel.items.filter(
                (item) => item.id !== targetShortcutId && item.id !== sourceShortcutId,
              )
              nextItems.splice(insertIndex, 0, nextFolder)

              return normalizePanelFolders({
                ...currentPanel,
                items: nextItems,
                positions: {
                  ...omitPositionIds(currentPanel.positions, [
                    targetShortcutId,
                    sourceShortcutId,
                  ]),
                  [folderId]: {
                    ...targetPosition,
                    id: folderId,
                    spanX: 1,
                    spanY: 1,
                  },
                },
              })
            }

            if (currentPanel.id === sourcePanelId) {
              return normalizePanelFolders({
                ...currentPanel,
                items: currentPanel.items.filter((item) => item.id !== sourceShortcutId),
                positions: omitPositionIds(currentPanel.positions, [sourceShortcutId]),
              })
            }

            const nextItems = currentPanel.items.filter(
              (item) => item.id !== targetShortcutId,
            )
            nextItems.splice(Math.max(0, targetIndex), 0, nextFolder)

            return normalizePanelFolders({
              ...currentPanel,
              items: nextItems,
              positions: {
                ...omitPositionIds(currentPanel.positions, [targetShortcutId]),
                [folderId]: {
                  ...targetPosition,
                  id: folderId,
                  spanX: 1,
                  spanY: 1,
                },
              },
            })
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  reorderFolderChildren: (panelId, folderId, shortcutId, nextIndex) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('调整文件夹排序失败，面板不存在', panelId)
        return state
      }

      const folder = panel.items.find((item) => item.id === folderId)
      if (!isFolderItem(folder)) {
        console.error('调整文件夹排序失败，文件夹不存在', folderId)
        return state
      }

      const currentIndex = folder.children.findIndex((item) => item.id === shortcutId)
      if (currentIndex === -1) {
        console.error('调整文件夹排序失败，快捷方式不在文件夹内', {
          folderId,
          shortcutId,
        })
        return state
      }

      const clampedIndex = Math.min(
        Math.max(nextIndex, 0),
        folder.children.length - 1,
      )
      if (currentIndex === clampedIndex) {
        success = true
        return state
      }

      const nextChildren = [...folder.children]
      const [movedShortcut] = nextChildren.splice(currentIndex, 1)
      if (!movedShortcut) {
        console.error('调整文件夹排序失败，移动项不存在', {
          folderId,
          shortcutId,
        })
        return state
      }

      nextChildren.splice(clampedIndex, 0, {
        ...movedShortcut,
        updatedAt: Date.now(),
      })
      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? normalizePanelFolders({
                  ...currentPanel,
                  items: currentPanel.items.map((item) =>
                    item.id === folderId && item.type === 'folder'
                      ? {
                          ...item,
                          children: nextChildren,
                          updatedAt: Date.now(),
                        }
                      : item,
                  ),
                })
              : currentPanel,
          ),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  moveShortcutFromFolderToDesktop: (
    sourcePanelId,
    folderId,
    shortcutId,
    targetPanelId,
    targetPosition,
  ) => {
    let success = false

    set((state) => {
      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('从文件夹拖出到桌面失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const sourceFolder = sourcePanel.items.find((item) => item.id === folderId)
      if (!isFolderItem(sourceFolder)) {
        console.error('从文件夹拖出到桌面失败，来源文件夹不存在', folderId)
        return state
      }

      const shortcut = sourceFolder.children.find((item) => item.id === shortcutId)
      if (!shortcut) {
        console.error('从文件夹拖出到桌面失败，快捷方式不在文件夹内', {
          folderId,
          shortcutId,
        })
        return state
      }

      if (targetPanel.items.some((item) => item.id === shortcutId)) {
        console.error('从文件夹拖出到桌面失败，目标桌面已存在同 ID 项目', shortcutId)
        return state
      }

      const nextTargetPosition: DesktopPosition = {
        ...targetPosition,
        id: shortcutId,
        spanX: 1,
        spanY: 1,
      }
      const placeResult = placeItem(
        nextTargetPosition,
        getVisiblePositionMap(targetPanel.positions, state.profile.grid),
        state.profile.grid,
      )
      if (!placeResult.success) {
        console.error('从文件夹拖出到桌面失败', placeResult.error)
        return state
      }

      const now = Date.now()
      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            const isSourcePanel = currentPanel.id === sourcePanelId
            const isTargetPanel = currentPanel.id === targetPanelId

            if (!isSourcePanel && !isTargetPanel) return currentPanel

            const nextItems = currentPanel.items
              .map((item) =>
                isSourcePanel && item.id === folderId && item.type === 'folder'
                  ? {
                      ...item,
                      children: item.children.filter((child) => child.id !== shortcutId),
                      updatedAt: now,
                    }
                  : item,
              )
              .concat(
                isTargetPanel
                  ? [
                      {
                        ...shortcut,
                        updatedAt: now,
                      },
                    ]
                  : [],
              )

            return normalizePanelFolders({
              ...currentPanel,
              items: nextItems,
              positions: isTargetPanel
                ? { ...currentPanel.positions, ...placeResult.data }
                : currentPanel.positions,
            })
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  moveFolderShortcutToFolder: (
    sourcePanelId,
    sourceFolderId,
    shortcutId,
    targetPanelId,
    targetFolderId,
  ) => {
    let success = false

    set((state) => {
      if (sourcePanelId === targetPanelId && sourceFolderId === targetFolderId) {
        console.error('文件夹快捷方式放入文件夹失败，不能放回来源文件夹', {
          sourceFolderId,
          targetFolderId,
        })
        return state
      }

      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('文件夹快捷方式放入文件夹失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const sourceFolder = sourcePanel.items.find((item) => item.id === sourceFolderId)
      const targetFolder = targetPanel.items.find((item) => item.id === targetFolderId)
      if (!isFolderItem(sourceFolder) || !isFolderItem(targetFolder)) {
        console.error('文件夹快捷方式放入文件夹失败，文件夹不存在', {
          sourceFolderId,
          targetFolderId,
        })
        return state
      }

      const shortcut = sourceFolder.children.find((item) => item.id === shortcutId)
      if (!shortcut) {
        console.error('文件夹快捷方式放入文件夹失败，快捷方式不在来源文件夹内', {
          sourceFolderId,
          shortcutId,
        })
        return state
      }

      if (targetPanel.items.some((item) => item.id === shortcutId)) {
        console.error('文件夹快捷方式放入文件夹失败，目标桌面已存在同 ID 顶层项目', shortcutId)
        return state
      }

      if (targetFolder.children.some((child) => child.id === shortcutId)) {
        console.error('文件夹快捷方式放入文件夹失败，目标文件夹已存在同 ID 快捷方式', shortcutId)
        return state
      }

      const now = Date.now()
      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            const isSourcePanel = currentPanel.id === sourcePanelId
            const isTargetPanel = currentPanel.id === targetPanelId
            if (!isSourcePanel && !isTargetPanel) return currentPanel

            return normalizePanelFolders({
              ...currentPanel,
              items: currentPanel.items.map((item) => {
                if (isSourcePanel && item.id === sourceFolderId && item.type === 'folder') {
                  return {
                    ...item,
                    children: item.children.filter((child) => child.id !== shortcutId),
                    updatedAt: now,
                  }
                }

                if (isTargetPanel && item.id === targetFolderId && item.type === 'folder') {
                  return {
                    ...item,
                    children: [
                      ...item.children,
                      {
                        ...shortcut,
                        updatedAt: now,
                      },
                    ],
                    updatedAt: now,
                  }
                }

                return item
              }),
            })
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  createFolderFromFolderShortcut: (
    sourcePanelId,
    sourceFolderId,
    shortcutId,
    targetPanelId,
    targetShortcutId,
  ) => {
    let success = false

    set((state) => {
      if (shortcutId === targetShortcutId) {
        console.error('文件夹快捷方式创建文件夹失败，目标和来源相同', shortcutId)
        return state
      }

      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('文件夹快捷方式创建文件夹失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const sourceFolder = sourcePanel.items.find((item) => item.id === sourceFolderId)
      if (!isFolderItem(sourceFolder)) {
        console.error('文件夹快捷方式创建文件夹失败，来源文件夹不存在', sourceFolderId)
        return state
      }

      const sourceShortcut = sourceFolder.children.find((item) => item.id === shortcutId)
      const targetIndex = targetPanel.items.findIndex((item) => item.id === targetShortcutId)
      const targetShortcut = targetPanel.items[targetIndex]
      if (!sourceShortcut || !isShortcutItem(targetShortcut)) {
        console.error('文件夹快捷方式创建文件夹失败，仅支持文件夹快捷方式与桌面快捷方式合并', {
          sourceFolderId,
          shortcutId,
          targetShortcutId,
        })
        return state
      }

      const targetPosition = targetPanel.positions[targetShortcutId]
      if (!targetPosition) {
        console.error('文件夹快捷方式创建文件夹失败，目标快捷方式位置不存在', targetShortcutId)
        return state
      }

      if (targetPanel.items.some((item) => item.id === shortcutId)) {
        console.error('文件夹快捷方式创建文件夹失败，目标桌面已存在同 ID 顶层项目', shortcutId)
        return state
      }

      const now = Date.now()
      const folderId = createFolderId(targetPanel)
      const nextFolder: FolderItem = {
        id: folderId,
        type: 'folder',
        title: DEFAULT_FOLDER_TITLE,
        icon: {
          source: 'text',
          value: '',
          color: '#ffffff',
          background: DEFAULT_FOLDER_ICON_BACKGROUND,
          radius: 22,
        },
        children: [
          {
            ...targetShortcut,
            updatedAt: now,
          },
          {
            ...sourceShortcut,
            updatedAt: now,
          },
        ],
        createdAt: now,
        updatedAt: now,
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            const isSourcePanel = currentPanel.id === sourcePanelId
            const isTargetPanel = currentPanel.id === targetPanelId
            if (!isSourcePanel && !isTargetPanel) return currentPanel

            const nextItems = currentPanel.items
              .map((item) =>
                isSourcePanel && item.id === sourceFolderId && item.type === 'folder'
                  ? {
                      ...item,
                      children: item.children.filter((child) => child.id !== shortcutId),
                      updatedAt: now,
                    }
                  : item,
              )
              .filter((item) => !(isTargetPanel && item.id === targetShortcutId))

            if (isTargetPanel) {
              nextItems.splice(Math.max(0, targetIndex), 0, nextFolder)
            }

            return normalizePanelFolders({
              ...currentPanel,
              items: nextItems,
              positions: isTargetPanel
                ? {
                    ...omitPositionIds(currentPanel.positions, [targetShortcutId]),
                    [folderId]: {
                      ...targetPosition,
                      id: folderId,
                      spanX: 1,
                      spanY: 1,
                    },
                  }
                : currentPanel.positions,
            })
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  pushFolderShortcutToDesktop: (
    sourcePanelId,
    folderId,
    shortcutId,
    targetPanelId,
    sourceNextPosition,
    moves,
  ) => {
    let success = false

    set((state) => {
      const sourcePanel = state.profile.panels.find((item) => item.id === sourcePanelId)
      const targetPanel = state.profile.panels.find((item) => item.id === targetPanelId)
      if (!sourcePanel || !targetPanel) {
        console.error('文件夹快捷方式排挤到桌面失败，面板不存在', {
          sourcePanelId,
          targetPanelId,
        })
        return state
      }

      const sourceFolder = sourcePanel.items.find((item) => item.id === folderId)
      if (!isFolderItem(sourceFolder)) {
        console.error('文件夹快捷方式排挤到桌面失败，来源文件夹不存在', folderId)
        return state
      }

      const shortcut = sourceFolder.children.find((item) => item.id === shortcutId)
      if (!shortcut) {
        console.error('文件夹快捷方式排挤到桌面失败，快捷方式不在来源文件夹内', {
          folderId,
          shortcutId,
        })
        return state
      }

      if (targetPanel.items.some((item) => item.id === shortcutId)) {
        console.error('文件夹快捷方式排挤到桌面失败，目标桌面已存在同 ID 项目', shortcutId)
        return state
      }

      if (sourcePanelId === targetPanelId && moves[folderId]) {
        console.error('文件夹快捷方式排挤到桌面失败，暂不支持排挤来源文件夹', folderId)
        return state
      }

      if (!isSingleCellPosition(sourceNextPosition)) {
        console.error('文件夹快捷方式排挤到桌面失败，来源目标位置不是 1x1', sourceNextPosition)
        return state
      }

      const moveResult = normalizePushMoves(targetPanel, shortcutId, moves)
      if (!moveResult.success) {
        console.error('文件夹快捷方式排挤到桌面失败', moveResult.error)
        return state
      }

      const nextTargetPositions = {
        ...targetPanel.positions,
        ...moveResult.data,
        [shortcutId]: normalizeSingleCellPosition(shortcutId, sourceNextPosition),
      }
      const validationError = validatePositionMap(nextTargetPositions, state.profile.grid)
      if (validationError) {
        console.error('文件夹快捷方式排挤到桌面失败', validationError)
        return state
      }

      const now = Date.now()
      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) => {
            const isSourcePanel = currentPanel.id === sourcePanelId
            const isTargetPanel = currentPanel.id === targetPanelId
            if (!isSourcePanel && !isTargetPanel) return currentPanel

            const nextItems = currentPanel.items
              .map((item) =>
                isSourcePanel && item.id === folderId && item.type === 'folder'
                  ? {
                      ...item,
                      children: item.children.filter((child) => child.id !== shortcutId),
                      updatedAt: now,
                    }
                  : item,
              )
              .concat(
                isTargetPanel
                  ? [
                      {
                        ...shortcut,
                        updatedAt: now,
                      },
                    ]
                  : [],
              )

            return normalizePanelFolders({
              ...currentPanel,
              items: nextItems,
              positions: isTargetPanel ? nextTargetPositions : currentPanel.positions,
            })
          }),
          updatedAt: now,
        },
      }
    })

    return success
  },
  addShortcutToPanel: (panelId, shortcut) => {
    let result = { success: false, panelId, createdPanel: false }

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('添加快捷方式失败，面板不存在', panelId)
        return state
      }

      if (panel.items.some((item) => item.id === shortcut.id)) {
        console.error('添加快捷方式失败，桌面已存在同 ID 项目', shortcut.id)
        return state
      }

      const targetPosition = findFirstAvailableShortcutPosition(
        shortcut.id,
        getVisiblePositionMap(panel.positions, state.profile.grid),
        state.profile.grid,
      )
      const now = Date.now()
      const nextShortcut = {
        ...shortcut,
        createdAt: shortcut.createdAt || now,
        updatedAt: now,
      }

      if (!targetPosition) {
        const nextPanelId = createDesktopPanelId(state.profile.panels)
        const nextPosition = findFirstAvailableShortcutPosition(
          shortcut.id,
          {},
          state.profile.grid,
        )
        if (!nextPosition) {
          console.error('添加快捷方式失败，当前网格无法放置快捷方式')
          return state
        }
        result = { success: true, panelId: nextPanelId, createdPanel: true }
        return {
          profile: {
            ...state.profile,
            panels: [
              ...state.profile.panels,
              {
                id: nextPanelId,
                name: `桌面 ${state.profile.panels.length + 1}`,
                items: [nextShortcut],
                positions: { [shortcut.id]: nextPosition },
              },
            ],
            updatedAt: now,
          },
        }
      }

      result = { success: true, panelId, createdPanel: false }

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  items: [
                    ...currentPanel.items,
                    nextShortcut,
                  ],
                  positions: {
                    ...currentPanel.positions,
                    [shortcut.id]: targetPosition,
                  },
                }
              : currentPanel,
          ),
          updatedAt: now,
        },
      }
    })

    return result
  },
  addWidgetToPanel: (panelId, widget, size) => {
    let result = { success: false, panelId, createdPanel: false }

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('添加组件失败，面板不存在', panelId)
        return state
      }
      if (size.spanX > state.profile.grid.column || size.spanY > state.profile.grid.row) {
        console.error('添加组件失败，组件尺寸超出当前网格', size)
        return state
      }
      if (state.profile.panels.some((item) => item.items.some((entry) => entry.id === widget.id))) {
        console.error('添加组件失败，桌面已存在同 ID 项目', widget.id)
        return state
      }

      const findPosition = (positions: Record<string, DesktopPosition>) =>
        findFirstAvailablePosition(
          widget.id,
          size.spanX,
          size.spanY,
          positions,
          state.profile.grid,
        )
      const targetPosition = findPosition(
        getVisiblePositionMap(panel.positions, state.profile.grid),
      )
      const now = Date.now()
      const nextWidget = { ...widget, createdAt: widget.createdAt || now, updatedAt: now }

      if (!targetPosition) {
        const nextPanelId = createDesktopPanelId(state.profile.panels)
        const nextPosition = findPosition({})
        if (!nextPosition) {
          console.error('添加组件失败，当前网格无法放置组件')
          return state
        }
        result = { success: true, panelId: nextPanelId, createdPanel: true }
        return {
          profile: {
            ...state.profile,
            panels: [
              ...state.profile.panels,
              {
                id: nextPanelId,
                name: `桌面 ${state.profile.panels.length + 1}`,
                items: [nextWidget],
                positions: { [widget.id]: nextPosition },
              },
            ],
            updatedAt: now,
          },
        }
      }

      result = { success: true, panelId, createdPanel: false }
      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  items: [...currentPanel.items, nextWidget],
                  positions: { ...currentPanel.positions, [widget.id]: targetPosition },
                }
              : currentPanel,
          ),
          updatedAt: now,
        },
      }
    })

    return result
  },
  updateWidgetInPanel: (panelId, widgetId, patch, size) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      const widget = panel?.items.find((item) => item.id === widgetId)
      const currentPosition = panel?.positions[widgetId]
      if (!panel || widget?.type !== 'widget' || !currentPosition) {
        console.error('更新组件失败，组件或位置不存在', { panelId, widgetId })
        return state
      }
      if (size.spanX > state.profile.grid.column || size.spanY > state.profile.grid.row) {
        console.error('更新组件失败，组件尺寸超出当前网格', size)
        return state
      }

      const sourcePosition: DesktopPosition = {
        ...currentPosition,
        spanX: size.spanX,
        spanY: size.spanY,
      }
      const planResult = calculateResizeShortcutPlan({
        panelId,
        grid: state.profile.grid,
        positions: getVisiblePositionMap(panel.positions, state.profile.grid),
        sourceId: widgetId,
        sourcePosition,
        movableItemIds: panel.items
          .filter(
            (item) =>
              item.id !== widgetId &&
              isPushMovableItem(item) &&
              !!panel.positions[item.id] &&
              isPositionVisible(panel.positions[item.id]!, state.profile.grid),
          )
          .map((item) => item.id),
      })
      if (!planResult.success) {
        console.error('更新组件失败，无法应用所选尺寸', planResult.error)
        return state
      }
      const movesResult = normalizeLayoutPlanMoves(panel, widgetId, planResult.data.moves)
      if (!movesResult.success) {
        console.error('更新组件失败，布局计划无效', movesResult.error)
        return state
      }

      const nextPositions = {
        ...panel.positions,
        ...movesResult.data,
        [widgetId]: normalizeDesktopPosition(widgetId, planResult.data.sourceNextPosition),
      }
      const validationError = validatePositionMap(nextPositions, state.profile.grid)
      if (validationError) {
        console.error('更新组件失败，布局校验未通过', validationError)
        return state
      }

      const now = Date.now()
      success = true
      const nextProfile: DesktopProfile = {
        ...state.profile,
        panels: state.profile.panels.map((currentPanel) =>
          currentPanel.id === panelId
            ? {
                ...currentPanel,
                items: currentPanel.items.map((item) =>
                  item.id === widgetId && item.type === 'widget'
                    ? { ...item, ...patch, updatedAt: now }
                    : item,
                ),
                positions: nextPositions,
              }
            : currentPanel,
        ),
        updatedAt: now,
      }
      cleanupUnusedAssetsForProfile(nextProfile)
      return { profile: nextProfile }
    })

    return success
  },
  removeWidgetFromPanel: (panelId, widgetId) => {
    let success = false
    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      const widget = panel?.items.find((item) => item.id === widgetId)
      if (!panel || widget?.type !== 'widget') {
        console.error('移除组件失败，组件不存在', { panelId, widgetId })
        return state
      }
      success = true
      const nextProfile: DesktopProfile = {
        ...state.profile,
        panels: state.profile.panels.map((currentPanel) =>
          currentPanel.id === panelId
            ? {
                ...currentPanel,
                items: currentPanel.items.filter((item) => item.id !== widgetId),
                positions: omitPositionIds(currentPanel.positions, [widgetId]),
              }
            : currentPanel,
        ),
        updatedAt: Date.now(),
      }
      cleanupUnusedAssetsForProfile(nextProfile)
      return { profile: nextProfile }
    })
    return success
  },
  updateShortcutInPanel: (panelId, shortcutId, patch) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('更新快捷方式失败，面板不存在', panelId)
        return state
      }

      const shortcut = panel.items.find((item) => item.id === shortcutId)
      if (!isShortcutItem(shortcut)) {
        console.error('更新快捷方式失败，仅允许更新桌面顶层快捷方式', {
          panelId,
          shortcutId,
        })
        return state
      }

      const now = Date.now()
      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  items: currentPanel.items.map((item) =>
                    item.id === shortcutId && item.type === 'shortcut'
                      ? {
                          ...item,
                          ...patch,
                          updatedAt: now,
                        }
                      : item,
                  ),
                }
              : currentPanel,
          ),
          updatedAt: now,
        },
      }
    })

    return success
  },
  updateShortcutInFolder: (panelId, folderId, shortcutId, patch) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('更新文件夹内快捷方式失败，面板不存在', panelId)
        return state
      }

      const folder = panel.items.find((item) => item.id === folderId)
      if (!isFolderItem(folder)) {
        console.error('更新文件夹内快捷方式失败，文件夹不存在', {
          panelId,
          folderId,
        })
        return state
      }

      if (!folder.children.some((child) => child.id === shortcutId)) {
        console.error('更新文件夹内快捷方式失败，快捷方式不存在', {
          folderId,
          shortcutId,
        })
        return state
      }

      const now = Date.now()
      success = true
      const nextProfile: DesktopProfile = {
        ...state.profile,
        panels: state.profile.panels.map((currentPanel) =>
          currentPanel.id === panelId
            ? {
                ...currentPanel,
                items: currentPanel.items.map((item) =>
                  item.id === folderId && item.type === 'folder'
                    ? {
                        ...item,
                        children: item.children.map((child) =>
                          child.id === shortcutId
                            ? {
                                ...child,
                                ...patch,
                                updatedAt: now,
                              }
                            : child,
                        ),
                        updatedAt: now,
                      }
                    : item,
                ),
              }
            : currentPanel,
        ),
        updatedAt: now,
      }
      cleanupUnusedAssetsForProfile(nextProfile)

      return {
        profile: nextProfile,
      }
    })

    return success
  },
  removeShortcutFromPanel: (panelId, shortcutId) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('移除快捷方式失败，面板不存在', panelId)
        return state
      }

      const target = panel.items.find((item) => item.id === shortcutId)
      if (!isShortcutItem(target)) {
        console.error('移除快捷方式失败，仅允许移除桌面顶层快捷方式', {
          panelId,
          shortcutId,
        })
        return state
      }

      success = true
      const nextProfile: DesktopProfile = {
        ...state.profile,
        panels: state.profile.panels.map((currentPanel) =>
          currentPanel.id === panelId
            ? {
                ...currentPanel,
                items: currentPanel.items.filter((item) => item.id !== shortcutId),
                positions: omitPositionIds(currentPanel.positions, [shortcutId]),
              }
            : currentPanel,
        ),
        updatedAt: Date.now(),
      }
      cleanupUnusedAssetsForProfile(nextProfile)

      return {
        profile: nextProfile,
      }
    })

    return success
  },
  removeShortcutFromFolder: (panelId, folderId, shortcutId) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('移除文件夹内快捷方式失败，面板不存在', panelId)
        return state
      }

      const folder = panel.items.find((item) => item.id === folderId)
      if (!isFolderItem(folder)) {
        console.error('移除文件夹内快捷方式失败，文件夹不存在', {
          panelId,
          folderId,
        })
        return state
      }

      if (!folder.children.some((child) => child.id === shortcutId)) {
        console.error('移除文件夹内快捷方式失败，快捷方式不存在', {
          folderId,
          shortcutId,
        })
        return state
      }

      const now = Date.now()
      success = true
      const nextProfile: DesktopProfile = {
        ...state.profile,
        panels: state.profile.panels.map((currentPanel) =>
          currentPanel.id === panelId
            ? normalizePanelFolders({
                ...currentPanel,
                items: currentPanel.items.map((item) =>
                  item.id === folderId && item.type === 'folder'
                    ? {
                        ...item,
                        children: item.children.filter((child) => child.id !== shortcutId),
                        updatedAt: now,
                      }
                    : item,
                ),
              })
            : currentPanel,
        ),
        updatedAt: now,
      }
      cleanupUnusedAssetsForProfile(nextProfile)

      return {
        profile: nextProfile,
      }
    })

    return success
  },
  updateFolderSettings: (panelId, folderId, settings) => {
    const nextTitle = settings.title?.trim()
    if (settings.title !== undefined && !nextTitle) {
      console.error('更新文件夹失败，名称不能为空', { panelId, folderId })
      return false
    }

    let success = false
    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('更新文件夹失败，面板不存在', panelId)
        return state
      }

      const folder = panel.items.find((item) => item.id === folderId)
      if (!isFolderItem(folder)) {
        console.error('更新文件夹失败，文件夹不存在', { panelId, folderId })
        return state
      }

      const nextRadiusRatio = settings.radiusRatio === undefined
        ? folder.appearance?.radiusRatio
        : settings.radiusRatio === null
          ? undefined
          : Math.min(0.5, Math.max(0, settings.radiusRatio))
      const titleChanged = nextTitle !== undefined && folder.title !== nextTitle
      const radiusChanged = folder.appearance?.radiusRatio !== nextRadiusRatio
      if (!titleChanged && !radiusChanged) {
        success = true
        return state
      }

      const appearanceRest = { ...folder.appearance }
      delete appearanceRest.radiusRatio
      const nextAppearance = nextRadiusRatio === undefined
        ? Object.keys(appearanceRest).length > 0
          ? appearanceRest
          : undefined
        : { ...appearanceRest, radiusRatio: nextRadiusRatio }

      const now = Date.now()
      success = true
      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  items: currentPanel.items.map((item) =>
                    item.id === folderId && item.type === 'folder'
                      ? {
                          ...item,
                          title: nextTitle ?? item.title,
                          appearance: nextAppearance,
                          updatedAt: now,
                        }
                      : item,
                  ),
                }
              : currentPanel,
          ),
          updatedAt: now,
        },
      }
    })

    return success
  },
  renameFolder: (panelId, folderId, title) =>
    get().updateFolderSettings(panelId, folderId, { title }),
  updateFolderIconBackground: (panelId, folderId, color) => {
    let success = false

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        console.error('更新文件夹颜色失败，面板不存在', panelId)
        return state
      }

      const folder = panel.items.find((item) => item.id === folderId)
      if (!isFolderItem(folder)) {
        console.error('更新文件夹颜色失败，文件夹不存在', {
          panelId,
          folderId,
        })
        return state
      }

      success = true

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  items: currentPanel.items.map((item) =>
                    item.id === folderId && item.type === 'folder'
                      ? {
                          ...item,
                          icon: {
                            ...item.icon,
                            background: color,
                          },
                          updatedAt: Date.now(),
                        }
                      : item,
                  ),
                }
              : currentPanel,
          ),
          updatedAt: Date.now(),
        },
      }
    })

    return success
  },
  releaseFolder: (panelId, folderId) => {
    let result: ReleaseFolderResult = {
      success: false,
      error: '释放文件夹失败',
    }

    set((state) => {
      const panel = state.profile.panels.find((item) => item.id === panelId)
      if (!panel) {
        result = { success: false, error: '面板不存在' }
        console.error('释放文件夹失败，面板不存在', panelId)
        return state
      }

      const folder = panel.items.find((item) => item.id === folderId)
      if (!isFolderItem(folder)) {
        result = { success: false, error: '文件夹不存在' }
        console.error('释放文件夹失败，文件夹不存在', {
          panelId,
          folderId,
        })
        return state
      }

      if (folder.children.length <= 1) {
        result = { success: false, error: '文件夹图标数量不足，无法释放' }
        console.error('释放文件夹失败，文件夹图标数量不足', {
          panelId,
          folderId,
        })
        return state
      }

      if (folder.children.some((child) => !isShortcutItem(child))) {
        result = { success: false, error: '文件夹内存在非快捷方式项目' }
        console.error('释放文件夹失败，文件夹内存在非快捷方式项目', {
          panelId,
          folderId,
        })
        return state
      }

      const folderPosition = panel.positions[folderId]
      if (!folderPosition) {
        result = { success: false, error: '文件夹位置不存在' }
        console.error('释放文件夹失败，文件夹位置不存在', {
          panelId,
          folderId,
        })
        return state
      }

      const duplicatedChild = folder.children.find((child) =>
        panel.items.some((item) => item.id === child.id),
      )
      if (duplicatedChild) {
        result = { success: false, error: '桌面已存在同 ID 图标' }
        console.error('释放文件夹失败，桌面已存在同 ID 图标', duplicatedChild.id)
        return state
      }

      const releasePlanResult = calculateFolderReleasePlan({
        grid: state.profile.grid,
        positions: getVisiblePositionMap(panel.positions, state.profile.grid),
        folderPosition,
        children: folder.children,
      })
      if (!releasePlanResult.success) {
        result = { success: false, error: releasePlanResult.error }
        console.error('释放文件夹失败', releasePlanResult.error)
        return state
      }

      const now = Date.now()
      const releasePlan = releasePlanResult.data
      result = {
        success: true,
        plan: releasePlan,
      }

      return {
        profile: {
          ...state.profile,
          panels: state.profile.panels.map((currentPanel) =>
            currentPanel.id === panelId
              ? {
                  ...currentPanel,
                  items: currentPanel.items
                    .filter((item) => item.id !== folderId)
                    .concat(
                      folder.children.map((child) => ({
                        ...child,
                        updatedAt: now,
                      })),
                    ),
                  positions: {
                    ...omitPositionIds(currentPanel.positions, [folderId]),
                    ...releasePlan.positions,
                  },
                }
              : currentPanel,
          ),
          updatedAt: now,
        },
      }
    })

    return result
  },
  ensureDragScratchPanel: () => {
    let scratchPanelId = ''

    set((state) => {
      const existingScratchPanel = state.profile.panels.find(
        (panel) => panel.id.startsWith(DRAG_SCRATCH_PANEL_PREFIX) && isEmptyPanel(panel),
      )
      if (existingScratchPanel) {
        scratchPanelId = existingScratchPanel.id
        return state
      }

      const now = Date.now()
      scratchPanelId = createDragScratchPanelId()

      return {
        profile: {
          ...state.profile,
          panels: [
            ...state.profile.panels,
            {
              id: scratchPanelId,
              name: `桌面 ${state.profile.panels.length + 1}`,
              items: [],
              positions: {},
            },
          ],
          updatedAt: now,
        },
      }
    })

    return scratchPanelId
  },
  cleanupEmptyPanels: (preferredPanelId) => {
    let nextActivePanelId = preferredPanelId

    set((state) => {
      const normalizedPanels = state.profile.panels.map(normalizePanelFolders)
      const nonEmptyPanels = normalizedPanels.filter((panel) => !isEmptyPanel(panel))
      const nextPanels = nonEmptyPanels.length > 0 ? nonEmptyPanels : normalizedPanels.slice(0, 1)

      if (hasPanel(nextPanels, preferredPanelId)) {
        nextActivePanelId = preferredPanelId
      } else {
        const previousIndex = Math.max(
          0,
          normalizedPanels.findIndex((panel) => panel.id === preferredPanelId) - 1,
        )
        nextActivePanelId =
          nextPanels[Math.min(previousIndex, nextPanels.length - 1)]?.id ??
          DEFAULT_PANEL_ID
      }

      if (
        nextPanels.length === state.profile.panels.length &&
        nextPanels.every((panel, index) => panel === state.profile.panels[index])
      ) {
        return state
      }

      return {
        profile: {
          ...state.profile,
          panels: nextPanels,
          updatedAt: Date.now(),
        },
      }
    })

    return nextActivePanelId
  },
  resetProfile: () => set({ profile: createDefaultProfile() }),
}))

useDesktopProfileStore.subscribe((state, previousState) => {
  if (state.profile === previousState.profile) return
  if (!hasHydratedProfile) return

  if (suppressNextPersist) {
    suppressNextPersist = false
    return
  }

  if (persistTimer) {
    clearTimeout(persistTimer)
  }

  const nextProfile = state.profile
  pendingProfile = nextProfile
  persistTimer = setTimeout(() => {
    persistTimer = null
    void persistPendingProfile()
  }, 250)
})
