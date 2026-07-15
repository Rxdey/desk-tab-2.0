import type { HoverZone, PushVector } from '@/lib/desktop-core'
import type {
  DesktopItem,
  DesktopPosition,
} from '@/types/desktop'

export const createSingleCellPosition = (id: string): DesktopPosition => ({
  id,
  x: 0,
  y: 0,
  spanX: 1,
  spanY: 1,
})

export const isDraggableItem = (
  _item: DesktopItem,
  position: DesktopPosition,
) => position.spanX > 0 && position.spanY > 0

/** 判断桌面顶层项目能否作为普通移动或排挤布局的来源。 */
export const isDesktopLayoutSource = (
  item: DesktopItem | null,
  position: DesktopPosition | undefined,
) => !!item && !!position && position.spanX > 0 && position.spanY > 0

export const isPushMovableItem = (
  item: DesktopItem | null,
  position: DesktopPosition | undefined,
) =>
  !!item &&
  item.type !== 'widget' &&
  !!position &&
  position.spanX > 0 &&
  position.spanY > 0

export const getPushVectorFromZone = (zone: HoverZone): PushVector => {
  switch (zone) {
    case 'top':
      return { x: 0, y: 1 }
    case 'bottom':
      return { x: 0, y: -1 }
    case 'left':
      return { x: 1, y: 0 }
    case 'right':
      return { x: -1, y: 0 }
    case 'top-left':
      return { x: 1, y: 1 }
    case 'top-right':
      return { x: -1, y: 1 }
    case 'bottom-left':
      return { x: 1, y: -1 }
    case 'bottom-right':
      return { x: -1, y: -1 }
    case 'center':
      return { x: 0, y: 0 }
  }
}

export const getOverlapHoverZone = (
  sourcePosition: DesktopPosition,
  targetPosition: DesktopPosition,
): HoverZone => {
  const sourceCenter = {
    x: sourcePosition.x + sourcePosition.spanX / 2,
    y: sourcePosition.y + sourcePosition.spanY / 2,
  }
  const targetCenter = {
    x: targetPosition.x + targetPosition.spanX / 2,
    y: targetPosition.y + targetPosition.spanY / 2,
  }
  const dx = sourceCenter.x - targetCenter.x
  const dy = sourceCenter.y - targetCenter.y
  const threshold = 0.35
  const horizontal =
    Math.abs(dx) <= threshold ? '' : dx < 0 ? 'left' : 'right'
  const vertical =
    Math.abs(dy) <= threshold ? '' : dy < 0 ? 'top' : 'bottom'

  if (vertical && horizontal) return `${vertical}-${horizontal}` as HoverZone
  if (horizontal) return horizontal as HoverZone
  if (vertical) return vertical as HoverZone
  return 'right'
}
