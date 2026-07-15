import type { DesktopGridConfig, DesktopPosition } from '@/types/desktop'

import { createOccupancyMap } from '../grid/occupancy'
import { validatePositionMap } from '../grid/position-map'
import type { CoreResult, GridPoint } from '../types'

export type PushVector = {
  /** 横向排挤偏好，-1 向左，1 向右。 */
  x: -1 | 0 | 1
  /** 纵向排挤偏好，-1 向上，1 向下。 */
  y: -1 | 0 | 1
}

export type PushPlan = {
  /** source 最终落入的目标位置。 */
  sourceNextPosition: DesktopPosition
  /** 被排挤项目的最终位置映射。 */
  moves: Record<string, DesktopPosition>
}

export type CalculatePushPlanParams = {
  /** 当前网格配置。 */
  grid: DesktopGridConfig
  /** 当前面板位置映射。 */
  positions: Record<string, DesktopPosition>
  /** 正在拖拽的项目 ID。 */
  sourceId: string
  /** 正在拖拽的项目原始位置。 */
  sourcePosition: DesktopPosition
  /** 当前悬停目标项目 ID。 */
  targetId: string
  /** 当前悬停目标项目位置。 */
  targetPosition: DesktopPosition
  /** 允许被排挤的项目 ID。 */
  movableItemIds: string[]
  /** 根据九宫格区域推导出的排挤方向偏好。 */
  preferredVector: PushVector
}

type SearchNode = GridPoint & {
  /** 从目标格到当前格的加权成本。 */
  cost: number
}

const DIRECTIONS: PushVector[] = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: 1 },
  { x: 0, y: -1 },
]

const getCellKey = (point: GridPoint) => `${point.x}:${point.y}`

const isSingleCellPosition = (
  position: DesktopPosition | undefined,
): position is DesktopPosition =>
  !!position && position.spanX === 1 && position.spanY === 1

const omitPosition = (
  positions: Record<string, DesktopPosition>,
  itemId: string,
) =>
  Object.fromEntries(
    Object.entries(positions).filter(([id]) => id !== itemId),
  )

const isInsideGrid = (point: GridPoint, grid: DesktopGridConfig) =>
  point.x >= 0 && point.y >= 0 && point.x < grid.column && point.y < grid.row

const getStepCost = (direction: PushVector, preferredVector: PushVector) => {
  const dot = direction.x * preferredVector.x + direction.y * preferredVector.y

  if (dot > 0) return 10
  if (dot === 0) return 14
  return 22
}

const compareNode = (a: SearchNode, b: SearchNode) =>
  a.cost === b.cost ? a.y - b.y || a.x - b.x : a.cost - b.cost

const buildFinalPositions = (
  positions: Record<string, DesktopPosition>,
  sourceId: string,
  sourceNextPosition: DesktopPosition,
  moves: Record<string, DesktopPosition>,
) => ({
  ...positions,
  ...moves,
  [sourceId]: sourceNextPosition,
})

const createPath = (
  targetPoint: GridPoint,
  endKey: string,
  previousMap: Map<string, string>,
) => {
  const path: GridPoint[] = []
  let currentKey: string | undefined = endKey

  while (currentKey) {
    const [x = '0', y = '0'] = currentKey.split(':')
    path.push({ x: Number(x), y: Number(y) })

    if (currentKey === getCellKey(targetPoint)) break
    currentKey = previousMap.get(currentKey)
  }

  return path.reverse()
}

/** 计算当前桌面页内的 1x1 智能排挤方案，不修改真实位置。 */
export const calculatePushPlan = ({
  grid,
  positions,
  sourceId,
  sourcePosition,
  targetId,
  targetPosition,
  movableItemIds,
  preferredVector,
}: CalculatePushPlanParams): CoreResult<PushPlan> => {
  if (
    sourceId === targetId ||
    !isSingleCellPosition(sourcePosition) ||
    !isSingleCellPosition(targetPosition)
  ) {
    return { success: false, error: '排挤仅支持不同的 1x1 项目' }
  }

  const movableIdSet = new Set(movableItemIds)
  if (!movableIdSet.has(targetId)) {
    return { success: false, error: '目标项目不允许被排挤' }
  }

  const positionsWithoutSource = omitPosition(positions, sourceId)
  const occupancyMap = createOccupancyMap(positionsWithoutSource)
  const targetPoint = { x: targetPosition.x, y: targetPosition.y }
  const targetCellKey = getCellKey(targetPoint)

  if (occupancyMap.get(targetCellKey) !== targetId) {
    return { success: false, error: '目标位置未被目标项目占用' }
  }

  const queue: SearchNode[] = [{ ...targetPoint, cost: 0 }]
  const costMap = new Map<string, number>([[targetCellKey, 0]])
  const previousMap = new Map<string, string>()
  let emptyCellKey: string | null = null

  while (queue.length > 0) {
    queue.sort(compareNode)
    const current = queue.shift()
    if (!current) break

    const currentKey = getCellKey(current)
    if (current.cost > (costMap.get(currentKey) ?? Number.POSITIVE_INFINITY)) {
      continue
    }

    const occupiedItemId = occupancyMap.get(currentKey)
    if (!occupiedItemId) {
      emptyCellKey = currentKey
      break
    }

    if (!movableIdSet.has(occupiedItemId)) {
      continue
    }

    DIRECTIONS.forEach((direction) => {
      const nextPoint = {
        x: current.x + direction.x,
        y: current.y + direction.y,
      }
      if (!isInsideGrid(nextPoint, grid)) return

      const nextKey = getCellKey(nextPoint)
      const nextOccupiedId = occupancyMap.get(nextKey)
      if (nextOccupiedId && !movableIdSet.has(nextOccupiedId)) return

      const nextCost = current.cost + getStepCost(direction, preferredVector)
      if (nextCost >= (costMap.get(nextKey) ?? Number.POSITIVE_INFINITY)) return

      costMap.set(nextKey, nextCost)
      previousMap.set(nextKey, currentKey)
      queue.push({ ...nextPoint, cost: nextCost })
    })
  }

  if (!emptyCellKey) {
    return { success: false, error: '当前桌面没有可用排挤空间' }
  }

  const path = createPath(targetPoint, emptyCellKey, previousMap)
  if (path.length < 2) {
    return { success: false, error: '排挤路径无效' }
  }

  const moves: Record<string, DesktopPosition> = {}

  for (let index = 0; index < path.length - 1; index += 1) {
    const currentPoint = path[index]
    const nextPoint = path[index + 1]
    if (!currentPoint || !nextPoint) {
      return { success: false, error: '排挤路径存在空节点' }
    }

    const itemId = occupancyMap.get(getCellKey(currentPoint))
    const currentPosition = itemId ? positions[itemId] : undefined
    if (!itemId || !movableIdSet.has(itemId) || !isSingleCellPosition(currentPosition)) {
      return { success: false, error: '排挤路径包含不可移动项目' }
    }

    const movablePosition = currentPosition
    moves[itemId] = {
      ...movablePosition,
      x: nextPoint.x,
      y: nextPoint.y,
    }
  }

  const sourceNextPosition = {
    ...sourcePosition,
    x: targetPosition.x,
    y: targetPosition.y,
  }
  const finalPositions = buildFinalPositions(
    positions,
    sourceId,
    sourceNextPosition,
    moves,
  )
  const validateResult = validatePositionMap(finalPositions, grid)
  if (!validateResult.success) {
    return { success: false, error: validateResult.error }
  }

  return {
    success: true,
    data: {
      sourceNextPosition,
      moves,
    },
  }
}
