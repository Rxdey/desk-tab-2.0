import { useCallback, useEffect, useRef, useState } from 'react'
import type {
  Dispatch,
  MouseEvent as ReactMouseEvent,
  SetStateAction,
} from 'react'

import {
  DEFAULT_FOLDER_ICON_BACKGROUND,
  DESKTOP_FOLDER_SIZE_PRESETS,
  DESKTOP_SHORTCUT_SIZE_PRESETS,
} from '@/constants/desktop'
import {
  calculateFolderReleasePlan,
  calculateResizeShortcutPlan,
  type FolderReleasePlan,
} from '@/lib/desktop-core'
import type { DesktopSettingsTab } from '@/store/modules/desktop-interaction.store'
import type {
  DesktopGridConfig,
  DesktopItem,
  DesktopPanel,
  DesktopPosition,
  DesktopShortcutSizePreset,
} from '@/types/desktop'
import { getWidgetManifest } from '@/widgets/registry'
import type { WidgetSize } from '@/widgets/runtime'

import type { DesktopContextMenuItem, DesktopContextMenuState } from '../components/DesktopContextMenu'
import type { DesktopFolderColorTarget } from '../components/DesktopFolderColorPopover'
import type { FolderReleaseAnimation } from '../components/DesktopGrid'
import { openFolderEditorDialog } from '../components/FolderRename'
import { openShortcut } from '../utils/shortcut-navigation'

const NATIVE_CONTEXT_MENU_SELECTOR = [
  'input',
  'textarea',
  'select',
  '[contenteditable="true"]',
  '.allow-native-context-menu',
  '[data-native-context-menu]',
].join(',')

const FOLDER_RELEASE_ANIMATION_MS = 280
const FOLDER_RELEASE_STAGGER_MS = 18
const FOLDER_RELEASE_ANIMATION_PADDING_MS = 80

const shouldAllowNativeContextMenu = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  !!target.closest(NATIVE_CONTEXT_MENU_SELECTOR)

const separator = (key: string): DesktopContextMenuItem => ({ key, label: '' })

type UseDesktopContextMenusParams = {
  activePanelId: string
  grid: DesktopGridConfig
  globalRadiusRatio: number
  isDragging: boolean
  isHomeEditing: boolean
  isSettingsDrawerOpen: boolean
  enterHomeEditMode: () => void
  exitHomeEditMode: () => void
  openFolder: (folderId: string) => void
  openSettingsTab: (tab: DesktopSettingsTab) => void
  openWallpaperManager: () => void
  openShortcutCreator: (panelId: string) => void
  openShortcutEditor: (panelId: string, shortcutId: string) => void
  openWidgetLibrary: () => void
  openWidgetEditor: (panelId: string, widgetId: string) => void
  removeShortcutFromPanel: (panelId: string, shortcutId: string) => boolean
  removeWidgetFromPanel: (panelId: string, widgetId: string) => boolean
  updateFolderSettings: (
    panelId: string,
    folderId: string,
    settings: { title?: string; radiusRatio?: number | null },
  ) => boolean
  updateFolderIconBackground: (panelId: string, folderId: string, color: string) => boolean
  resizeDesktopItemInPanel: (
    panelId: string,
    itemId: string,
    preset: DesktopShortcutSizePreset,
  ) => boolean
  resizeWidget: (
    panelId: string,
    widgetId: string,
    size: WidgetSize,
  ) => boolean
  releaseFolder: (
    panelId: string,
    folderId: string,
  ) => { success: true; plan: FolderReleasePlan } | { success: false; error: string }
  setFolderColorTarget: Dispatch<SetStateAction<DesktopFolderColorTarget | null>>
}

/** 管理桌面右键菜单、文件夹颜色入口与释放动画会话。 */
export const useDesktopContextMenus = ({
  activePanelId,
  grid,
  globalRadiusRatio,
  isDragging,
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
  resizeWidget,
  releaseFolder,
  setFolderColorTarget,
}: UseDesktopContextMenusParams) => {
  const [contextMenu, setContextMenu] = useState<DesktopContextMenuState | null>(null)
  const [folderReleaseAnimation, setFolderReleaseAnimation] = useState<FolderReleaseAnimation | null>(null)
  const releaseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current)
  }, [])

  const closeContextMenu = useCallback(() => setContextMenu(null), [])
  const closeFolderColorTarget = useCallback(() => setFolderColorTarget(null), [])
  const clearFolderReleaseAnimation = useCallback(() => setFolderReleaseAnimation(null), [])
  const openMenu = useCallback((x: number, y: number, items: DesktopContextMenuItem[]) => {
    setFolderColorTarget(null)
    setContextMenu({ x, y, items })
  }, [])

  const canApplySize = useCallback((panel: DesktopPanel, itemId: string, preset: (typeof DESKTOP_SHORTCUT_SIZE_PRESETS)[number]) => {
    const item = panel.items.find((currentItem) => currentItem.id === itemId)
    const currentPosition = panel.positions[itemId]
    if (!currentPosition || (item?.type !== 'shortcut' && item?.type !== 'folder')) return false
    if (item.type === 'folder' && preset.id === '4x2') return false
    if (preset.spanX > grid.column || preset.spanY > grid.row) return false
    const sourcePosition: DesktopPosition = {
      ...currentPosition,
      spanX: preset.spanX,
      spanY: preset.spanY,
    }
    return calculateResizeShortcutPlan({
      panelId: panel.id,
      grid,
      positions: panel.positions,
      sourceId: itemId,
      sourcePosition,
      movableItemIds: panel.items
        .filter((candidate) => candidate.id !== itemId && (candidate.type === 'shortcut' || candidate.type === 'folder'))
        .map((candidate) => candidate.id),
    }).success
  }, [grid])

  const createSizeItems = useCallback((panel: DesktopPanel, itemId: string, presets: typeof DESKTOP_SHORTCUT_SIZE_PRESETS): DesktopContextMenuItem[] => {
    const current = panel.positions[itemId]
    return presets.map((preset) => {
      const selected = current?.spanX === preset.spanX && current.spanY === preset.spanY
      return {
        key: `shortcut-size-${preset.id}`,
        label: selected ? `${preset.label} 当前` : preset.label,
        icon: selected ? 'i-mdi-check' : 'i-mdi-resize',
        disabled: selected || !canApplySize(panel, itemId, preset),
        onSelect: () => resizeDesktopItemInPanel(panel.id, itemId, preset.id),
      }
    })
  }, [canApplySize, resizeDesktopItemInPanel])

  const canApplyWidgetSize = useCallback(
    (panel: DesktopPanel, itemId: string, size: WidgetSize) => {
      const currentPosition = panel.positions[itemId]
      if (!currentPosition) return false
      if (size.spanX > grid.column || size.spanY > grid.row) return false
      return calculateResizeShortcutPlan({
        panelId: panel.id,
        grid,
        positions: panel.positions,
        sourceId: itemId,
        sourcePosition: {
          ...currentPosition,
          spanX: size.spanX,
          spanY: size.spanY,
        },
        movableItemIds: panel.items
          .filter(
            (candidate) =>
              candidate.id !== itemId &&
              (candidate.type === 'shortcut' || candidate.type === 'folder'),
          )
          .map((candidate) => candidate.id),
      }).success
    },
    [grid],
  )

  const getReleaseDisabledReason = useCallback((panel: DesktopPanel, item: DesktopItem) => {
    if (item.type !== 'folder') return '仅文件夹支持释放'
    if (item.children.length <= 1) return '文件夹图标数量不足'
    const folderPosition = panel.positions[item.id]
    if (!folderPosition) return '文件夹位置不存在'
    const result = calculateFolderReleasePlan({
      grid,
      positions: panel.positions,
      folderPosition,
      children: item.children,
    })
    return result.success ? null : result.error
  }, [grid])

  const handleReleaseFolder = useCallback((panelId: string, folderId: string) => {
    const result = releaseFolder(panelId, folderId)
    if (!result.success) return
    if (releaseTimerRef.current) clearTimeout(releaseTimerRef.current)
    setFolderReleaseAnimation({
      id: `${panelId}:${folderId}:release:${Date.now()}`,
      panelId,
      folderId,
      originPosition: result.plan.folderPosition,
      itemIds: result.plan.itemIds,
    })
    const duration = FOLDER_RELEASE_ANIMATION_MS + result.plan.itemIds.length * FOLDER_RELEASE_STAGGER_MS + FOLDER_RELEASE_ANIMATION_PADDING_MS
    releaseTimerRef.current = setTimeout(() => {
      setFolderReleaseAnimation((current) =>
        current?.panelId === panelId && current.folderId === folderId ? null : current,
      )
      releaseTimerRef.current = null
    }, duration)
  }, [releaseFolder])

  const handleFolderColorChange = useCallback((panelId: string, folderId: string, color: string) => {
    updateFolderIconBackground(panelId, folderId, color)
    setFolderColorTarget((current) =>
      current?.panelId === panelId && current.folderId === folderId
        ? { ...current, color }
        : current,
    )
  }, [updateFolderIconBackground])

  const handleDesktopContextMenu = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    if (shouldAllowNativeContextMenu(event.target)) return
    event.preventDefault()
    event.stopPropagation()
    if (isDragging || isSettingsDrawerOpen) return
    if (isHomeEditing) {
      exitHomeEditMode()
      return
    }
    if (event.target instanceof HTMLElement && event.target.closest('button')) return
    openMenu(event.clientX, event.clientY, [
      { key: 'edit-home', label: '编辑主页', icon: 'i-mdi-home-edit-outline', onSelect: enterHomeEditMode },
      { key: 'layout', label: '调整布局', icon: 'i-mdi-view-grid-outline', onSelect: () => openSettingsTab('layout') },
      { key: 'wallpaper', label: '更换壁纸', icon: 'i-mdi-image-outline', onSelect: openWallpaperManager },
      separator('separator-desktop'),
      { key: 'add-shortcut', label: '添加导航', icon: 'i-mdi-plus-box-outline', onSelect: () => openShortcutCreator(activePanelId) },
      { key: 'add-widget', label: '添加组件', icon: 'i-lucide-layout-dashboard', onSelect: openWidgetLibrary },
    ])
  }, [activePanelId, enterHomeEditMode, exitHomeEditMode, isDragging, isHomeEditing, isSettingsDrawerOpen, openMenu, openSettingsTab, openShortcutCreator, openWallpaperManager, openWidgetLibrary])

  const handleItemContextMenu = useCallback((event: ReactMouseEvent<HTMLElement>, panel: DesktopPanel, item: DesktopItem) => {
    if (shouldAllowNativeContextMenu(event.target)) return
    event.preventDefault()
    event.stopPropagation()
    if (isDragging || isSettingsDrawerOpen || isHomeEditing) return
    if (item.type === 'shortcut') {
      openMenu(event.clientX, event.clientY, [
        { key: 'open-new-tab', label: '新标签页打开', icon: 'i-mdi-open-in-new', onSelect: () => openShortcut(item, 'new-tab') },
        { key: 'edit-shortcut', label: '编辑图标', icon: 'i-mdi-square-edit-outline', onSelect: () => openShortcutEditor(panel.id, item.id) },
        { key: 'edit-home', label: '编辑主页', icon: 'i-mdi-home-edit-outline', onSelect: enterHomeEditMode },
        separator('separator-shortcut'),
        { key: 'shortcut-size', label: '尺寸', icon: 'i-mdi-resize', children: createSizeItems(panel, item.id, DESKTOP_SHORTCUT_SIZE_PRESETS) },
        separator('separator-shortcut-remove'),
        { key: 'remove-shortcut', label: '移除', icon: 'i-mdi-trash-can-outline', danger: true, onSelect: () => removeShortcutFromPanel(panel.id, item.id) },
      ])
      return
    }
    if (item.type === 'widget') {
      const manifest = getWidgetManifest(item.widgetId)
      const current = panel.positions[item.id]
      const sizeItems: DesktopContextMenuItem[] =
        manifest?.supportedSizes.map((size) => {
          const selected =
            current?.spanX === size.spanX && current.spanY === size.spanY
          return {
            key: `widget-size-${size.id}`,
            label: selected ? `${size.label} 当前` : size.label,
            icon: selected ? 'i-mdi-check' : 'i-mdi-resize',
            disabled:
              selected || !canApplyWidgetSize(panel, item.id, size),
            onSelect: () => resizeWidget(panel.id, item.id, size),
          }
        }) ?? []
      openMenu(event.clientX, event.clientY, [
        {
          key: 'edit-widget',
          label: '编辑组件',
          icon: 'i-lucide-settings-2',
          onSelect: () => openWidgetEditor(panel.id, item.id),
        },
        {
          key: 'edit-home',
          label: '编辑主页',
          icon: 'i-mdi-home-edit-outline',
          onSelect: enterHomeEditMode,
        },
        {
          key: 'widget-size',
          label: '尺寸',
          icon: 'i-mdi-resize',
          disabled: sizeItems.length === 0,
          children: sizeItems,
        },
        separator('separator-widget-remove'),
        {
          key: 'remove-widget',
          label: '移除组件',
          icon: 'i-mdi-trash-can-outline',
          danger: true,
          onSelect: () => removeWidgetFromPanel(panel.id, item.id),
        },
      ])
      return
    }
    if (item.type !== 'folder') return
    const disabledReason = getReleaseDisabledReason(panel, item)
    openMenu(event.clientX, event.clientY, [
      { key: 'open-folder', label: '打开', icon: 'i-mdi-folder-open-outline', onSelect: () => openFolder(item.id) },
      {
        key: 'edit-folder',
        label: '编辑文件夹',
        icon: 'i-mdi-folder-edit-outline',
        onSelect: () => openFolderEditorDialog({
          folder: item,
          globalRadiusRatio,
          onSave: (settings) =>
            updateFolderSettings(panel.id, item.id, settings),
        }),
      },
      { key: 'edit-home', label: '编辑主页', icon: 'i-mdi-home-edit-outline', onSelect: enterHomeEditMode },
      { key: 'folder-size', label: '尺寸', icon: 'i-mdi-pencil-ruler-outline', children: createSizeItems(panel, item.id, DESKTOP_FOLDER_SIZE_PRESETS) },
      { key: 'folder-color', label: '更换颜色', icon: 'i-mdi-palette-outline', onSelect: () => setFolderColorTarget({ x: event.clientX + 8, y: event.clientY + 8, panelId: panel.id, folderId: item.id, color: item.icon.background ?? DEFAULT_FOLDER_ICON_BACKGROUND }) },
      separator('separator-folder'),
      { key: 'release-folder', label: disabledReason ?? '释放', icon: 'i-mdi-package-variant-closed', disabled: !!disabledReason, onSelect: () => handleReleaseFolder(panel.id, item.id) },
    ])
  }, [canApplyWidgetSize, createSizeItems, enterHomeEditMode, getReleaseDisabledReason, globalRadiusRatio, handleReleaseFolder, isDragging, isHomeEditing, isSettingsDrawerOpen, openFolder, openMenu, openShortcutEditor, openWidgetEditor, removeShortcutFromPanel, removeWidgetFromPanel, resizeWidget, updateFolderSettings])

  return {
    contextMenu,
    folderReleaseAnimation,
    closeContextMenu,
    closeFolderColorTarget,
    clearFolderReleaseAnimation,
    handleDesktopContextMenu,
    handleFolderColorChange,
    handleItemContextMenu,
  }
}
