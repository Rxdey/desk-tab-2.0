import type { CSSProperties } from 'react'

import type {
  DesktopIconStyleConfig,
  DesktopPosition,
  FolderItem,
} from '@/types/desktop'

import { ActionFolderPreview } from './ActionFolderPreview'
import {
  EmptyFolderIcon,
  MoreFolderCell,
  ShortcutPreviewIcon,
} from './PreviewCells'
import { getFolderPreviewLayout } from './layout'

type DesktopFolderPreviewProps = {
  /** 文件夹项目。 */
  folder: FolderItem
  /** 文件夹桌面位置，用于选择预览布局。 */
  position: DesktopPosition
  /** 半展开文件夹预览槽位的正方形边长。 */
  actionSlotSize: number
  /** 图标全局外观配置。 */
  iconStyle?: DesktopIconStyleConfig
  /** 打开文件夹。 */
  onOpenFolder?: () => void
  /** 是否禁用内部交互。 */
  disabled: boolean
}

/** 桌面文件夹图标预览，按 footprint 分派静态或半展开布局。 */
export const DesktopFolderPreview = ({
  folder,
  position,
  actionSlotSize,
  iconStyle,
  onOpenFolder,
  disabled,
}: DesktopFolderPreviewProps) => {
  const previewItems = folder.children.slice(0, 9)

  if (previewItems.length === 0) {
    return <EmptyFolderIcon />
  }

  const layout = getFolderPreviewLayout(position)
  if (layout?.variant === 'row' || layout?.variant === 'column') {
    return (
      <ActionFolderPreview
        disabled={disabled}
        iconStyle={iconStyle}
        onOpenFolder={onOpenFolder}
        shortcuts={folder.children}
        slotSize={actionSlotSize}
        variant={layout.variant}
      />
    )
  }

  if (layout?.variant === 'grid') {
    const slotCount = layout.columns * layout.rows
    const hasMore = folder.children.length > layout.visibleCount
    const visibleItems = folder.children.slice(
      0,
      hasMore ? layout.visibleCount : slotCount,
    )
    const moreItems = folder.children.slice(layout.visibleCount)

    return (
      <span
        className="grid size-full gap-[7%] p-[10%]"
        style={{
          '--folder-preview-icon-size': '82%',
          gridTemplateColumns: `repeat(${layout.columns}, minmax(0, 1fr))`,
          gridTemplateRows: `repeat(${layout.rows}, minmax(0, 1fr))`,
        } as CSSProperties}
      >
        {Array.from({ length: slotCount }).map((_, index) => {
          const shortcut = visibleItems[index]
          const isMoreSlot = hasMore && index === slotCount - 1

          return (
            <span
              className="flex min-h-0 min-w-0 items-center justify-center"
              key={shortcut?.id ?? (isMoreSlot ? 'folder-more' : `folder-empty-${index}`)}
            >
              {isMoreSlot ? (
                <MoreFolderCell
                  disabled={disabled}
                  iconStyle={iconStyle}
                  onOpenFolder={onOpenFolder}
                  shortcuts={moreItems.slice(0, 9)}
                  variant="grid"
                />
              ) : shortcut ? (
                <ShortcutPreviewIcon
                  compact
                  iconStyle={iconStyle}
                  shortcut={shortcut}
                />
              ) : null}
            </span>
          )
        })}
      </span>
    )
  }

  return (
    <span className="grid size-full grid-cols-3 grid-rows-3 gap-[6%] p-[14%]">
      {previewItems.map((shortcut) => (
        <ShortcutPreviewIcon
          iconStyle={iconStyle}
          key={shortcut.id}
          shortcut={shortcut}
        />
      ))}
    </span>
  )
}

export { isActionFolderPosition } from './layout'
