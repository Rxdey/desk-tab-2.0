import type { CSSProperties, ReactElement } from 'react'

import type { DesktopIconStyleConfig, ShortcutItem } from '@/types/desktop'

import { MoreFolderCell, ShortcutPreviewIcon } from './PreviewCells'
import {
  ACTION_FOLDER_SLOT_COUNT,
  getActionFolderSlots,
  type ActionFolderPreviewVariant,
} from './layout'

type ActionFolderPreviewProps = {
  /** 文件夹子项。 */
  shortcuts: ShortcutItem[]
  /** 特殊尺寸布局方向。 */
  variant: ActionFolderPreviewVariant
  /** 预览槽位尺寸。 */
  slotSize: number
  /** 图标全局外观配置。 */
  iconStyle?: DesktopIconStyleConfig
  /** 是否禁用内部交互。 */
  disabled: boolean
  /** 打开文件夹。 */
  onOpenFolder?: () => void
}

/** 1x2/2x1 半展开文件夹，内部快捷方式可直接操作。 */
export const ActionFolderPreview = ({
  shortcuts,
  variant,
  slotSize,
  iconStyle,
  disabled,
  onOpenFolder,
}: ActionFolderPreviewProps) => {
  const { hasMore, visibleItems, moreItems } = getActionFolderSlots(
    shortcuts,
    ACTION_FOLDER_SLOT_COUNT,
  )
  const slotNodes: ReactElement[] = visibleItems.map((shortcut) => (
    <ShortcutPreviewIcon
      compact
      disabled={disabled}
      iconStyle={iconStyle}
      interactive
      key={shortcut.id}
      shortcut={shortcut}
    />
  ))

  if (hasMore) {
    slotNodes.push(
      <MoreFolderCell
        disabled={disabled}
        iconStyle={iconStyle}
        key="folder-more"
        onOpenFolder={onOpenFolder}
        shortcuts={moreItems.slice(0, 9)}
        variant={variant}
      />,
    )
  }

  return (
    <span
      className={variant === 'row'
        ? 'flex size-full items-center justify-evenly'
        : 'flex size-full flex-col items-center justify-evenly'}
      style={{ '--folder-preview-icon-size': '100%' } as CSSProperties}
    >
      {Array.from({ length: ACTION_FOLDER_SLOT_COUNT }, (_, index) => {
        const node = slotNodes[index]

        return (
          <span
            className="flex shrink-0 items-center justify-center"
            key={node?.key ?? `folder-action-empty-${index}`}
            style={{ height: slotSize, width: slotSize }}
          >
            {node}
          </span>
        )
      })}
    </span>
  )
}
