import {
  type MouseEvent as ReactMouseEvent,
  type WheelEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { motion } from 'framer-motion'

import { DEFAULT_PANEL_ID } from '@/constants/desktop'
import {
  notifyDesktopProfileUpdated,
  requestDesktopProfileFlush,
} from '@/services/profile/profile-updates'
import { getVisiblePositionMap, isPositionVisible } from '@/lib/desktop-core'
import { runWithoutSyncDirtyTracking } from '@/services/sync'
import { useDesktopInteractionStore } from '@/store/modules/desktop-interaction.store'
import { useDesktopProfileStore } from '@/store/modules/desktop-profile.store'
import { useDesktopSyncStore } from '@/store/modules/desktop-sync.store'
import type {
  DesktopItem,
  DesktopItemAppearance,
  DesktopProfile,
  JsonValue,
  ShortcutItem,
  WidgetItem,
} from '@/types/desktop'
import { cn } from '@/utils'
import { getWidgetManifest } from '@/widgets/registry'
import type { WidgetManifest } from '@/widgets/runtime'

import { DesktopContextMenu } from './components/DesktopContextMenu'
import { DesktopDragPageSwitchZone } from './components/DesktopDragPageSwitchZone'
import {
  DesktopFolderColorPopover,
  type DesktopFolderColorTarget,
} from './components/DesktopFolderColorPopover'
import { DesktopGrid } from './components/DesktopGrid'
import { DesktopItemContent } from './components/DesktopItemContent'
import { DesktopSettingsDrawer } from './components/DesktopSettingsDrawer'
import { DesktopToolbar } from './components/DesktopToolbar'
import { DesktopWallpaperLayer } from './components/DesktopWallpaperLayer'
import { FolderExpandedModal } from './components/FolderExpandedModal'
import { SearchBar } from './components/SearchBar'
import { SearchEngineManagerModal } from './components/SearchEngineManagerModal'
import {
  ShortcutEditorModal,
  type ShortcutEditorTarget,
} from './components/ShortcutEditorModal'
import { WallpaperManagerModal } from './components/WallpaperManagerModal'
import { WidgetLibraryModal } from './components/WidgetLibraryModal'
import { WidgetDetailHost } from './components/WidgetDetailHost'
import { WidgetSettingsModal } from './components/WidgetSettingsModal'
import {
  type PageSwitchDirection,
  useDesktopDrag,
} from './hooks/useDesktopDrag'
import { useDesktopContextMenus } from './hooks/useDesktopContextMenus'
import { useSquareGridMetrics } from './hooks/useSquareGridMetrics'
import { useWallpaperRotation } from './hooks/useWallpaperRotation'

const NATIVE_CONTEXT_MENU_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '.allow-native-context-menu',
  '[data-native-context-menu]',
].join(',')

const DESKTOP_WHEEL_LOCK_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '[data-desktop-wheel-lock]',
  '[data-color-picker-popover]',
  '[role="dialog"]',
].join(',')

const shouldAllowNativeContextMenu = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  !!target.closest(NATIVE_CONTEXT_MENU_SELECTOR)

type WidgetSettingsTarget = {
  panelId: string
  widgetId: string
}

type WidgetDetailTarget = WidgetSettingsTarget & {
  settingsInitiallyOpen: boolean
}

export const DesktopPage = () => {
  const profile = useDesktopProfileStore((state) => state.profile)
  const clearAllPersistedData = useDesktopProfileStore(
    (state) => state.clearAllPersistedData,
  )
  const cleanupUnusedAssets = useDesktopProfileStore(
    (state) => state.cleanupUnusedAssets,
  )
  const resetSyncAfterClear = useDesktopSyncStore(
    (state) => state.resetAfterClear,
  )
  const adoptImportedProfile = useDesktopProfileStore(
    (state) => state.adoptImportedProfile,
  )
  const updateGridConfig = useDesktopProfileStore(
    (state) => state.updateGridConfig,
  )
  const updateSearchBarConfig = useDesktopProfileStore(
    (state) => state.updateSearchBarConfig,
  )
  const resetSearchBarConfig = useDesktopProfileStore(
    (state) => state.resetSearchBarConfig,
  )
  const updateMaskConfig = useDesktopProfileStore(
    (state) => state.updateMaskConfig,
  )
  const updateDisplayConfig = useDesktopProfileStore(
    (state) => state.updateDisplayConfig,
  )
  const resetMaskConfig = useDesktopProfileStore(
    (state) => state.resetMaskConfig,
  )
  const updateWallpaperDefaults = useDesktopProfileStore(
    (state) => state.updateWallpaperDefaults,
  )
  const resetWallpaperDefaults = useDesktopProfileStore(
    (state) => state.resetWallpaperDefaults,
  )
  const setActiveWallpaper = useDesktopProfileStore(
    (state) => state.setActiveWallpaper,
  )
  const updateIconStyleConfig = useDesktopProfileStore(
    (state) => state.updateIconStyleConfig,
  )
  const resetIconStyleConfig = useDesktopProfileStore(
    (state) => state.resetIconStyleConfig,
  )
  const applyLayoutPlanInPanel = useDesktopProfileStore(
    (state) => state.applyLayoutPlanInPanel,
  )
  const applyLayoutPlanToPanel = useDesktopProfileStore(
    (state) => state.applyLayoutPlanToPanel,
  )
  const resizeDesktopItemInPanel = useDesktopProfileStore(
    (state) => state.resizeDesktopItemInPanel,
  )
  const moveShortcutToFolder = useDesktopProfileStore(
    (state) => state.moveShortcutToFolder,
  )
  const moveShortcutToFolderAcrossPanels = useDesktopProfileStore(
    (state) => state.moveShortcutToFolderAcrossPanels,
  )
  const moveShortcutFromFolderToDesktop = useDesktopProfileStore(
    (state) => state.moveShortcutFromFolderToDesktop,
  )
  const moveFolderShortcutToFolder = useDesktopProfileStore(
    (state) => state.moveFolderShortcutToFolder,
  )
  const createFolderFromFolderShortcut = useDesktopProfileStore(
    (state) => state.createFolderFromFolderShortcut,
  )
  const pushFolderShortcutToDesktop = useDesktopProfileStore(
    (state) => state.pushFolderShortcutToDesktop,
  )
  const ensureDragScratchPanel = useDesktopProfileStore(
    (state) => state.ensureDragScratchPanel,
  )
  const cleanupEmptyPanels = useDesktopProfileStore(
    (state) => state.cleanupEmptyPanels,
  )
  const createFolderFromShortcuts = useDesktopProfileStore(
    (state) => state.createFolderFromShortcuts,
  )
  const createFolderFromShortcutsAcrossPanels = useDesktopProfileStore(
    (state) => state.createFolderFromShortcutsAcrossPanels,
  )
  const removeShortcutFromPanel = useDesktopProfileStore(
    (state) => state.removeShortcutFromPanel,
  )
  const updateFolderSettings = useDesktopProfileStore(
    (state) => state.updateFolderSettings,
  )
  const updateFolderIconBackground = useDesktopProfileStore(
    (state) => state.updateFolderIconBackground,
  )
  const releaseFolder = useDesktopProfileStore((state) => state.releaseFolder)
  const addShortcutToPanel = useDesktopProfileStore(
    (state) => state.addShortcutToPanel,
  )
  const updateShortcutInPanel = useDesktopProfileStore(
    (state) => state.updateShortcutInPanel,
  )
  const updateShortcutInFolder = useDesktopProfileStore(
    (state) => state.updateShortcutInFolder,
  )
  const addWidgetToPanel = useDesktopProfileStore(
    (state) => state.addWidgetToPanel,
  )
  const updateWidgetInPanel = useDesktopProfileStore(
    (state) => state.updateWidgetInPanel,
  )
  const removeWidgetFromPanel = useDesktopProfileStore(
    (state) => state.removeWidgetFromPanel,
  )
  const activePanelId = useDesktopInteractionStore(
    (state) => state.activePanelId,
  )
  const setActivePanelId = useDesktopInteractionStore(
    (state) => state.setActivePanelId,
  )
  const openFolder = useDesktopInteractionStore((state) => state.openFolder)
  const activeFolderId = useDesktopInteractionStore(
    (state) => state.activeFolderId,
  )
  const closeFolder = useDesktopInteractionStore((state) => state.closeFolder)
  const isSettingsDrawerOpen = useDesktopInteractionStore(
    (state) => state.isSettingsDrawerOpen,
  )
  const setSettingsDrawerOpen = useDesktopInteractionStore(
    (state) => state.setSettingsDrawerOpen,
  )
  const settingsTab = useDesktopInteractionStore((state) => state.settingsTab)
  const setSettingsTab = useDesktopInteractionStore(
    (state) => state.setSettingsTab,
  )
  const isHomeEditing = useDesktopInteractionStore(
    (state) => state.isHomeEditing,
  )
  const enterHomeEditMode = useDesktopInteractionStore(
    (state) => state.enterHomeEditMode,
  )
  const exitHomeEditMode = useDesktopInteractionStore(
    (state) => state.exitHomeEditMode,
  )
  const resetInteraction = useDesktopInteractionStore(
    (state) => state.resetInteraction,
  )
  useWallpaperRotation(profile.wallpaper, setActiveWallpaper)
  const immersiveMode = profile.display.immersiveMode
  const activeIndex = Math.max(
    0,
    profile.panels.findIndex((panel) => panel.id === activePanelId),
  )
  const metrics = useSquareGridMetrics(profile.grid)
  const visiblePanels = useMemo(
    () =>
      profile.panels.map((panel) => {
        const positions = getVisiblePositionMap(panel.positions, profile.grid)
        return {
          ...panel,
          items: panel.items.filter((item) => !!positions[item.id]),
          positions,
        }
      }),
    [profile.grid, profile.panels],
  )
  const wheelSwitchAtRef = useRef(0)
  const [folderColorTarget, setFolderColorTarget] =
    useState<DesktopFolderColorTarget | null>(null)
  const [shortcutEditorTarget, setShortcutEditorTarget] =
    useState<ShortcutEditorTarget | null>(null)
  const [searchEngineManagerOpen, setSearchEngineManagerOpen] = useState(false)
  const [wallpaperManagerOpen, setWallpaperManagerOpen] = useState(false)
  const [widgetLibraryOpen, setWidgetLibraryOpen] = useState(false)
  const [widgetSettingsTarget, setWidgetSettingsTarget] =
    useState<WidgetSettingsTarget | null>(null)
  const [widgetDetailTarget, setWidgetDetailTarget] =
    useState<WidgetDetailTarget | null>(null)
  const handleOpenSearchEngineManager = useCallback(() => {
    setSearchEngineManagerOpen(true)
  }, [])
  const handleOpenSettings = useCallback(() => {
    setSettingsDrawerOpen(true)
  }, [setSettingsDrawerOpen])
  const openSettingsTab = useCallback(
    (tab: typeof settingsTab) => {
      setSettingsTab(tab)
      setSettingsDrawerOpen(true)
      exitHomeEditMode()
    },
    [exitHomeEditMode, setSettingsDrawerOpen, setSettingsTab],
  )
  const openWallpaperManager = useCallback(() => {
    setWallpaperManagerOpen(true)
    exitHomeEditMode()
  }, [exitHomeEditMode])
  const openShortcutCreator = useCallback(
    (panelId = activePanelId) => {
      setFolderColorTarget(null)
      setShortcutEditorTarget({ mode: 'create', panelId })
      exitHomeEditMode()
    },
    [activePanelId, exitHomeEditMode],
  )
  const openShortcutEditor = useCallback(
    (panelId: string, shortcutId: string) => {
      setFolderColorTarget(null)
      setShortcutEditorTarget({ mode: 'edit', panelId, shortcutId })
      exitHomeEditMode()
    },
    [exitHomeEditMode],
  )
  const openWidgetLibrary = useCallback(() => {
    setWidgetLibraryOpen(true)
    exitHomeEditMode()
  }, [exitHomeEditMode])
  const openWidgetEditor = useCallback(
    (panelId: string, widgetId: string) => {
      const panel = profile.panels.find((item) => item.id === panelId)
      const widget = panel?.items.find((item) => item.id === widgetId)
      if (
        widget?.type === 'widget' &&
        getWidgetManifest(widget.widgetId)?.hasDetailView
      ) {
        setWidgetDetailTarget({ panelId, widgetId, settingsInitiallyOpen: true })
        exitHomeEditMode()
        return
      }
      setWidgetSettingsTarget({ panelId, widgetId })
      exitHomeEditMode()
    },
    [exitHomeEditMode, profile.panels],
  )
  const openWidgetDetail = useCallback((panelId: string, widgetId: string) => {
    const panel = profile.panels.find((item) => item.id === panelId)
    const widget = panel?.items.find((item) => item.id === widgetId)
    if (
      widget?.type !== 'widget' ||
      !getWidgetManifest(widget.widgetId)?.hasDetailView
    ) {
      return
    }
    setWidgetDetailTarget({ panelId, widgetId, settingsInitiallyOpen: false })
  }, [profile.panels])
  const closeWidgetDetail = useCallback(() => {
    setWidgetDetailTarget(null)
  }, [])
  const editingWidget = useMemo(() => {
    if (!widgetSettingsTarget) return null
    const panel = profile.panels.find(
      (item) => item.id === widgetSettingsTarget.panelId,
    )
    const item = panel?.items.find(
      (currentItem) => currentItem.id === widgetSettingsTarget.widgetId,
    )
    return item?.type === 'widget' ? item : null
  }, [profile.panels, widgetSettingsTarget])
  const editingWidgetSizeId = useMemo(() => {
    if (!widgetSettingsTarget || !editingWidget) return null
    const panel = profile.panels.find(
      (item) => item.id === widgetSettingsTarget.panelId,
    )
    const position = panel?.positions[editingWidget.id]
    const manifest = getWidgetManifest(editingWidget.widgetId)
    return manifest?.supportedSizes.find(
      (size) =>
        size.spanX === position?.spanX && size.spanY === position.spanY,
    )?.id ?? null
  }, [editingWidget, profile.panels, widgetSettingsTarget])
  const detailWidget = useMemo(() => {
    if (!widgetDetailTarget) return null
    const panel = profile.panels.find(
      (item) => item.id === widgetDetailTarget.panelId,
    )
    const item = panel?.items.find(
      (currentItem) => currentItem.id === widgetDetailTarget.widgetId,
    )
    return item?.type === 'widget' ? item : null
  }, [profile.panels, widgetDetailTarget])
  const detailWidgetSize = useMemo(() => {
    if (!widgetDetailTarget || !detailWidget) return null
    const panel = profile.panels.find(
      (item) => item.id === widgetDetailTarget.panelId,
    )
    const position = panel?.positions[detailWidget.id]
    const manifest = getWidgetManifest(detailWidget.widgetId)
    return manifest?.supportedSizes.find(
      (size) =>
        size.spanX === position?.spanX && size.spanY === position.spanY,
    ) ?? null
  }, [detailWidget, profile.panels, widgetDetailTarget])
  const editingShortcut = useMemo(() => {
    if (!shortcutEditorTarget || shortcutEditorTarget.mode === 'create')
      return null

    const panel = profile.panels.find(
      (item) => item.id === shortcutEditorTarget.panelId,
    )
    if (shortcutEditorTarget.mode === 'edit-folder') {
      const folder = panel?.items.find(
        (item) =>
          item.id === shortcutEditorTarget.folderId && item.type === 'folder',
      )

      return folder?.type === 'folder'
        ? (folder.children.find(
            (child) => child.id === shortcutEditorTarget.shortcutId,
          ) ?? null)
        : null
    }

    const item = panel?.items.find(
      (currentItem) =>
        currentItem.id === shortcutEditorTarget.shortcutId &&
        currentItem.type === 'shortcut',
    )

    return item?.type === 'shortcut' ? item : null
  }, [profile.panels, shortcutEditorTarget])
  const editingShortcutPosition = useMemo(() => {
    if (!shortcutEditorTarget || shortcutEditorTarget.mode !== 'edit')
      return null

    const panel = profile.panels.find(
      (item) => item.id === shortcutEditorTarget.panelId,
    )
    return panel?.positions[shortcutEditorTarget.shortcutId] ?? null
  }, [profile.panels, shortcutEditorTarget])
  const desktopTop = profile.searchBar.visible
    ? `calc(${profile.searchBar.topVh}vh + ${profile.searchBar.height}px + ${profile.grid.searchGap}px)`
    : `calc(${profile.searchBar.topVh}vh + ${profile.grid.searchGap}px)`
  const maskBackground =
    profile.mask.type === 'radial-gradient'
      ? `radial-gradient(${profile.mask.radialSize} at center, rgba(0,0,0,0) 0%, rgba(0,0,0,${profile.mask.opacity / 100}) 100%)`
      : `rgba(0,0,0,${profile.mask.opacity / 100})`
  const {
    dragState,
    bindDraggableItem,
    registerGridElement,
    startFolderDesktopDrag,
    switchDragPanel,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    shouldSuppressItemClick,
  } = useDesktopDrag({
    activePanelId,
    grid: profile.grid,
    iconStyle: profile.iconStyle,
    panels: visiblePanels,
    metrics,
    applyLayoutPlanInPanel,
    applyLayoutPlanToPanel,
    moveShortcutToFolder,
    moveShortcutToFolderAcrossPanels,
    createFolderFromShortcuts,
    createFolderFromShortcutsAcrossPanels,
    moveShortcutFromFolderToDesktop,
    moveFolderShortcutToFolder,
    createFolderFromFolderShortcut,
    pushFolderShortcutToDesktop,
    restoreFolderOnCancel: openFolder,
    setActivePanelId,
    ensureDragScratchPanel,
    cleanupEmptyPanels,
  })
  const {
    contextMenu,
    folderReleaseAnimation,
    closeContextMenu,
    closeFolderColorTarget,
    clearFolderReleaseAnimation,
    handleDesktopContextMenu,
    handleFolderColorChange,
    handleItemContextMenu,
  } = useDesktopContextMenus({
    activePanelId,
    grid: profile.grid,
    globalRadiusRatio: profile.iconStyle.radiusRatio,
    isDragging: dragState.isDragging,
    isHomeEditing,
    isSettingsDrawerOpen,
    enterHomeEditMode,
    exitHomeEditMode,
    openFolder,
    openSettingsTab,
    openWallpaperManager,
    openShortcutCreator,
    openShortcutEditor,
    openWidgetLibrary,
    openWidgetEditor,
    removeShortcutFromPanel,
    removeWidgetFromPanel,
    updateFolderSettings,
    updateFolderIconBackground,
    resizeDesktopItemInPanel,
    resizeWidget: (panelId, widgetId, size) =>
      updateWidgetInPanel(panelId, widgetId, {}, size),
    releaseFolder,
    setFolderColorTarget,
  })

  useEffect(() => {
    if (!activeFolderId) return

    const folderPosition = profile.panels
      .map((panel) => panel.positions[activeFolderId])
      .find(Boolean)
    if (!folderPosition || !isPositionVisible(folderPosition, profile.grid)) {
      closeFolder()
    }
  }, [activeFolderId, closeFolder, profile.grid, profile.panels])
  const isSettingsPreviewMode = isSettingsDrawerOpen && !dragState.isDragging

  const handleToggleImmersive = useCallback(() => {
    const nextImmersiveMode = !immersiveMode
    updateDisplayConfig({ immersiveMode: nextImmersiveMode })
    if (!nextImmersiveMode) return

    closeFolder()
    exitHomeEditMode()
    closeContextMenu()
    closeFolderColorTarget()
    clearFolderReleaseAnimation()
    setShortcutEditorTarget(null)
    setWidgetLibraryOpen(false)
    setWidgetSettingsTarget(null)
    setWidgetDetailTarget(null)
  }, [
    closeContextMenu,
    closeFolder,
    closeFolderColorTarget,
    clearFolderReleaseAnimation,
    exitHomeEditMode,
    immersiveMode,
    updateDisplayConfig,
  ])

  const handleProfileImported = useCallback(
    (nextProfile: DesktopProfile) => {
      adoptImportedProfile(nextProfile)
      notifyDesktopProfileUpdated()
      setActivePanelId(nextProfile.panels[0]?.id ?? DEFAULT_PANEL_ID)
      closeFolder()
      exitHomeEditMode()
      closeContextMenu()
      closeFolderColorTarget()
      clearFolderReleaseAnimation()
      setShortcutEditorTarget(null)
      setSearchEngineManagerOpen(false)
      setWallpaperManagerOpen(false)
      setWidgetLibraryOpen(false)
      setWidgetSettingsTarget(null)
      setWidgetDetailTarget(null)
    },
    [
      adoptImportedProfile,
      closeContextMenu,
      closeFolder,
      closeFolderColorTarget,
      clearFolderReleaseAnimation,
      exitHomeEditMode,
      setActivePanelId,
    ],
  )

  const openFolderShortcutEditor = useCallback(
    (panelId: string, folderId: string, shortcutId: string) => {
      setFolderColorTarget(null)
      setShortcutEditorTarget({
        mode: 'edit-folder',
        panelId,
        folderId,
        shortcutId,
      })
      exitHomeEditMode()
    },
    [exitHomeEditMode],
  )

  const closeShortcutEditor = useCallback(() => {
    setShortcutEditorTarget(null)
  }, [])

  const handleCreateShortcut = useCallback(
    (panelId: string, shortcut: ShortcutItem) => {
      const result = addShortcutToPanel(panelId, shortcut)
      if (result.success && result.createdPanel) {
        setActivePanelId(result.panelId)
      }
      return result.success
    },
    [addShortcutToPanel, setActivePanelId],
  )

  const handleAddWidget = useCallback(
    (widget: WidgetItem, manifest: WidgetManifest) => {
      const defaultSize = manifest.defaultSize
      const size =
        defaultSize.spanX <= profile.grid.column &&
        defaultSize.spanY <= profile.grid.row
          ? defaultSize
          : manifest.supportedSizes.find(
              (item) =>
                item.id === '1x1' &&
                item.spanX <= profile.grid.column &&
                item.spanY <= profile.grid.row,
            )
      if (!size) {
        console.error('添加组件失败，当前网格不支持组件的任何尺寸', {
          widgetId: manifest.id,
          grid: profile.grid,
        })
        return false
      }

      const result = addWidgetToPanel(activePanelId, widget, size)
      if (result.success && result.createdPanel) {
        setActivePanelId(result.panelId)
      }
      return result.success
    },
    [activePanelId, addWidgetToPanel, profile.grid, setActivePanelId],
  )

  const handleSaveWidget = useCallback(
    (
      widgetId: string,
      settings: Record<string, JsonValue>,
      assets: Record<string, string>,
      sizeId: string,
      appearance: DesktopItemAppearance,
    ) => {
      if (!widgetSettingsTarget || widgetSettingsTarget.widgetId !== widgetId) {
        console.error('保存组件失败，编辑目标已变化', widgetId)
        return false
      }
      const manifest = editingWidget
        ? getWidgetManifest(editingWidget.widgetId)
        : null
      const size = manifest?.supportedSizes.find((item) => item.id === sizeId)
      if (!size) {
        console.error('保存组件失败，不支持所选尺寸', sizeId)
        return false
      }
      return updateWidgetInPanel(
        widgetSettingsTarget.panelId,
        widgetId,
        { settings, assets, appearance },
        size,
      )
    },
    [editingWidget, updateWidgetInPanel, widgetSettingsTarget],
  )

  const handleSaveWidgetDetail = useCallback(
    (
      settings: Record<string, JsonValue>,
      sizeId: string,
      appearance: DesktopItemAppearance,
    ) => {
      if (!widgetDetailTarget || !detailWidget) {
        console.error('保存组件详情失败，详情目标不存在')
        return false
      }
      const manifest = getWidgetManifest(detailWidget.widgetId)
      const size = manifest?.supportedSizes.find((item) => item.id === sizeId)
      if (!size) {
        console.error('保存组件详情失败，不支持所选尺寸', sizeId)
        return false
      }
      return updateWidgetInPanel(
        widgetDetailTarget.panelId,
        detailWidget.id,
        { settings, appearance },
        size,
      )
    },
    [detailWidget, updateWidgetInPanel, widgetDetailTarget],
  )

  const handleRemoveDesktopItem = useCallback(
    (panelId: string, itemId: string) => {
      const panel = useDesktopProfileStore
        .getState()
        .profile.panels.find((item) => item.id === panelId)
      const item: DesktopItem | undefined = panel?.items.find(
        (currentItem) => currentItem.id === itemId,
      )
      if (item?.type === 'shortcut') {
        removeShortcutFromPanel(panelId, itemId)
      } else if (item?.type === 'widget') {
        removeWidgetFromPanel(panelId, itemId)
      }
    },
    [removeShortcutFromPanel, removeWidgetFromPanel],
  )

  const handleUpdateShortcut = useCallback(
    (
      panelId: string,
      shortcutId: string,
      patch: Partial<
        Pick<
          ShortcutItem,
          'title' | 'href' | 'icon' | 'appearance' | 'description'
        >
      >,
    ) => updateShortcutInPanel(panelId, shortcutId, patch),
    [updateShortcutInPanel],
  )

  const handleUpdateFolderShortcut = useCallback(
    (
      panelId: string,
      folderId: string,
      shortcutId: string,
      patch: Partial<
        Pick<
          ShortcutItem,
          'title' | 'href' | 'icon' | 'appearance' | 'description'
        >
      >,
    ) => updateShortcutInFolder(panelId, folderId, shortcutId, patch),
    [updateShortcutInFolder],
  )

  const handleDesktopSceneClick = useCallback(
    (event: ReactMouseEvent<HTMLElement>) => {
      if (!isHomeEditing) return

      const target = event.target
      if (
        target instanceof HTMLElement &&
        target.closest('[data-desktop-item="true"]')
      ) {
        return
      }

      exitHomeEditMode()
    },
    [exitHomeEditMode, isHomeEditing],
  )

  useEffect(() => {
    if (profile.panels.length === 0) return
    const activePanelExists = profile.panels.some(
      (panel) => panel.id === activePanelId,
    )
    if (activePanelExists) return

    setActivePanelId(profile.panels[0].id)
  }, [activePanelId, profile.panels, setActivePanelId])

  useEffect(() => {
    const handleGlobalContextMenu = (event: MouseEvent) => {
      if (shouldAllowNativeContextMenu(event.target)) return
      event.preventDefault()
    }

    window.addEventListener('contextmenu', handleGlobalContextMenu)

    return () => {
      window.removeEventListener('contextmenu', handleGlobalContextMenu)
    }
  }, [])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      closeContextMenu()
      closeFolderColorTarget()
      if (isHomeEditing) {
        exitHomeEditMode()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [
    closeContextMenu,
    closeFolderColorTarget,
    exitHomeEditMode,
    isHomeEditing,
  ])

  useEffect(() => {
    if (!dragState.isDragging && !isSettingsDrawerOpen) return
    closeContextMenu()
    closeFolderColorTarget()
  }, [
    closeContextMenu,
    closeFolderColorTarget,
    dragState.isDragging,
    isSettingsDrawerOpen,
  ])

  useEffect(() => {
    window.addEventListener('pointermove', handlePointerMove, {
      passive: false,
    })
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerCancel)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)
    }
  }, [handlePointerCancel, handlePointerMove, handlePointerUp])

  /** 鼠标滚轮切换桌面分页，拖动切页后续接入。 */
  const handleWheelSwitch = (event: WheelEvent<HTMLElement>) => {
    if (dragState.isDragging || isSettingsDrawerOpen) return

    const target = event.target
    if (
      target instanceof HTMLElement &&
      target.closest(DESKTOP_WHEEL_LOCK_SELECTOR)
    ) {
      return
    }
    if (Math.abs(event.deltaY) < 20) return

    const now = Date.now()
    if (now - wheelSwitchAtRef.current < 700) return

    const currentIndex = profile.panels.findIndex(
      (panel) => panel.id === activePanelId,
    )
    if (currentIndex === -1) return

    const nextIndex =
      event.deltaY > 0
        ? Math.min(currentIndex + 1, profile.panels.length - 1)
        : Math.max(currentIndex - 1, 0)

    if (nextIndex === currentIndex) return
    wheelSwitchAtRef.current = now
    setActivePanelId(profile.panels[nextIndex].id)
  }

  const switchPanel = (panelId: string) => {
    const currentIndex = profile.panels.findIndex(
      (panel) => panel.id === activePanelId,
    )
    const nextIndex = profile.panels.findIndex((panel) => panel.id === panelId)
    if (nextIndex === -1 || nextIndex === currentIndex) return

    setActivePanelId(panelId)
  }

  /** 箭头切页：拖拽态交给拖拽会话，普通态直接切换桌面。 */
  const switchPanelByDirection = useCallback(
    (direction: PageSwitchDirection) => {
      if (dragState.isDragging) {
        return switchDragPanel(direction)
      }

      const offset = direction === 'next' ? 1 : -1
      const nextPanel = profile.panels[activeIndex + offset]
      if (!nextPanel) return false

      setActivePanelId(nextPanel.id)
      return true
    },
    [
      activeIndex,
      dragState.isDragging,
      profile.panels,
      setActivePanelId,
      switchDragPanel,
    ],
  )

  const handleClearAllPersistedData = async () => {
    await requestDesktopProfileFlush()
    const success = await runWithoutSyncDirtyTracking(clearAllPersistedData)
    if (!success) return false

    await resetSyncAfterClear()
    resetInteraction()
    return true
  }

  return (
    <main
      className="relative h-full overflow-hidden bg-[#09090b] text-white"
      onWheel={immersiveMode ? undefined : handleWheelSwitch}
    >
      <motion.div
        animate={{
          x: isSettingsPreviewMode ? -100 : 0,
          // y: isSettingsPreviewMode ? 30 : 0,
          scale: isSettingsPreviewMode ? 0.82 : 1,
          rotateY: isSettingsPreviewMode ? 30 : 0,
          // rotateX: isSettingsPreviewMode ? 3 : 0,
          // rotate:  isSettingsPreviewMode ? -2 : 0,
          borderRadius: isSettingsPreviewMode ? 16 : 0,
          // skewX:  isSettingsPreviewMode ? 0.2 : 0,
          // skewY:  isSettingsPreviewMode ? -0.5: 0,
          transformStyle: isSettingsPreviewMode ? 'preserve-3d' : 'unset',
        }}
        className={cn(
          'absolute inset-0 origin-center',
          isSettingsPreviewMode &&
            'pointer-events-none overflow-hidden will-change-transform',
        )}
        initial={false}
        onClick={immersiveMode ? undefined : handleDesktopSceneClick}
        onContextMenu={immersiveMode ? undefined : handleDesktopContextMenu}
        style={{
          transformPerspective: 2000,
        }}
        transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
      >
        <DesktopWallpaperLayer wallpaper={profile.wallpaper} />
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{ background: maskBackground }}
        />

        <SearchBar
          config={profile.searchBar}
          onOpenEngineManager={handleOpenSearchEngineManager}
        />

        {!immersiveMode ? (
          <motion.div
            animate={{ opacity: 1, scale: 1 }}
            className="pointer-events-none absolute inset-0 z-10 origin-center"
            initial={{ opacity: 0, scale: 0.92 }}
            transition={{
              delay: 0.04,
              duration: 0.26,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            <section
              className="pointer-events-auto absolute left-1/2 z-10 -translate-x-1/2"
              style={{
                top: desktopTop,
                width: metrics.pageViewportWidth,
                height: metrics.gridHeight,
              }}
            >
              <div className="h-full w-full overflow-hidden">
                {metrics.cellSize > 0 ? (
                  <motion.div
                    animate={{ x: -activeIndex * metrics.pageViewportWidth }}
                    className="flex h-full items-start"
                    transition={{
                      duration: 0.7,
                      ease: [0.32, 0.72, 0, 1],
                    }}
                    style={{
                      width: metrics.pageViewportWidth * profile.panels.length,
                    }}
                  >
                    {visiblePanels.map((panel) => (
                      <div
                        className="flex shrink-0 justify-center"
                        key={panel.id}
                        style={{
                          width: metrics.pageViewportWidth,
                          height: metrics.gridHeight,
                        }}
                      >
                        <DesktopGrid
                          bindDraggableItem={bindDraggableItem}
                          dragState={dragState}
                          folderReleaseAnimation={folderReleaseAnimation}
                          iconStyle={profile.iconStyle}
                          isHomeEditing={isHomeEditing}
                          isPanelActive={panel.id === activePanelId}
                          metrics={metrics}
                          onActivateWidget={openWidgetDetail}
                          onEditShortcut={openShortcutEditor}
                          onOpenFolder={openFolder}
                          onItemContextMenu={handleItemContextMenu}
                          onRemoveItem={handleRemoveDesktopItem}
                          panel={panel}
                          registerGridElement={registerGridElement}
                          shouldSuppressItemClick={shouldSuppressItemClick}
                          showGridLines={
                            dragState.isDragging || isSettingsDrawerOpen
                          }
                        />
                      </div>
                    ))}
                  </motion.div>
                ) : null}
              </div>
            </section>

            <nav className="pointer-events-auto absolute bottom-7 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-full border border-white/12 bg-black/18 px-3 py-2 shadow-xl shadow-black/20 backdrop-blur-md">
              {profile.panels.map((panel) => {
                const isActive = panel.id === activePanelId

                return (
                  <button
                    aria-label={`切换到${panel.name}`}
                    className={cn(
                      'h-2.5 rounded-full transition-all',
                      isActive
                        ? 'w-6 bg-white'
                        : 'w-2.5 bg-white/48 hover:bg-white/76',
                    )}
                    key={panel.id}
                    onClick={() => switchPanel(panel.id)}
                    title={panel.name}
                    type="button"
                  />
                )
              })}
            </nav>
          </motion.div>
        ) : null}
      </motion.div>

      <DesktopToolbar
        hidden={dragState.isDragging}
        immersiveMode={immersiveMode}
        onOpenSettings={handleOpenSettings}
        onToggleImmersive={handleToggleImmersive}
      />

      {!immersiveMode ? (
        <DesktopDragPageSwitchZone
          canSwitchNext={
            activeIndex >= 0 && activeIndex < profile.panels.length - 1
          }
          canSwitchPrevious={activeIndex > 0}
          isDragging={dragState.isDragging}
          onSwitch={switchPanelByDirection}
        />
      ) : null}

      {!immersiveMode && dragState.overlay ? (
        <div
          className="pointer-events-none fixed top-0 left-0 z-50 flex min-h-0 flex-col items-center justify-start rounded-md text-white"
          style={{
            width: dragState.overlay.width,
            height: dragState.overlay.height,
            transform: `translate3d(${dragState.overlay.x}px, ${dragState.overlay.y}px, 0)`,
          }}
        >
          <DesktopItemContent
            isOverlay
            iconStyle={profile.iconStyle}
            item={dragState.overlay.item}
            metrics={metrics}
            position={dragState.overlay.position}
          />
        </div>
      ) : null}

      <DesktopSettingsDrawer
        activeTab={settingsTab}
        onOpenChange={setSettingsDrawerOpen}
        onTabChange={setSettingsTab}
        open={isSettingsDrawerOpen}
        profile={profile}
        clearAllPersistedData={handleClearAllPersistedData}
        cleanupUnusedAssets={cleanupUnusedAssets}
        onProfileImported={handleProfileImported}
        resetIconStyleConfig={resetIconStyleConfig}
        resetWallpaperDefaults={resetWallpaperDefaults}
        resetMaskConfig={resetMaskConfig}
        resetSearchBarConfig={resetSearchBarConfig}
        updateGridConfig={updateGridConfig}
        updateIconStyleConfig={updateIconStyleConfig}
        updateMaskConfig={updateMaskConfig}
        onOpenWallpaperManager={openWallpaperManager}
        updateSearchBarConfig={updateSearchBarConfig}
        updateWallpaperDefaults={updateWallpaperDefaults}
      />

      {!immersiveMode ? (
        <>
          <DesktopContextMenu menu={contextMenu} onClose={closeContextMenu} />
          <DesktopFolderColorPopover
            onChange={handleFolderColorChange}
            onClose={closeFolderColorTarget}
            target={folderColorTarget}
          />
          <FolderExpandedModal
            onEditShortcut={openFolderShortcutEditor}
            startFolderDesktopDrag={startFolderDesktopDrag}
          />
          <ShortcutEditorModal
            onClose={closeShortcutEditor}
            onCreate={handleCreateShortcut}
            onUpdate={handleUpdateShortcut}
            onUpdateFolderShortcut={handleUpdateFolderShortcut}
            open={!!shortcutEditorTarget}
            shortcut={editingShortcut}
            shortcutPosition={editingShortcutPosition}
            target={shortcutEditorTarget}
          />
          <WidgetLibraryModal
            onAdd={handleAddWidget}
            onClose={() => setWidgetLibraryOpen(false)}
            open={widgetLibraryOpen}
          />
          <WidgetSettingsModal
            grid={profile.grid}
            iconStyle={profile.iconStyle}
            item={editingWidget}
            onClose={() => setWidgetSettingsTarget(null)}
            onSave={handleSaveWidget}
            open={!!widgetSettingsTarget}
            sizeId={editingWidgetSizeId}
          />
          <WidgetDetailHost
            grid={profile.grid}
            iconStyle={profile.iconStyle}
            item={detailWidget}
            onClose={closeWidgetDetail}
            onSave={handleSaveWidgetDetail}
            settingsInitiallyOpen={
              widgetDetailTarget?.settingsInitiallyOpen ?? false
            }
            size={detailWidgetSize}
          />
        </>
      ) : null}
      <SearchEngineManagerModal
        onClose={() => setSearchEngineManagerOpen(false)}
        open={searchEngineManagerOpen}
      />
      <WallpaperManagerModal
        onClose={() => setWallpaperManagerOpen(false)}
        open={wallpaperManagerOpen}
        profile={profile}
      />
    </main>
  )
}
