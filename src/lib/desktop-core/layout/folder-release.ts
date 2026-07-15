import type {
  DesktopGridConfig,
  DesktopPosition,
  ShortcutItem,
} from '@/types/desktop'

import { isWithinGridBounds } from '../grid/bounds'
import { createOccupancyMap, getCollidedItemIds } from '../grid/occupancy'
import type { CoreResult } from '../types'

export type FolderReleasePlan = {
  /** 被释放的文件夹位置。 */
  folderPosition: DesktopPosition
  /** 子图标目标位置表。 */
  positions: Record<string, DesktopPosition>
  /** 子图标释放顺序。 */
  itemIds: string[]
}

type CalculateFolderReleasePlanParams = {
  /** 当前桌面网格配置。 */
  grid: DesktopGridConfig
  /** 当前面板位置表。 */
  positions: Record<string, DesktopPosition>
  /** 文件夹所在位置。 */
  folderPosition: DesktopPosition
  /** 文件夹内快捷方式。 */
  children: ShortcutItem[]
}

const createSingleCellPosition = (
  id: string,
  x: number,
  y: number,
): DesktopPosition => ({
  id,
  x,
  y,
  spanX: 1,
  spanY: 1,
})

/** 计算文件夹释放后的近邻散开位置，不修改传入数据。 */
export const calculateFolderReleasePlan = ({
  grid,
  positions,
  folderPosition,
  children,
}: CalculateFolderReleasePlanParams): CoreResult<FolderReleasePlan> => {
  if (children.length === 0) {
    return { success: false, error: '文件夹内没有可释放的图标' }
  }

  if (!isWithinGridBounds(folderPosition, grid)) {
    return { success: false, error: '文件夹位置超出桌面网格范围' }
  }

  const positionsWithoutFolder = { ...positions }
  delete positionsWithoutFolder[folderPosition.id]
  const occupancyMap = createOccupancyMap(positionsWithoutFolder)

  const availablePositions = Array.from(
    { length: grid.column * grid.row },
    (_, index) => {
      const x = index % grid.column
      const y = Math.floor(index / grid.column)
      return createSingleCellPosition('__release_candidate__', x, y)
    },
  )
    .filter((position) => {
      return getCollidedItemIds(position, occupancyMap).length === 0
    })
    .sort((left, right) => {
      const leftDistance =
        Math.abs(left.x - folderPosition.x) + Math.abs(left.y - folderPosition.y)
      const rightDistance =
        Math.abs(right.x - folderPosition.x) + Math.abs(right.y - folderPosition.y)

      if (leftDistance !== rightDistance) return leftDistance - rightDistance
      if (left.y !== right.y) return left.y - right.y
      return left.x - right.x
    })

  if (availablePositions.length < children.length) {
    return { success: false, error: '当前桌面空间不足，无法释放文件夹' }
  }

  const nextPositions = children.reduce<Record<string, DesktopPosition>>(
    (result, child, index) => {
      const target = availablePositions[index]
      if (!target) return result

      result[child.id] = {
        ...target,
        id: child.id,
      }
      return result
    },
    {},
  )

  return {
    success: true,
    data: {
      folderPosition,
      positions: nextPositions,
      itemIds: children.map((child) => child.id),
    },
  }
}
