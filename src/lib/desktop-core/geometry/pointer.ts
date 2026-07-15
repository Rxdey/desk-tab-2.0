import type { DesktopGridConfig } from '@/types/desktop'

import type { GridPoint, PixelPoint } from '../types'
import type { DesktopGridMetrics } from './types'

/** 将指针坐标转换为逻辑网格坐标。 */
export const pointerToGrid = (
  point: PixelPoint,
  gridRect: { left: number; top: number },
  metrics: DesktopGridMetrics,
  grid: DesktopGridConfig,
): GridPoint | null => {
  const relativeX = point.x - gridRect.left
  const relativeY = point.y - gridRect.top

  if (
    relativeX < 0 ||
    relativeY < 0 ||
    relativeX >= metrics.gridWidth ||
    relativeY >= metrics.gridHeight
  ) {
    return null
  }

  const x = Math.floor(relativeX / metrics.cellPitchX)
  const y = Math.floor(relativeY / metrics.cellPitchY)
  return x >= 0 && y >= 0 && x < grid.column && y < grid.row
    ? { x, y }
    : null
}
