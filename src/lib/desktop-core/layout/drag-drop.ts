import type { DesktopGridConfig, DesktopPosition } from '@/types/desktop'

import type { CoreResult } from '../types'
import { placeItem } from './place'
import type { PushVector } from './push'
import {
  calculateAnchoredSwapLayoutPlan,
  calculateDragReorderLayoutPlan,
  calculateSwapLayoutPlan,
} from './reorder'
import type { DesktopLayoutPlan } from './types'

export type CalculateDragDropPlanParams = {
  /** 目标面板 ID。 */
  panelId: string
  /** 当前网格配置。 */
  grid: DesktopGridConfig
  /** 目标面板位置表。 */
  positions: Record<string, DesktopPosition>
  /** source 项目 ID。 */
  sourceId: string
  /** source 原始 footprint。 */
  sourcePosition: DesktopPosition
  /** source 当前投影 footprint。 */
  targetPosition: DesktopPosition
  /** 当前主命中目标项目 ID。 */
  targetItemId?: string | null
  /** 是否优先尝试两个项目原始位置互换。 */
  preferDirectSwap?: boolean
  /** 是否允许生成交换计划。 */
  allowSwap?: boolean
  /** 允许被重排移动的项目 ID。 */
  movableItemIds: string[]
  /** 重排方向偏好。 */
  preferredVector?: PushVector
}

/** 计算桌面拖拽落位计划：空格直接落位，命中项目则先交换再重排。 */
export const calculateDragDropPlan = ({
  panelId,
  grid,
  positions,
  sourceId,
  sourcePosition,
  targetPosition,
  targetItemId,
  preferDirectSwap = false,
  allowSwap = true,
  movableItemIds,
  preferredVector,
}: CalculateDragDropPlanParams): CoreResult<DesktopLayoutPlan> => {
  const placeResult = placeItem(targetPosition, positions, grid)
  if (placeResult.success) {
    return {
      success: true,
      data: {
        kind: 'move',
        panelId,
        sourceItemId: sourceId,
        sourceNextPosition: targetPosition,
        moves: {},
      },
    }
  }

  if (targetItemId && allowSwap) {
    const directSwapResult = preferDirectSwap
      ? calculateSwapLayoutPlan({
          panelId,
          grid,
          positions,
          sourceId,
          targetId: targetItemId,
        })
      : null
    if (directSwapResult?.success) return directSwapResult

    const anchoredSwapResult = calculateAnchoredSwapLayoutPlan({
      panelId,
      grid,
      positions,
      sourceId,
      targetId: targetItemId,
      sourceNextPosition: targetPosition,
    })
    if (anchoredSwapResult.success) return anchoredSwapResult
  }

  return calculateDragReorderLayoutPlan({
    panelId,
    grid,
    positions,
    sourceId,
    sourcePosition,
    targetPosition,
    movableItemIds,
    preferredVector,
  })
}
