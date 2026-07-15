import type { DesktopItem, DesktopPosition } from '@/types/desktop'

import type { PixelPoint } from '../types'
import type { DragOrigin, DragSession, DragSurface } from './types'

/** 创建拖拽会话，后续 Pointer Events 引擎会基于该对象做增量计算。 */
export const createDragSession = (
  item: DesktopItem,
  originPosition: DesktopPosition,
  pointer: PixelPoint,
  origin: DragOrigin = {
    type: 'desktop',
    panelId: '',
    itemId: item.id,
    originPosition,
  },
  surface: DragSurface = 'desktop-grid',
): DragSession => ({
  item,
  origin,
  surface,
  originPosition,
  pointer,
  targetGrid: null,
  intent: 'idle',
})
