import type { DesktopGridConfig, DesktopPosition } from '@/types/desktop'

import { isWithinGridBounds } from '../grid/bounds'
import { createOccupancyMap, getCollidedItemIds } from '../grid/occupancy'
import {
  getPositionCenter,
  hasPositionCollision,
  listCandidatePositions,
  normalizePosition,
  omitPosition,
  omitPositions,
  validatePositionMap,
} from '../grid/position-map'
import type { CoreResult } from '../types'
import type { PushVector } from './push'
import type { DesktopLayoutPlan } from './types'

export type ReorderPlan = {
  /** source 最终落入的目标位置。 */
  sourceNextPosition: DesktopPosition
  /** 被重排项目的最终位置映射。 */
  moves: Record<string, DesktopPosition>
}

export type CalculateReorderPlanParams = {
  /** 目标面板 ID，用于生成统一布局计划。 */
  panelId?: string
  /** 当前网格配置。 */
  grid: DesktopGridConfig
  /** 当前面板位置映射。 */
  positions: Record<string, DesktopPosition>
  /** 正在拖拽或调整尺寸的项目 ID。 */
  sourceId: string
  /** source 的原始位置，包含目标 footprint 尺寸。 */
  sourcePosition: DesktopPosition
  /** source 希望落入的锚点位置。 */
  targetPosition: DesktopPosition
  /** 允许被重排移动的项目 ID。 */
  movableItemIds: string[]
  /** 根据九宫格区域推导出的重排方向偏好。 */
  preferredVector?: PushVector
}

export type CalculateResizeReorderPlanParams = {
  /** 目标面板 ID，用于生成统一布局计划。 */
  panelId?: string
  /** 当前网格配置。 */
  grid: DesktopGridConfig
  /** 当前面板位置映射。 */
  positions: Record<string, DesktopPosition>
  /** 正在调整尺寸的项目 ID。 */
  sourceId: string
  /** source 的目标位置，包含新 footprint 尺寸。 */
  sourcePosition: DesktopPosition
  /** 允许被重排移动的项目 ID。 */
  movableItemIds: string[]
}

export type SwapPlan = {
  /** source 交换后的目标位置。 */
  sourceNextPosition: DesktopPosition
  /** target 交换后的目标位置。 */
  targetNextPosition: DesktopPosition
}

export type CalculateSwapPlanParams = {
  /** 目标面板 ID，用于生成统一布局计划。 */
  panelId?: string
  /** 当前网格配置。 */
  grid: DesktopGridConfig
  /** 当前面板位置映射。 */
  positions: Record<string, DesktopPosition>
  /** source 项目 ID。 */
  sourceId: string
  /** target 项目 ID。 */
  targetId: string
}

export type CalculateAnchoredSwapPlanParams = CalculateSwapPlanParams & {
  /** source 实际希望落下的 footprint 位置。 */
  sourceNextPosition: DesktopPosition
}

type SearchContext = {
  grid: DesktopGridConfig
  movableIdSet: Set<string>
  originalPositions: Record<string, DesktopPosition>
  sourceId: string
  sourceNextPosition: DesktopPosition
  preferredVector: PushVector
  attempts: number
}

const MAX_REORDER_ATTEMPTS = 2600
const MAX_CANDIDATES_PER_ITEM = 48
const MAX_RESIZE_REPACK_ATTEMPTS = 18000
const DEFAULT_VECTOR: PushVector = { x: 0, y: 0 }

/** 将目标锚点收束到网格内，保证完整 footprint 不越界。 */
export const clampPositionToGrid = (
  position: DesktopPosition,
  grid: DesktopGridConfig,
): DesktopPosition | null => {
  if (position.spanX <= 0 || position.spanY <= 0) return null
  if (position.spanX > grid.column || position.spanY > grid.row) return null

  return {
    ...position,
    x: Math.min(Math.max(position.x, 0), grid.column - position.spanX),
    y: Math.min(Math.max(position.y, 0), grid.row - position.spanY),
  }
}

const getDirectionScore = (
  candidate: DesktopPosition,
  original: DesktopPosition,
  preferredVector: PushVector,
) => {
  const dx = candidate.x - original.x
  const dy = candidate.y - original.y

  return dx * preferredVector.x + dy * preferredVector.y
}

const getCandidateScore = (
  candidate: DesktopPosition,
  original: DesktopPosition,
  sourceNextPosition: DesktopPosition,
  preferredVector: PushVector,
) => {
  const candidateCenter = getPositionCenter(candidate)
  const originalCenter = getPositionCenter(original)
  const sourceCenter = getPositionCenter(sourceNextPosition)
  const originalDistance =
    Math.abs(candidateCenter.x - originalCenter.x) +
    Math.abs(candidateCenter.y - originalCenter.y)
  const sourceDistance =
    Math.abs(candidateCenter.x - sourceCenter.x) +
    Math.abs(candidateCenter.y - sourceCenter.y)
  const directionBonus = getDirectionScore(candidate, original, preferredVector)

  return originalDistance * 100 + sourceDistance * 8 - directionBonus * 16
}

const createCandidatePositions = (
  itemId: string,
  original: DesktopPosition,
  context: SearchContext,
) => {
  const candidates: DesktopPosition[] = []
  candidates.push(...listCandidatePositions(itemId, original, context.grid))

  return candidates
    .sort((a, b) => {
      const scoreDiff =
        getCandidateScore(
          a,
          original,
          context.sourceNextPosition,
          context.preferredVector,
        ) -
        getCandidateScore(
          b,
          original,
          context.sourceNextPosition,
          context.preferredVector,
        )

      return scoreDiff || a.y - b.y || a.x - b.x
    })
    .slice(0, MAX_CANDIDATES_PER_ITEM)
}

const createAllCandidatePositions = (
  itemId: string,
  original: DesktopPosition,
  sourceNextPosition: DesktopPosition,
  grid: DesktopGridConfig,
) => {
  return listCandidatePositions(itemId, original, grid).sort((a, b) => {
    const scoreDiff =
      getCandidateScore(a, original, sourceNextPosition, DEFAULT_VECTOR) -
      getCandidateScore(b, original, sourceNextPosition, DEFAULT_VECTOR)

    return scoreDiff || a.y - b.y || a.x - b.x
  })
}

const uniqueQueue = (ids: string[]) => Array.from(new Set(ids))

const searchReorderMoves = (
  queue: string[],
  positions: Record<string, DesktopPosition>,
  moves: Record<string, DesktopPosition>,
  context: SearchContext,
): Record<string, DesktopPosition> | null => {
  context.attempts += 1
  if (context.attempts > MAX_REORDER_ATTEMPTS) return null

  const [itemId, ...restQueue] = uniqueQueue(queue)
  if (!itemId) {
    const validateResult = validatePositionMap(positions, context.grid)
    return validateResult.success ? moves : null
  }

  const original = context.originalPositions[itemId]
  if (!original || !context.movableIdSet.has(itemId)) return null

  const positionsWithoutCurrent = omitPosition(positions, itemId)
  const candidates = createCandidatePositions(itemId, original, context)

  for (const candidate of candidates) {
    const occupancyMap = createOccupancyMap(positionsWithoutCurrent)
    const collidedIds = getCollidedItemIds(candidate, occupancyMap, itemId)

    if (
      collidedIds.some(
        (collidedId) =>
          collidedId === context.sourceId || !context.movableIdSet.has(collidedId),
      )
    ) {
      continue
    }

    const nextPositions = {
      ...omitPositions(positionsWithoutCurrent, collidedIds),
      [itemId]: candidate,
    }
    const nextMoves = {
      ...moves,
      [itemId]: candidate,
    }
    const nextQueue = uniqueQueue([...restQueue, ...collidedIds])
    const result = searchReorderMoves(nextQueue, nextPositions, nextMoves, context)

    if (result) return result
  }

  return null
}

/** 计算通用矩形 footprint 重排方案，不修改真实位置。 */
export const calculateReorderPlan = ({
  grid,
  positions,
  sourceId,
  sourcePosition,
  targetPosition,
  movableItemIds,
  preferredVector = DEFAULT_VECTOR,
}: CalculateReorderPlanParams): CoreResult<ReorderPlan> => {
  const sourceNextPosition = clampPositionToGrid(
    normalizePosition(sourceId, {
      ...sourcePosition,
      x: targetPosition.x,
      y: targetPosition.y,
    }),
    grid,
  )

  if (!sourceNextPosition) {
    return { success: false, error: '目标尺寸无法放入当前桌面网格' }
  }

  const movableIdSet = new Set(movableItemIds.filter((id) => id !== sourceId))
  const positionsWithoutSource = omitPosition(positions, sourceId)
  const initialOccupancyMap = createOccupancyMap(positionsWithoutSource)
  const initialCollidedIds = getCollidedItemIds(
    sourceNextPosition,
    initialOccupancyMap,
    sourceId,
  )

  if (initialCollidedIds.some((id) => !movableIdSet.has(id))) {
    return { success: false, error: '目标区域包含不可移动项目' }
  }

  if (initialCollidedIds.length === 0) {
    return {
      success: true,
      data: {
        sourceNextPosition,
        moves: {},
      },
    }
  }

  const initialPositions = {
    ...omitPositions(positionsWithoutSource, initialCollidedIds),
    [sourceId]: sourceNextPosition,
  }
  const context: SearchContext = {
    grid,
    movableIdSet,
    originalPositions: positionsWithoutSource,
    sourceId,
    sourceNextPosition,
    preferredVector,
    attempts: 0,
  }
  const moves = searchReorderMoves(initialCollidedIds, initialPositions, {}, context)

  if (!moves) {
    return { success: false, error: '当前桌面没有可用重排空间' }
  }

  const validateResult = validatePositionMap(
    {
      ...positionsWithoutSource,
      ...moves,
      [sourceId]: sourceNextPosition,
    },
    grid,
  )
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

/** 计算拖拽重排统一布局计划，不修改真实位置。 */
export const calculateDragReorderLayoutPlan = (
  params: CalculateReorderPlanParams & { panelId: string },
): CoreResult<DesktopLayoutPlan> => {
  const result = calculateReorderPlan(params)
  if (!result.success) return result

  return {
    success: true,
    data: {
      kind: Object.keys(result.data.moves).length > 0 ? 'reorder' : 'move',
      panelId: params.panelId,
      sourceItemId: params.sourceId,
      sourceNextPosition: result.data.sourceNextPosition,
      moves: result.data.moves,
    },
  }
}

/** 计算尺寸变化后的当前页整体重排方案，用于尺寸菜单的可提交判断。 */
export const calculateResizeReorderPlan = ({
  grid,
  positions,
  sourceId,
  sourcePosition,
  movableItemIds,
}: CalculateResizeReorderPlanParams): CoreResult<ReorderPlan> => {
  const sourceNextPosition = clampPositionToGrid(
    normalizePosition(sourceId, sourcePosition),
    grid,
  )

  if (!sourceNextPosition) {
    return { success: false, error: '目标尺寸无法放入当前桌面网格' }
  }

  const movableIdSet = new Set(movableItemIds.filter((id) => id !== sourceId))
  const movableEntries = Object.entries(positions).filter(([itemId]) =>
    movableIdSet.has(itemId),
  )
  const fixedPositions = Object.fromEntries(
    Object.entries(positions).filter(
      ([itemId]) => itemId !== sourceId && !movableIdSet.has(itemId),
    ),
  )
  const basePositions = {
    ...fixedPositions,
    [sourceId]: sourceNextPosition,
  }

  if (hasPositionCollision(sourceNextPosition, fixedPositions)) {
    return { success: false, error: '目标区域包含不可移动项目' }
  }

  const blockedIdSet = new Set(
    movableEntries
      .filter(([, position]) => !isWithinGridBounds(position, grid) || hasPositionCollision(position, basePositions))
      .map(([itemId]) => itemId),
  )
  const itemsToPlace = movableEntries
    .map(([itemId, position]) => ({ itemId, position }))
    .sort((a, b) => {
      const blockedDiff = Number(blockedIdSet.has(b.itemId)) - Number(blockedIdSet.has(a.itemId))
      const areaDiff =
        b.position.spanX * b.position.spanY - a.position.spanX * a.position.spanY

      return blockedDiff || areaDiff || a.position.y - b.position.y || a.position.x - b.position.x
    })
  let attempts = 0

  const search = (
    index: number,
    placedPositions: Record<string, DesktopPosition>,
  ): Record<string, DesktopPosition> | null => {
    attempts += 1
    if (attempts > MAX_RESIZE_REPACK_ATTEMPTS) return null

    const item = itemsToPlace[index]
    if (!item) return placedPositions

    const candidates = createAllCandidatePositions(
      item.itemId,
      item.position,
      sourceNextPosition,
      grid,
    )

    for (const candidate of candidates) {
      if (hasPositionCollision(candidate, placedPositions)) continue

      const result = search(index + 1, {
        ...placedPositions,
        [item.itemId]: candidate,
      })

      if (result) return result
    }

    return null
  }

  const result = search(0, basePositions)
  if (!result) {
    return { success: false, error: '当前桌面没有可用重排空间' }
  }

  const validateResult = validatePositionMap(result, grid)
  if (!validateResult.success) {
    return { success: false, error: validateResult.error }
  }

  const moves = Object.fromEntries(
    movableEntries
      .map(([itemId, originalPosition]) => [itemId, result[itemId], originalPosition] as const)
      .filter(([, nextPosition, originalPosition]) => {
        if (!nextPosition) return false
        return (
          nextPosition.x !== originalPosition.x ||
          nextPosition.y !== originalPosition.y ||
          nextPosition.spanX !== originalPosition.spanX ||
          nextPosition.spanY !== originalPosition.spanY
        )
      })
      .map(([itemId, nextPosition]) => [itemId, nextPosition]),
  )

  return {
    success: true,
    data: {
      sourceNextPosition,
      moves,
    },
  }
}

/** 计算快捷方式尺寸变化统一布局计划，不修改真实位置。 */
export const calculateResizeShortcutPlan = (
  params: CalculateResizeReorderPlanParams & { panelId: string },
): CoreResult<DesktopLayoutPlan> => {
  const result = calculateResizeReorderPlan(params)
  if (!result.success) return result

  return {
    success: true,
    data: {
      kind: 'resize',
      panelId: params.panelId,
      sourceItemId: params.sourceId,
      sourceNextPosition: result.data.sourceNextPosition,
      moves: result.data.moves,
    },
  }
}

/** 计算两个桌面项目是否可以直接互换 footprint。 */
export const calculateSwapPlan = ({
  grid,
  positions,
  sourceId,
  targetId,
}: CalculateSwapPlanParams): CoreResult<SwapPlan> => {
  if (sourceId === targetId) {
    return { success: false, error: '不能和自身交换' }
  }

  const sourcePosition = positions[sourceId]
  const targetPosition = positions[targetId]
  if (!sourcePosition || !targetPosition) {
    return { success: false, error: '交换项目位置不存在' }
  }

  const sourceNextPosition = normalizePosition(sourceId, {
    ...sourcePosition,
    x: targetPosition.x,
    y: targetPosition.y,
  })
  const targetNextPosition = normalizePosition(targetId, {
    ...targetPosition,
    x: sourcePosition.x,
    y: sourcePosition.y,
  })
  const finalPositions = {
    ...positions,
    [sourceId]: sourceNextPosition,
    [targetId]: targetNextPosition,
  }
  const validateResult = validatePositionMap(finalPositions, grid)

  if (!validateResult.success) {
    return { success: false, error: validateResult.error }
  }

  return {
    success: true,
    data: {
      sourceNextPosition,
      targetNextPosition,
    },
  }
}

/** 计算直接交换统一布局计划，不修改真实位置。 */
export const calculateSwapLayoutPlan = (
  params: CalculateSwapPlanParams & { panelId: string },
): CoreResult<DesktopLayoutPlan> => {
  const result = calculateSwapPlan(params)
  if (!result.success) return result

  return {
    success: true,
    data: {
      kind: 'swap',
      panelId: params.panelId,
      sourceItemId: params.sourceId,
      targetItemId: params.targetId,
      sourceNextPosition: result.data.sourceNextPosition,
      moves: {
        [params.targetId]: result.data.targetNextPosition,
      },
    },
  }
}

/** 计算锚点交换：source 落在投影位置，被覆盖目标移动到 source 原位置。 */
export const calculateAnchoredSwapPlan = ({
  grid,
  positions,
  sourceId,
  targetId,
  sourceNextPosition,
}: CalculateAnchoredSwapPlanParams): CoreResult<SwapPlan> => {
  if (sourceId === targetId) {
    return { success: false, error: '不能和自身交换' }
  }

  const sourcePosition = positions[sourceId]
  const targetPosition = positions[targetId]
  if (!sourcePosition || !targetPosition) {
    return { success: false, error: '交换项目位置不存在' }
  }

  const normalizedSourceNextPosition = normalizePosition(sourceId, sourceNextPosition)
  const targetNextPosition = normalizePosition(targetId, {
    ...targetPosition,
    x: sourcePosition.x,
    y: sourcePosition.y,
  })
  const finalPositions = {
    ...positions,
    [sourceId]: normalizedSourceNextPosition,
    [targetId]: targetNextPosition,
  }
  const validateResult = validatePositionMap(finalPositions, grid)

  if (!validateResult.success) {
    return { success: false, error: validateResult.error }
  }

  return {
    success: true,
    data: {
      sourceNextPosition: normalizedSourceNextPosition,
      targetNextPosition,
    },
  }
}

/** 计算锚点交换统一布局计划，不修改真实位置。 */
export const calculateAnchoredSwapLayoutPlan = (
  params: CalculateAnchoredSwapPlanParams & { panelId: string },
): CoreResult<DesktopLayoutPlan> => {
  const result = calculateAnchoredSwapPlan(params)
  if (!result.success) return result

  return {
    success: true,
    data: {
      kind: 'swap',
      panelId: params.panelId,
      sourceItemId: params.sourceId,
      targetItemId: params.targetId,
      sourceNextPosition: result.data.sourceNextPosition,
      moves: {
        [params.targetId]: result.data.targetNextPosition,
      },
    },
  }
}
