import type { DesktopGridConfig, DesktopPosition } from '@/types/desktop'

import { isWithinGridBounds } from '../grid/bounds'
import {
  createOccupancyMap,
  getCollidedItemIds,
  type OccupancyMap,
} from '../grid/occupancy'
import type { CoreResult } from '../types'

/** 使用已缓存占用表校验目标位置，供高频拖拽投影复用。 */
export const canPlaceItem = (
  target: DesktopPosition,
  occupancyMap: OccupancyMap,
  grid: DesktopGridConfig,
): CoreResult<true> => {
  if (!isWithinGridBounds(target, grid)) {
    return { success: false, error: '目标位置超出桌面网格范围' }
  }

  const collidedIds = getCollidedItemIds(target, occupancyMap, target.id)
  return collidedIds.length > 0
    ? { success: false, error: '目标位置已被占用' }
    : { success: true, data: true }
}

/** 尝试直接放置项目，不做排挤。 */
export const placeItem = (
  target: DesktopPosition,
  positions: Record<string, DesktopPosition>,
  grid: DesktopGridConfig,
): CoreResult<Record<string, DesktopPosition>> => {
  const occupancyMap = createOccupancyMap(positions)
  const validationResult = canPlaceItem(target, occupancyMap, grid)
  if (!validationResult.success) return validationResult

  return {
    success: true,
    data: {
      ...positions,
      [target.id]: target,
    },
  }
}

/** 按从上到下、从左到右的顺序查找指定尺寸的首个可用位置。 */
export const findFirstAvailablePosition = (
  itemId: string,
  spanX: number,
  spanY: number,
  positions: Record<string, DesktopPosition>,
  grid: DesktopGridConfig,
) => {
  for (let y = 0; y <= grid.row - spanY; y += 1) {
    for (let x = 0; x <= grid.column - spanX; x += 1) {
      const candidate: DesktopPosition = {
        id: itemId,
        x,
        y,
        spanX,
        spanY,
      }
      const result = placeItem(candidate, positions, grid)
      if (result.success) return result.data[itemId]
    }
  }
  return null
}

/** 查找 1×1 快捷方式的首个可用位置。 */
export const findFirstAvailableShortcutPosition = (
  shortcutId: string,
  positions: Record<string, DesktopPosition>,
  grid: DesktopGridConfig,
) => findFirstAvailablePosition(shortcutId, 1, 1, positions, grid)
