import type { DesktopGridConfig, DesktopPosition } from '@/types/desktop'

/** 项目完整位于当前用户配置网格内时才可见。 */
export const isPositionVisible = (
  position: DesktopPosition,
  grid: DesktopGridConfig,
) =>
  position.x >= 0 &&
  position.y >= 0 &&
  position.spanX > 0 &&
  position.spanY > 0 &&
  position.x + position.spanX <= grid.column &&
  position.y + position.spanY <= grid.row

export const getVisiblePositionMap = (
  positions: Record<string, DesktopPosition>,
  grid: DesktopGridConfig,
) => Object.fromEntries(
  Object.entries(positions).filter(([, position]) => isPositionVisible(position, grid)),
)

export const getHiddenPositionIds = (
  positions: Record<string, DesktopPosition>,
  grid: DesktopGridConfig,
) => Object.entries(positions)
  .filter(([, position]) => !isPositionVisible(position, grid))
  .map(([itemId]) => itemId)
