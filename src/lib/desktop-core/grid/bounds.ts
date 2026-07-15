import type { DesktopGridConfig, DesktopPosition } from '@/types/desktop'

/** 判断位置是否完全处于网格范围内。 */
export const isWithinGridBounds = (
  position: DesktopPosition,
  grid: DesktopGridConfig,
) =>
  position.x >= 0 &&
  position.y >= 0 &&
  position.x + position.spanX <= grid.column &&
  position.y + position.spanY <= grid.row
