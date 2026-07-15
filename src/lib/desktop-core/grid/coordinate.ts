import type { DesktopGridConfig } from '@/types/desktop'

import type { GridPoint, PixelPoint } from '../types'

export type GridMetrics = {
  /** 桌面容器左上角 X 坐标。 */
  left: number
  /** 桌面容器左上角 Y 坐标。 */
  top: number
  /** 单元格宽度。 */
  cellWidth: number
  /** 单元格高度。 */
  cellHeight: number
}

/** 将指针像素坐标转换成逻辑网格坐标。 */
export const pixelToGridPoint = (
  point: PixelPoint,
  metrics: GridMetrics,
  grid: DesktopGridConfig,
): GridPoint => {
  const x = Math.floor((point.x - metrics.left) / metrics.cellWidth)
  const y = Math.floor((point.y - metrics.top) / metrics.cellHeight)

  return {
    x: Math.min(Math.max(x, 0), grid.column - 1),
    y: Math.min(Math.max(y, 0), grid.row - 1),
  }
}
