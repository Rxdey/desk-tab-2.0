import type { DesktopPosition } from '@/types/desktop'

import { getCollidedItemIds, type OccupancyMap } from '../grid/occupancy'

export type DragFootprintTarget = {
  /** 被投影 footprint 命中的项目 ID。 */
  itemId: string
  /** 被命中项目的位置。 */
  position: DesktopPosition
  /** 与 source 投影重叠的网格面积。 */
  overlapArea: number
  /** 是否是鼠标当前所在 cell 对应的项目。 */
  isPointerCellTarget: boolean
  /** source 投影中心到目标中心的曼哈顿距离。 */
  centerDistance: number
}

export type ResolveDragFootprintTargetParams = {
  /** 当前面板位置映射。 */
  positions: Record<string, DesktopPosition>
  /** 正在拖拽的项目 ID。 */
  sourceId: string
  /** source 当前完整 footprint 投影。 */
  projection: DesktopPosition
  /** 鼠标所在 cell 当前占用的项目 ID。 */
  pointerCellItemId?: string | null
  /** 禁止作为目标的项目 ID，例如文件夹拖出时的来源文件夹。 */
  blockedTargetIds?: string[]
  /** 已缓存的网格占用表，用于避免 Pointer Move 全表扫描。 */
  occupancyMap?: OccupancyMap
}

export type DragFootprintResolveResult = {
  /** 当前投影覆盖到的项目 ID。 */
  collidedItemIds: string[]
  /** 最稳定的主交互目标。 */
  primaryTarget: DragFootprintTarget | null
}

const getOverlapArea = (a: DesktopPosition, b: DesktopPosition) => {
  const left = Math.max(a.x, b.x)
  const right = Math.min(a.x + a.spanX, b.x + b.spanX)
  const top = Math.max(a.y, b.y)
  const bottom = Math.min(a.y + a.spanY, b.y + b.spanY)

  return Math.max(0, right - left) * Math.max(0, bottom - top)
}

const getCenterDistance = (a: DesktopPosition, b: DesktopPosition) => {
  const ax = a.x + a.spanX / 2
  const ay = a.y + a.spanY / 2
  const bx = b.x + b.spanX / 2
  const by = b.y + b.spanY / 2

  return Math.abs(ax - bx) + Math.abs(ay - by)
}

/** 根据完整 footprint 投影解析拖拽主目标，避免多尺寸图标只靠鼠标点命中。 */
export const resolveDragFootprintTarget = ({
  positions,
  sourceId,
  projection,
  pointerCellItemId,
  blockedTargetIds = [],
  occupancyMap,
}: ResolveDragFootprintTargetParams): DragFootprintResolveResult => {
  const blockedIdSet = new Set([sourceId, ...blockedTargetIds])
  const collidedItemIds = occupancyMap
    ? getCollidedItemIds(projection, occupancyMap, sourceId)
        .filter((itemId) => !blockedIdSet.has(itemId))
    : Object.entries(positions)
        .filter(([itemId, position]) =>
          !blockedIdSet.has(itemId) && getOverlapArea(projection, position) > 0)
        .map(([itemId]) => itemId)
  const candidateIdSet = new Set<string>()

  collidedItemIds.forEach((itemId) => candidateIdSet.add(itemId))

  if (pointerCellItemId && !blockedIdSet.has(pointerCellItemId)) {
    candidateIdSet.add(pointerCellItemId)
  }

  const candidates = Array.from(candidateIdSet)
    .map((itemId) => {
      const position = positions[itemId]
      if (!position) return null

      return {
        itemId,
        position,
        overlapArea: getOverlapArea(projection, position),
        isPointerCellTarget: pointerCellItemId === itemId,
        centerDistance: getCenterDistance(projection, position),
      }
    })
    .filter((item): item is DragFootprintTarget => !!item)

  const [primaryTarget = null] = candidates.sort((a, b) => {
    const overlapDiff = b.overlapArea - a.overlapArea
    if (overlapDiff !== 0) return overlapDiff

    const pointerDiff = Number(b.isPointerCellTarget) - Number(a.isPointerCellTarget)
    if (pointerDiff !== 0) return pointerDiff

    const distanceDiff = a.centerDistance - b.centerDistance
    if (distanceDiff !== 0) return distanceDiff

    return a.position.y - b.position.y || a.position.x - b.position.x
  })

  return {
    collidedItemIds,
    primaryTarget,
  }
}
