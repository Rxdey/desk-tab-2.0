import type { DesktopItem, DesktopPosition, ShortcutItem } from '@/types/desktop'

import type { GridPoint, PixelPoint } from '../types'

/** 拖拽意图。 */
export type DragIntent = 'idle' | 'place' | 'swap' | 'push' | 'merge'

/** 拖拽来源。 */
export type DragOrigin =
  | {
      type: 'desktop'
      panelId: string
      itemId: string
      originPosition: DesktopPosition
    }
  | {
      type: 'folder'
      panelId: string
      folderId: string
      shortcutId: string
      fromIndex: number
      itemSnapshot: ShortcutItem
    }

/** 当前拖拽所在的可投放区域。 */
export type DragSurface = 'desktop-grid' | 'folder-list'

/** 一次桌面拖拽会话的快照。 */
export type DragSession = {
  /** 被拖拽项目。 */
  item: DesktopItem
  /** 拖拽来源，用于提交阶段分流。 */
  origin: DragOrigin
  /** 当前拖拽所在区域。 */
  surface: DragSurface
  /** 拖拽开始时的位置。 */
  originPosition: DesktopPosition
  /** 当前指针像素坐标。 */
  pointer: PixelPoint
  /** 当前目标网格。 */
  targetGrid: GridPoint | null
  /** 当前交互意图。 */
  intent: DragIntent
}
