import type { PixelPoint } from '../types'
import type { PixelRect } from './types'

export type HoverZone =
  | 'top'
  | 'bottom'
  | 'left'
  | 'right'
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'center'

export type HoverOffset = { x: number; y: number }

const HOVER_OFFSET = 6

export const isEdgeHoverZone = (zone: HoverZone | null | undefined) =>
  !!zone && zone !== 'center'

/** 根据指针在视觉矩形内的位置计算九宫格悬停区域。 */
export const getHoverZone = (
  point: PixelPoint,
  rect: PixelRect,
  centerRatio = 0.46,
): HoverZone | null => {
  const relativeX = (point.x - rect.left) / rect.width
  const relativeY = (point.y - rect.top) / rect.height
  if (relativeX < 0 || relativeX > 1 || relativeY < 0 || relativeY > 1) return null

  const edge = (1 - centerRatio) / 2
  const xZone = relativeX < edge ? 'left' : relativeX > 1 - edge ? 'right' : 'center'
  const yZone = relativeY < edge ? 'top' : relativeY > 1 - edge ? 'bottom' : 'center'
  if (xZone === 'center' && yZone === 'center') return 'center'
  if (xZone === 'center') return yZone
  if (yZone === 'center') return xZone
  return `${yZone}-${xZone}` as HoverZone
}

export const getHoverOffset = (zone: HoverZone | null): HoverOffset => {
  switch (zone) {
    case 'top': return { x: 0, y: HOVER_OFFSET }
    case 'bottom': return { x: 0, y: -HOVER_OFFSET }
    case 'left': return { x: HOVER_OFFSET, y: 0 }
    case 'right': return { x: -HOVER_OFFSET, y: 0 }
    case 'top-left': return { x: HOVER_OFFSET, y: HOVER_OFFSET }
    case 'top-right': return { x: -HOVER_OFFSET, y: HOVER_OFFSET }
    case 'bottom-left': return { x: HOVER_OFFSET, y: -HOVER_OFFSET }
    case 'bottom-right': return { x: -HOVER_OFFSET, y: -HOVER_OFFSET }
    default: return { x: 0, y: 0 }
  }
}
