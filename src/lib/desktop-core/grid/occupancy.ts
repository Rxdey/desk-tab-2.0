import type { DesktopPosition } from '@/types/desktop'

export type OccupancyMap = Map<string, string>

const getCellKey = (x: number, y: number) => `${x}:${y}`

/** 根据位置表构建占用表，用于快速判断网格碰撞。 */
export const createOccupancyMap = (
  positions: Record<string, DesktopPosition>,
): OccupancyMap => {
  const map: OccupancyMap = new Map()

  Object.values(positions).forEach((position) => {
    for (let y = position.y; y < position.y + position.spanY; y += 1) {
      for (let x = position.x; x < position.x + position.spanX; x += 1) {
        map.set(getCellKey(x, y), position.id)
      }
    }
  })

  return map
}

/** 获取指定位置覆盖到的项目 ID。 */
export const getCollidedItemIds = (
  target: DesktopPosition,
  occupancyMap: OccupancyMap,
  excludeId?: string,
) => {
  const ids = new Set<string>()

  for (let y = target.y; y < target.y + target.spanY; y += 1) {
    for (let x = target.x; x < target.x + target.spanX; x += 1) {
      const occupiedId = occupancyMap.get(getCellKey(x, y))
      if (occupiedId && occupiedId !== excludeId) {
        ids.add(occupiedId)
      }
    }
  }

  return Array.from(ids)
}
