import { motion } from 'framer-motion'
import {
  useEffect,
  useCallback,
  useMemo,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react'

import { AppModal } from '@/components/common/AppModal'
import { getVisualRadius, resolveItemRadiusRatio } from '@/lib/desktop-core'
import { useDesktopInteractionStore } from '@/store/modules/desktop-interaction.store'
import { useDesktopProfileStore } from '@/store/modules/desktop-profile.store'
import type { DesktopIconStyleConfig, FolderItem, ShortcutItem } from '@/types/desktop'
import { cn } from '@/utils'

import { DesktopIconGlyph, isImageIconConfig } from '../DesktopIconGlyph'
import {
  getFolderShortcutInnerRadiusRatio,
  getFolderShortcutPaddingRatio,
} from '../DesktopFolderPreview/visual-style'
import { EditableFolderTitle } from '../FolderRename'
import {
  DesktopContextMenu,
  type DesktopContextMenuItem,
  type DesktopContextMenuState,
} from '../DesktopContextMenu'
import type { StartFolderDesktopDragParams } from '../../hooks/useDesktopDrag'
import type { FolderDragSortState } from '../../hooks/useFolderDragSort'
import { useFolderDragSort } from '../../hooks/useFolderDragSort'
import { openShortcut } from '../../utils/shortcut-navigation'

type FolderSnapshot = {
  panelId: string
  folder: FolderItem
}

type FolderExpandedModalProps = {
  /** 将文件夹内拖拽接力到桌面。 */
  startFolderDesktopDrag: (params: StartFolderDesktopDragParams) => boolean
  /** 编辑文件夹内快捷方式。 */
  onEditShortcut: (panelId: string, folderId: string, shortcutId: string) => void
}

type FolderShortcutButtonProps = {
  /** 文件夹内快捷方式。 */
  shortcut: ShortcutItem
  /** 图标全局外观配置。 */
  iconStyle: DesktopIconStyleConfig
  /** 是否为正在拖拽的源项目。 */
  isDraggingSource: boolean
  /** 拖拽事件绑定。 */
  dragBindings: {
    ref: (element: HTMLButtonElement | null) => void
    onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => void
  }
  /** 是否应忽略拖拽结束后浏览器补发的 click。 */
  shouldSuppressClick: () => boolean
  /** 是否处于编辑主页模式。 */
  isHomeEditing: boolean
  /** 移除文件夹内快捷方式。 */
  onRemove: () => void
  /** 右键菜单。 */
  onContextMenu: (event: ReactMouseEvent<HTMLButtonElement>) => void
}

const FolderShortcutButton = ({
  shortcut,
  iconStyle,
  isDraggingSource,
  dragBindings,
  shouldSuppressClick,
  isHomeEditing,
  onRemove,
  onContextMenu,
}: FolderShortcutButtonProps) => {
  const iconSize = 56
  const iconRadius = getVisualRadius(
    { width: iconSize, height: iconSize },
    resolveItemRadiusRatio(shortcut.appearance, iconStyle.radiusRatio),
  )
  const iconPadding = iconSize * getFolderShortcutPaddingRatio(shortcut.icon)
  const innerRadius = `${getFolderShortcutInnerRadiusRatio(shortcut.icon) * 100}%`

  return (
    <motion.button
      animate={{
        opacity: isDraggingSource ? 0 : 1,
      }}
      className="relative flex min-w-0 touch-none flex-col items-center gap-2 rounded-md p-2 text-foreground outline-none transition-transform focus-visible:ring-2 focus-visible:ring-ring active:scale-95 active:cursor-grabbing"
      layout
      onClick={(event) => {
        if (isHomeEditing) {
          event.preventDefault()
          event.stopPropagation()
          return
        }

        if (shouldSuppressClick()) {
          event.preventDefault()
          event.stopPropagation()
          return
        }

        openShortcut(shortcut)
      }}
      onContextMenu={onContextMenu}
      onPointerDown={(event) => {
        if (isHomeEditing) {
          event.preventDefault()
          event.stopPropagation()
          return
        }

        dragBindings.onPointerDown(event)
      }}
      ref={dragBindings.ref}
      transition={{
        layout: {
          duration: 0.22,
          ease: [0.22, 1, 0.36, 1],
        },
      }}
      type="button"
    >
      {isHomeEditing ? (
        <span
          aria-label={`移除${shortcut.title}`}
          className="absolute right-1 top-0 z-20 flex size-5 items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-black/25 transition-transform hover:scale-110"
          onClick={(event) => {
            event.preventDefault()
            event.stopPropagation()
            onRemove()
          }}
          onContextMenu={(event) => {
            event.preventDefault()
            event.stopPropagation()
          }}
          onPointerDown={(event) => {
            event.preventDefault()
            event.stopPropagation()
          }}
          role="button"
          tabIndex={0}
        >
          <span className="i-lucide-x text-sm" />
        </span>
      ) : null}
      <span
        className={cn(
          'flex size-14 items-center justify-center overflow-hidden',
          shortcut.icon.shadow !== false && 'shadow-lg shadow-black/20',
        )}
        style={{
          borderRadius: iconRadius,
          background: shortcut.icon.background,
          color: shortcut.icon.color,
          opacity: iconStyle.opacity / 100,
          padding: iconPadding,
        }}
      >
        <span
          className="flex size-full items-center justify-center overflow-hidden"
          style={{ borderRadius: innerRadius }}
        >
          <DesktopIconGlyph
            className={isImageIconConfig(shortcut.icon) ? 'size-full' : 'size-[72%]'}
            icon={shortcut.icon}
            title={shortcut.title}
          />
        </span>
      </span>
      <span className="w-full truncate text-center text-xs font-medium text-foreground">
        {shortcut.title}
      </span>
    </motion.button>
  )
}

type FolderDragOverlayProps = {
  /** 文件夹排序拖拽状态。 */
  dragState: FolderDragSortState
  /** 图标全局外观配置。 */
  iconStyle: DesktopIconStyleConfig
}

const FolderDragOverlay = ({ dragState, iconStyle }: FolderDragOverlayProps) => {
  if (!dragState.overlay) return null

  const { overlay } = dragState
  const iconSize = 56
  const iconRadius = getVisualRadius(
    { width: iconSize, height: iconSize },
    resolveItemRadiusRatio(overlay.shortcut.appearance, iconStyle.radiusRatio),
  )
  const iconPadding = iconSize * getFolderShortcutPaddingRatio(
    overlay.shortcut.icon,
  )
  const innerRadius = `${getFolderShortcutInnerRadiusRatio(overlay.shortcut.icon) * 100}%`

  return (
    <div
      className="pointer-events-none fixed left-0 top-0 z-[70] flex flex-col items-center gap-2 rounded-md p-2 text-white"
      style={{
        width: overlay.width,
        height: overlay.height,
        transform: `translate3d(${overlay.x}px, ${overlay.y}px, 0)`,
      }}
    >
      <span
        className={cn(
          'flex size-14 items-center justify-center overflow-hidden',
          overlay.shortcut.icon.shadow !== false && 'shadow-2xl shadow-black/30',
        )}
        style={{
          borderRadius: iconRadius,
          background: overlay.shortcut.icon.background,
          color: overlay.shortcut.icon.color,
          opacity: iconStyle.opacity / 100,
          padding: iconPadding,
        }}
      >
        <span
          className="flex size-full items-center justify-center overflow-hidden"
          style={{
            borderRadius: innerRadius,
          }}
        >
          <DesktopIconGlyph
            className={isImageIconConfig(overlay.shortcut.icon) ? 'size-full' : 'size-[72%]'}
            icon={overlay.shortcut.icon}
            title={overlay.shortcut.title}
          />
        </span>
      </span>
      <span className="w-full truncate text-center text-xs font-medium text-white/88 drop-shadow-[0_1px_6px_rgba(0,0,0,0.8)]">
        {overlay.shortcut.title}
      </span>
    </div>
  )
}

/** 文件夹展开弹窗，负责展示内容并处理文件夹内排序。 */
export const FolderExpandedModal = ({
  startFolderDesktopDrag,
  onEditShortcut,
}: FolderExpandedModalProps) => {
  const activeFolderId = useDesktopInteractionStore((state) => state.activeFolderId)
  const closeFolder = useDesktopInteractionStore((state) => state.closeFolder)
  const enterHomeEditMode = useDesktopInteractionStore((state) => state.enterHomeEditMode)
  const isHomeEditing = useDesktopInteractionStore((state) => state.isHomeEditing)
  const profile = useDesktopProfileStore((state) => state.profile)
  const reorderFolderChildren = useDesktopProfileStore(
    (state) => state.reorderFolderChildren,
  )
  const removeShortcutFromFolder = useDesktopProfileStore(
    (state) => state.removeShortcutFromFolder,
  )
  const renameFolder = useDesktopProfileStore((state) => state.renameFolder)
  const [localSnapshot, setLocalSnapshot] = useState<FolderSnapshot | null>(null)
  const [contextMenu, setContextMenu] = useState<DesktopContextMenuState | null>(null)

  const folderSnapshot = useMemo<FolderSnapshot | null>(() => {
    if (!activeFolderId) return null

    for (const panel of profile.panels) {
      const folder = panel.items.find(
        (item): item is FolderItem => item.id === activeFolderId && item.type === 'folder',
      )
      if (folder) return { panelId: panel.id, folder }
    }

    return null
  }, [activeFolderId, profile.panels])

  useEffect(() => {
    if (!folderSnapshot) return
    setLocalSnapshot(folderSnapshot)
  }, [folderSnapshot])

  const snapshot = folderSnapshot ?? localSnapshot
  const isOpen = !!activeFolderId && !!folderSnapshot
  const handleStartFolderDesktopDrag = useCallback(
    (params: StartFolderDesktopDragParams) => {
      const success = startFolderDesktopDrag(params)
      if (success) {
        closeFolder()
      }

      return success
    },
    [closeFolder, startFolderDesktopDrag],
  )
  const folderDragSort = useFolderDragSort({
    panelId: snapshot?.panelId ?? '',
    folderId: snapshot?.folder.id ?? '',
    shortcuts: snapshot?.folder.children ?? [],
    reorderFolderChildren,
    startFolderDesktopDrag: handleStartFolderDesktopDrag,
  })

  const closeContextMenu = useCallback(() => {
    setContextMenu(null)
  }, [])

  const createSeparatorItem = (key: string): DesktopContextMenuItem => ({
    key,
    label: '',
  })

  const handleRemoveShortcut = useCallback(
    (shortcutId: string) => {
      if (!snapshot) return
      const shouldCloseFolder = snapshot.folder.children.length <= 2
      const success = removeShortcutFromFolder(
        snapshot.panelId,
        snapshot.folder.id,
        shortcutId,
      )

      if (success && shouldCloseFolder) {
        closeFolder()
      }
    },
    [closeFolder, removeShortcutFromFolder, snapshot],
  )

  const handleRenameFolder = useCallback(
    (title: string) => snapshot
      ? renameFolder(snapshot.panelId, snapshot.folder.id, title)
      : false,
    [renameFolder, snapshot],
  )

  const handleShortcutContextMenu = useCallback(
    (event: ReactMouseEvent<HTMLButtonElement>, shortcut: ShortcutItem) => {
      event.preventDefault()
      event.stopPropagation()
      if (!snapshot || folderDragSort.dragState.isDragging || isHomeEditing) return

      setContextMenu({
        x: event.clientX,
        y: event.clientY,
        items: [
          {
            key: 'open-new-tab',
            label: '新标签页打开',
            icon: 'i-mdi-open-in-new',
            onSelect: () => openShortcut(shortcut, 'new-tab'),
          },
          {
            key: 'edit-shortcut',
            label: '编辑图标',
            icon: 'i-mdi-pencil-outline',
            onSelect: () =>
              onEditShortcut(snapshot.panelId, snapshot.folder.id, shortcut.id),
          },
          {
            key: 'edit-home',
            label: '编辑主页',
            icon: 'i-mdi-home-edit-outline',
            onSelect: enterHomeEditMode,
          },
          createSeparatorItem('separator-folder-shortcut'),
          {
            key: 'remove-shortcut',
            label: '移除',
            icon: 'i-mdi-trash-can-outline',
            danger: true,
            onSelect: () => handleRemoveShortcut(shortcut.id),
          },
        ],
      })
    },
    [
      enterHomeEditMode,
      folderDragSort.dragState.isDragging,
      handleRemoveShortcut,
      isHomeEditing,
      onEditShortcut,
      snapshot,
    ],
  )

  if (!snapshot) return null

  return (
    <>
      <AppModal
        afterClose={() => setLocalSnapshot(null)}
        childrenClassName="px-5 pb-5"
        className="w-[min(92vw,560px)] border-border/70 bg-popover/80 shadow-2xl shadow-black/15 backdrop-blur-2xl supports-[backdrop-filter]:bg-popover/72"
        clickMaskToClose={!folderDragSort.isModalCloseLocked}
        onClose={closeFolder}
        open={isOpen}
        title={
          <EditableFolderTitle
            onRename={handleRenameFolder}
            title={snapshot.folder.title}
          />
        }
      >
        <div
          className={cn(
            'grid max-h-[min(520px,calc(100vh-190px))] grid-cols-4 gap-3 overflow-y-auto pt-1 sm:grid-cols-5',
            folderDragSort.dragState.isDragging && 'cursor-grabbing',
          )}
          ref={folderDragSort.sortAreaRef}
        >
          {folderDragSort.previewShortcuts.map((shortcut, index) => (
            <FolderShortcutButton
              dragBindings={folderDragSort.bindShortcut(shortcut, index)}
              iconStyle={profile.iconStyle}
              isHomeEditing={isHomeEditing}
              isDraggingSource={
                folderDragSort.dragState.draggingShortcutId === shortcut.id
              }
              key={shortcut.id}
              onContextMenu={(event) => handleShortcutContextMenu(event, shortcut)}
              onRemove={() => handleRemoveShortcut(shortcut.id)}
              shortcut={shortcut}
              shouldSuppressClick={folderDragSort.shouldSuppressShortcutClick}
            />
          ))}
        </div>
        {snapshot.folder.children.length === 0 ? (
          <div className="flex h-36 items-center justify-center text-sm text-muted-foreground">
            文件夹为空
          </div>
        ) : null}
      </AppModal>
      <FolderDragOverlay
        dragState={folderDragSort.dragState}
        iconStyle={profile.iconStyle}
      />
      <DesktopContextMenu
        menu={contextMenu}
        onClose={closeContextMenu}
      />
    </>
  )
}
