import type { DesktopGridConfig, DesktopPosition } from '@/types/desktop'

import type { CoreResult } from '../types'
import { createOccupancyMap, getCollidedItemIds } from './occupancy'

/** 归一化位置 ID，避免外部传入的 position.id 与真实 itemId 不一致。 */
export const normalizePosition = (
  itemId: string,
  position: DesktopPosition,
): DesktopPosition => ({
  ...position,
  id: itemId,
})

/** 从位置表中移除指定项目。 */
export const omitPosition = (
  positions: Record<string, DesktopPosition>,
  itemId: string,
) =>
  Object.fromEntries(
    Object.entries(positions).filter(([id]) => id !== itemId),
  )

/** 从位置表中批量移除指定项目。 */
export const omitPositions = (
  positions: Record<string, DesktopPosition>,
  itemIds: string[],
) => {
  const itemIdSet = new Set(itemIds)
  return Object.fromEntries(
    Object.entries(positions).filter(([id]) => !itemIdSet.has(id)),
  )
}

/** 判断指定 footprint 是否会与位置表中的其它项目碰撞。 */
export const hasPositionCollision = (
  position: DesktopPosition,
  positions: Record<string, DesktopPosition>,
) => {
  const occupancyMap = createOccupancyMap(positions)
  return getCollidedItemIds(position, occupancyMap, position.id).length > 0
}

/** 校验完整位置表结构和碰撞；越出当前可见网格的项目允许暂时隐藏。 */
export const validatePositionMap = (
  positions: Record<string, DesktopPosition>,
  _grid: DesktopGridConfig,
): CoreResult<Record<string, DesktopPosition>> => {
  const occupiedCells = new Set<string>()

  for (const position of Object.values(positions)) {
    if (
      !Number.isFinite(position.x) ||
      !Number.isFinite(position.y) ||
      !Number.isFinite(position.spanX) ||
      !Number.isFinite(position.spanY) ||
      position.x < 0 ||
      position.y < 0 ||
      position.spanX <= 0 ||
      position.spanY <= 0
    ) {
      return { success: false, error: '布局结果存在无效尺寸项目' }
    }

    for (let y = position.y; y < position.y + position.spanY; y += 1) {
      for (let x = position.x; x < position.x + position.spanX; x += 1) {
        const key = `${x}:${y}`
        if (occupiedCells.has(key)) {
          return { success: false, error: '布局结果存在碰撞项目' }
        }
        occupiedCells.add(key)
      }
    }
  }

  return { success: true, data: positions }
}

/** 列出指定 footprint 在当前网格内的全部可选锚点。 */
export const listCandidatePositions = (
  itemId: string,
  basePosition: DesktopPosition,
  grid: DesktopGridConfig,
) => {
  const candidates: DesktopPosition[] = []

  if (basePosition.spanX <= 0 || basePosition.spanY <= 0) return candidates

  for (let y = 0; y <= grid.row - basePosition.spanY; y += 1) {
    for (let x = 0; x <= grid.column - basePosition.spanX; x += 1) {
      candidates.push({
        ...basePosition,
        id: itemId,
        x,
        y,
      })
    }
  }

  return candidates
}

/** 获取 footprint 中心点，用于候选位置排序。 */
export const getPositionCenter = (position: DesktopPosition) => ({
  x: position.x + position.spanX / 2,
  y: position.y + position.spanY / 2,
})
