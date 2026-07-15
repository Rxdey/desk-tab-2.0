import type { DesktopPosition, ShortcutItem } from '@/types/desktop'

export type ActionFolderPreviewVariant = 'row' | 'column'

export type FolderPreviewLayout =
  | {
      /** 可直接操作内部快捷方式的横向或纵向布局。 */
      variant: ActionFolderPreviewVariant
      /** 直接展示的槽位数量。 */
      visibleCount: number
    }
  | {
      /** 2x2 文件夹使用的九宫格布局。 */
      variant: 'grid'
      /** 网格列数。 */
      columns: number
      /** 网格行数。 */
      rows: number
      /** 直接展示的子图标数量。 */
      visibleCount: number
    }

export const ACTION_FOLDER_SLOT_COUNT = 3

export const isActionFolderPosition = (position: DesktopPosition) =>
  (position.spanX === 2 && position.spanY === 1) ||
  (position.spanX === 1 && position.spanY === 2)

export const getFolderPreviewLayout = (
  position: DesktopPosition,
): FolderPreviewLayout | null => {
  if (position.spanX === 2 && position.spanY === 1) {
    return { variant: 'row', visibleCount: ACTION_FOLDER_SLOT_COUNT }
  }
  if (position.spanX === 1 && position.spanY === 2) {
    return { variant: 'column', visibleCount: ACTION_FOLDER_SLOT_COUNT }
  }
  if (position.spanX === 2 && position.spanY === 2) {
    return { variant: 'grid', columns: 3, rows: 3, visibleCount: 8 }
  }

  return null
}

/** 半展开文件夹固定为三个槽位，有更多内容时最后一格显示九宫格入口。 */
export const getActionFolderSlots = (
  shortcuts: ShortcutItem[],
  visibleCount: number,
) => {
  const hasMore = shortcuts.length > visibleCount
  const shortcutCount = hasMore
    ? visibleCount - 1
    : Math.min(shortcuts.length, visibleCount)

  return {
    hasMore,
    visibleItems: shortcuts.slice(0, shortcutCount),
    moreItems: shortcuts.slice(shortcutCount),
  }
}
