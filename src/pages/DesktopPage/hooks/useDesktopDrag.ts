import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'

import {
  calculateAnchoredSwapLayoutPlan,
  calculateDragReorderLayoutPlan,
  calculateSwapLayoutPlan,
  canPlaceItem,
  clampPositionToGrid,
  createOccupancyMap,
  getDesktopItemGeometry,
  getFootprintRect,
  getHoverZone,
  getVisualRadius,
  resolveItemRadiusRatio,
  isEdgeHoverZone,
  pointerToGrid,
  resolveDragFootprintTarget,
  type HoverZone,
} from '@/lib/desktop-core'
import type { DragOrigin } from '@/lib/desktop-core'
import type { DesktopLayoutPlan } from '@/lib/desktop-core'
import type {
  DesktopGridConfig,
  DesktopIconStyleConfig,
  DesktopItem,
  DesktopPanel,
  DesktopPosition,
} from '@/types/desktop'

import type { SquareGridMetrics } from './useSquareGridMetrics'
import {
  createSingleCellPosition,
  isDesktopLayoutSource,
  getOverlapHoverZone,
  getPushVectorFromZone,
  isDraggableItem,
  isPushMovableItem,
} from './desktop-drag.utils'

const DRAG_THRESHOLD_PX = 5
const CENTER_HOVER_DELAY_MS = 320
const EDGE_LAYOUT_HOVER_DELAY_MS = 420
const MOVE_COMMIT_ANIMATION_MS = 320
const SWAP_COMMIT_ANIMATION_MS = 360
const PUSH_COMMIT_ANIMATION_MS = 380
const CLICK_SUPPRESS_AFTER_DRAG_MS = 420
export type PageSwitchDirection = 'previous' | 'next'

type DragCandidate = {
  pointerId: number
  panelId: string
  item: DesktopItem
  origin: DragOrigin
  originPosition: DesktopPosition
  gridRect: DOMRect
  itemRect: DOMRect
  startX: number
  startY: number
  offsetX: number
  offsetY: number
}

type DragOverlay = {
  item: DesktopItem
  position: DesktopPosition
  x: number
  y: number
  width: number
  height: number
}

type DropTarget = {
  panelId: string
  position: DesktopPosition
  valid: boolean
  canCommit: boolean
  radius: number
}

type HoverIntent = {
  panelId: string
  targetItemId: string
  zone: HoverZone
  isCenterHoverReady: boolean
}

type SwapPreview = {
  panelId: string
  sourceItemId: string
  targetItemId: string
  /** source 的最终落点，可能是 target 原位置，也可能是当前投影位置。 */
  sourceNextPosition: DesktopPosition
  /** target 的最终落点，通常回到 source 原位置。 */
  targetNextPosition: DesktopPosition
  /** 当前预览对应的统一布局计划。 */
  plan: DesktopLayoutPlan
  /** 触发交换的八方向悬停区域，区域变化时必须重新计时。 */
  zone: HoverZone
  isReady: boolean
}

type PushPreview = {
  panelId: string
  sourceItemId: string
  targetItemId: string
  sourceNextPosition: DesktopPosition
  moves: Record<string, DesktopPosition>
  /** 当前预览对应的统一布局计划。 */
  plan: DesktopLayoutPlan
  zone: HoverZone
  isReady: boolean
}

type LayoutCommitAnimation = {
  id: string
  panelId: string
  sourceItemId: string
  movedItemIds: string[]
  sourceOffset: {
    x: number
    y: number
  }
  movedOffsets: Record<string, { x: number; y: number }>
  durationMs: number
}

export type DesktopDragState = {
  /** 是否处于拖拽中。 */
  isDragging: boolean
  /** 正在拖拽的项目 ID。 */
  draggingItemId: string | null
  /** 拖拽浮层。 */
  overlay: DragOverlay | null
  /** 当前投影目标格。 */
  dropTarget: DropTarget | null
  /** 当前悬停目标图标的意图区域。 */
  hoverIntent: HoverIntent | null
  /** 当前交换预览，仅做视觉动画，不改变 store。 */
  swapPreview: SwapPreview | null
  /** 当前排挤预览，仅做视觉动画，不改变 store。 */
  pushPreview: PushPreview | null
  /** 布局计划提交后的短暂落位动画。 */
  layoutCommit: LayoutCommitAnimation | null
}

type UseDesktopDragParams = {
  /** 当前激活的桌面面板 ID。 */
  activePanelId: string
  /** 当前桌面网格配置。 */
  grid: DesktopGridConfig
  /** 图标全局外观配置。 */
  iconStyle: DesktopIconStyleConfig
  /** 当前面板数据。 */
  panels: DesktopPanel[]
  /** 正方形网格计算结果。 */
  metrics: SquareGridMetrics
  /** 按统一布局计划提交当前面板内的位置变化。 */
  applyLayoutPlanInPanel: (panelId: string, plan: DesktopLayoutPlan) => boolean
  /** 按统一布局计划将顶层项目提交到目标面板。 */
  applyLayoutPlanToPanel: (
    sourcePanelId: string,
    sourceItemId: string,
    targetPanelId: string,
    plan: DesktopLayoutPlan,
  ) => boolean
  /** 将快捷方式放入文件夹。 */
  moveShortcutToFolder: (
    panelId: string,
    folderId: string,
    shortcutId: string,
  ) => boolean
  /** 将顶层快捷方式跨桌面放入文件夹。 */
  moveShortcutToFolderAcrossPanels: (
    sourcePanelId: string,
    shortcutId: string,
    targetPanelId: string,
    folderId: string,
  ) => boolean
  /** 由两个快捷方式创建文件夹。 */
  createFolderFromShortcuts: (
    panelId: string,
    targetShortcutId: string,
    sourceShortcutId: string,
  ) => boolean
  /** 由跨桌面的两个顶层快捷方式创建文件夹。 */
  createFolderFromShortcutsAcrossPanels: (
    sourcePanelId: string,
    sourceShortcutId: string,
    targetPanelId: string,
    targetShortcutId: string,
  ) => boolean
  /** 将文件夹内快捷方式拖出到桌面。 */
  moveShortcutFromFolderToDesktop: (
    sourcePanelId: string,
    folderId: string,
    shortcutId: string,
    targetPanelId: string,
    targetPosition: DesktopPosition,
  ) => boolean
  /** 将文件夹内快捷方式放入桌面文件夹。 */
  moveFolderShortcutToFolder: (
    sourcePanelId: string,
    sourceFolderId: string,
    shortcutId: string,
    targetPanelId: string,
    targetFolderId: string,
  ) => boolean
  /** 将文件夹内快捷方式与桌面快捷方式合并为新文件夹。 */
  createFolderFromFolderShortcut: (
    sourcePanelId: string,
    sourceFolderId: string,
    shortcutId: string,
    targetPanelId: string,
    targetShortcutId: string,
  ) => boolean
  /** 将文件夹内快捷方式排挤放置到桌面。 */
  pushFolderShortcutToDesktop: (
    sourcePanelId: string,
    folderId: string,
    shortcutId: string,
    targetPanelId: string,
    sourceNextPosition: DesktopPosition,
    moves: Record<string, DesktopPosition>,
  ) => boolean
  /** 文件夹来源拖拽取消时重新打开来源文件夹。 */
  restoreFolderOnCancel: (folderId: string) => void
  /** 切换当前桌面页。 */
  setActivePanelId: (panelId: string) => void
  /** 拖拽开始时确保存在临时空桌面。 */
  ensureDragScratchPanel: () => string
  /** 拖拽结束时回收所有空桌面。 */
  cleanupEmptyPanels: (preferredPanelId: string) => string
}

export type StartFolderDesktopDragParams = {
  /** 来源文件夹拖拽 payload。 */
  origin: Extract<DragOrigin, { type: 'folder' }>
  /** 当前指针事件。 */
  event: PointerEvent
  /** 文件夹内源元素尺寸。 */
  itemRect: DOMRect
  /** 指针相对源元素左上角偏移。 */
  offset: {
    x: number
    y: number
  }
}

/** 桌面拖拽 MVP：处理当前页内 1x1 项目移动与交换。 */
export const useDesktopDrag = ({
  activePanelId,
  grid,
  iconStyle,
  panels,
  metrics,
  moveShortcutToFolder,
  moveShortcutToFolderAcrossPanels,
  createFolderFromShortcuts,
  createFolderFromShortcutsAcrossPanels,
  moveShortcutFromFolderToDesktop,
  moveFolderShortcutToFolder,
  createFolderFromFolderShortcut,
  pushFolderShortcutToDesktop,
  applyLayoutPlanInPanel,
  applyLayoutPlanToPanel,
  restoreFolderOnCancel,
  setActivePanelId,
  ensureDragScratchPanel,
  cleanupEmptyPanels,
}: UseDesktopDragParams) => {
  const candidateRef = useRef<DragCandidate | null>(null)
  const gridElementMapRef = useRef(new Map<string, HTMLElement>())
  const dragStateRef = useRef<DesktopDragState>({
    isDragging: false,
    draggingItemId: null,
    overlay: null,
    dropTarget: null,
    hoverIntent: null,
    swapPreview: null,
    pushPreview: null,
    layoutCommit: null,
  })
  const centerHoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const centerHoverKeyRef = useRef<string | null>(null)
  const swapPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const swapPreviewKeyRef = useRef<string | null>(null)
  const pushPreviewTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pushPreviewKeyRef = useRef<string | null>(null)
  const dragPlanCacheRef = useRef<{
    swap: Map<string, DesktopLayoutPlan | null>
    reorder: Map<string, DesktopLayoutPlan | null>
  }>({
    swap: new Map(),
    reorder: new Map(),
  })
  const layoutCommitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pointerMoveFrameRef = useRef<number | null>(null)
  const pendingPointerMoveRef = useRef<{
    event: PointerEvent
    candidate: DragCandidate
    forceDragging: boolean
  } | null>(null)
  const latestPointerEventRef = useRef<PointerEvent | null>(null)
  const dragCreatedPanelIdRef = useRef<string | null>(null)
  const hasPreparedDragRef = useRef(false)
  const activePanelIdRef = useRef(activePanelId)
  activePanelIdRef.current = activePanelId
  const suppressClickUntilRef = useRef(0)
  const [dragState, setDragState] = useState<DesktopDragState>({
    isDragging: false,
    draggingItemId: null,
    overlay: null,
    dropTarget: null,
    hoverIntent: null,
    swapPreview: null,
    pushPreview: null,
    layoutCommit: null,
  })

  const commitDragState = useCallback((nextState: DesktopDragState) => {
    dragStateRef.current = nextState
    setDragState(nextState)
  }, [])

  const panelMap = useMemo(() => {
    const next = new Map<string, DesktopPanel>()
    panels.forEach((panel) => next.set(panel.id, panel))
    return next
  }, [panels])

  const occupancyMapByPanelId = useMemo(() => {
    const next = new Map<string, ReturnType<typeof createOccupancyMap>>()
    panels.forEach((panel) => {
      next.set(panel.id, createOccupancyMap(panel.positions))
    })
    return next
  }, [panels])

  const movableItemIdsByPanelId = useMemo(() => {
    const next = new Map<string, string[]>()
    panels.forEach((panel) => {
      next.set(
        panel.id,
        panel.items
          .filter((item) => isPushMovableItem(item, panel.positions[item.id]))
          .map((item) => item.id),
      )
    })
    return next
  }, [panels])

  const isDesktopOrigin = useCallback(
    (candidate: DragCandidate): candidate is DragCandidate & {
      origin: Extract<DragOrigin, { type: 'desktop' }>
    } => candidate.origin.type === 'desktop',
    [],
  )

  const isFolderOrigin = useCallback(
    (candidate: DragCandidate): candidate is DragCandidate & {
      origin: Extract<DragOrigin, { type: 'folder' }>
    } => candidate.origin.type === 'folder',
    [],
  )

  const isSameOriginPanel = useCallback((candidate: DragCandidate) => {
    return candidate.origin.panelId === candidate.panelId
  }, [])

  const clearDragPlanCaches = useCallback(() => {
    dragPlanCacheRef.current.swap.clear()
    dragPlanCacheRef.current.reorder.clear()
  }, [])

  const clearDragTimers = useCallback(() => {
    if (pointerMoveFrameRef.current !== null) {
      cancelAnimationFrame(pointerMoveFrameRef.current)
      pointerMoveFrameRef.current = null
    }
    pendingPointerMoveRef.current = null
    if (centerHoverTimerRef.current) {
      clearTimeout(centerHoverTimerRef.current)
      centerHoverTimerRef.current = null
    }
    if (swapPreviewTimerRef.current) {
      clearTimeout(swapPreviewTimerRef.current)
      swapPreviewTimerRef.current = null
    }
    if (pushPreviewTimerRef.current) {
      clearTimeout(pushPreviewTimerRef.current)
      pushPreviewTimerRef.current = null
    }
    if (layoutCommitTimerRef.current) {
      clearTimeout(layoutCommitTimerRef.current)
      layoutCommitTimerRef.current = null
    }
    centerHoverKeyRef.current = null
    swapPreviewKeyRef.current = null
    pushPreviewKeyRef.current = null
  }, [])

  const prepareDragSession = useCallback(() => {
    if (hasPreparedDragRef.current) return

    clearDragPlanCaches()
    dragCreatedPanelIdRef.current = ensureDragScratchPanel()
    hasPreparedDragRef.current = true
  }, [clearDragPlanCaches, ensureDragScratchPanel])

  const cleanupDragSession = useCallback(
    (preferredPanelId: string) => {
      if (!hasPreparedDragRef.current) return

      const nextActivePanelId = cleanupEmptyPanels(preferredPanelId)
      setActivePanelId(nextActivePanelId)
      dragCreatedPanelIdRef.current = null
      hasPreparedDragRef.current = false
    },
    [cleanupEmptyPanels, setActivePanelId],
  )

  const resetDrag = useCallback(() => {
    clearDragTimers()
    clearDragPlanCaches()
    candidateRef.current = null
    commitDragState({
      isDragging: false,
      draggingItemId: null,
      overlay: null,
      dropTarget: null,
      hoverIntent: null,
      swapPreview: null,
      pushPreview: null,
      layoutCommit: null,
    })
  }, [clearDragPlanCaches, clearDragTimers, commitDragState])

  const getPanelItem = useCallback((panel: DesktopPanel, itemId: string) => {
    return panel.items.find((item) => item.id === itemId) ?? null
  }, [])

  const isHoverIntentTarget = useCallback(
    (item: DesktopItem | null, position: DesktopPosition | undefined) => {
      return !!item && item.type !== 'widget' && !!position
    },
    [],
  )

  const updateDragState = useCallback(
    (event: PointerEvent, candidate: DragCandidate, forceDragging: boolean) => {
      latestPointerEventRef.current = event
      if (forceDragging) {
        prepareDragSession()
      }

      const liveGridElement = gridElementMapRef.current.get(candidate.panelId)
      if (liveGridElement) {
        candidate.gridRect = liveGridElement.getBoundingClientRect()
      }

      const overlay = {
        item: candidate.item,
        position: candidate.originPosition,
        x: event.clientX - candidate.offsetX,
        y: event.clientY - candidate.offsetY,
        width: candidate.itemRect.width,
        height: candidate.itemRect.height,
      }
      const targetGrid = pointerToGrid(
        { x: event.clientX, y: event.clientY },
        candidate.gridRect,
        metrics,
        grid,
      )
      const overlayGrid =
        metrics.cellSize > 0
          ? {
              x: Math.round((overlay.x - candidate.gridRect.left) / metrics.cellSize),
              y: Math.round((overlay.y - candidate.gridRect.top) / metrics.cellSize),
            }
          : null

      if (!targetGrid || !overlayGrid) {
        if (centerHoverTimerRef.current) {
          clearTimeout(centerHoverTimerRef.current)
          centerHoverTimerRef.current = null
        }
        centerHoverKeyRef.current = null
        if (swapPreviewTimerRef.current) {
          clearTimeout(swapPreviewTimerRef.current)
          swapPreviewTimerRef.current = null
        }
        swapPreviewKeyRef.current = null
        if (pushPreviewTimerRef.current) {
          clearTimeout(pushPreviewTimerRef.current)
          pushPreviewTimerRef.current = null
        }
        pushPreviewKeyRef.current = null
        commitDragState({
          isDragging: forceDragging,
          draggingItemId: candidate.item.id,
          overlay,
          dropTarget: null,
          hoverIntent: null,
          swapPreview: null,
          pushPreview: null,
          layoutCommit: null,
        })
        return
      }

      const nextPosition = clampPositionToGrid(
        {
          ...candidate.originPosition,
          x: overlayGrid.x,
          y: overlayGrid.y,
        },
        grid,
      )
      if (!nextPosition) {
        commitDragState({
          isDragging: forceDragging,
          draggingItemId: candidate.item.id,
          overlay,
          dropTarget: null,
          hoverIntent: null,
          swapPreview: null,
          pushPreview: null,
          layoutCommit: null,
        })
        return
      }
      const nextIconRect = getDesktopItemGeometry(
        nextPosition,
        metrics,
        candidate.item.type === 'widget'
          ? 'widget'
          : candidate.item.type === 'folder'
            ? 'folder'
            : 'icon',
        candidate.item.appearance,
      ).visualRect
      const panel = panelMap.get(candidate.panelId)
      const occupancyMap = panel
        ? occupancyMapByPanelId.get(panel.id) ?? createOccupancyMap(panel.positions)
        : null
      const placeResult = panel && occupancyMap
        ? canPlaceItem(nextPosition, occupancyMap, grid)
        : { success: false as const, error: '目标面板不存在' }
      let hoverIntent: HoverIntent | null = null
      let swapPreview: SwapPreview | null = null
      let pushPreview: PushPreview | null = null

      if (panel) {
        const currentOccupancyMap = occupancyMap ?? createOccupancyMap(panel.positions)
        const pointerCellItemId = currentOccupancyMap.get(`${targetGrid.x}:${targetGrid.y}`)
        const blockedTargetIds =
          isFolderOrigin(candidate) && candidate.origin.panelId === candidate.panelId
            ? [candidate.origin.folderId]
            : []
        const footprintTarget = resolveDragFootprintTarget({
          positions: panel.positions,
          sourceId: candidate.item.id,
          projection: nextPosition,
          pointerCellItemId,
          blockedTargetIds,
          occupancyMap: currentOccupancyMap,
        })
        const collidedItemIds = footprintTarget.collidedItemIds
        const targetItemId = footprintTarget.primaryTarget?.itemId ?? null
        const targetPosition = targetItemId ? panel.positions[targetItemId] : undefined
        const targetItem = targetItemId ? getPanelItem(panel, targetItemId) : null
        const isDifferentItem = targetItemId !== candidate.item.id
        const isSourceFolderTarget =
          isFolderOrigin(candidate) &&
          candidate.origin.panelId === candidate.panelId &&
          targetItemId === candidate.origin.folderId
        const canUseDesktopItemInteractions =
          isDesktopOrigin(candidate) ||
          (isFolderOrigin(candidate) && candidate.item.type === 'shortcut')

        if (
          canUseDesktopItemInteractions &&
          isDifferentItem &&
          !isSourceFolderTarget &&
          targetItemId &&
          targetPosition &&
          targetItem &&
          isHoverIntentTarget(targetItem, targetPosition)
        ) {
          const targetIconRect = getDesktopItemGeometry(
            targetPosition,
            metrics,
            targetItem.type === 'widget'
              ? 'widget'
              : targetItem.type === 'folder'
                ? 'folder'
                : 'icon',
            targetItem.appearance,
          ).visualRect
          const pointerZone = getHoverZone(
            { x: event.clientX - candidate.gridRect.left, y: event.clientY - candidate.gridRect.top },
            targetIconRect,
          )
          const resolvedZone =
            pointerZone ??
            (collidedItemIds.includes(targetItemId)
              ? getOverlapHoverZone(nextPosition, targetPosition)
              : null)
          // Widget 只能从边缘触发排挤，不生成中心合并意图。
          const zone =
            candidate.item.type === 'widget' && resolvedZone === 'center'
              ? null
              : resolvedZone

          if (zone) {
            const centerHoverKey = `${candidate.panelId}:${targetItemId}:center`
            const previousIntent = dragStateRef.current.hoverIntent
            const isSameCenter =
              zone === 'center' && centerHoverKeyRef.current === centerHoverKey
            const isCenterReady =
              zone === 'center' &&
              previousIntent?.panelId === candidate.panelId &&
              previousIntent.targetItemId === targetItemId &&
              previousIntent.zone === 'center' &&
              previousIntent.isCenterHoverReady

            if (zone === 'center') {
              if (swapPreviewTimerRef.current) {
                clearTimeout(swapPreviewTimerRef.current)
                swapPreviewTimerRef.current = null
              }
              swapPreviewKeyRef.current = null
              if (pushPreviewTimerRef.current) {
                clearTimeout(pushPreviewTimerRef.current)
                pushPreviewTimerRef.current = null
              }
              pushPreviewKeyRef.current = null

              if (!isSameCenter) {
                if (centerHoverTimerRef.current) {
                  clearTimeout(centerHoverTimerRef.current)
                }
                centerHoverKeyRef.current = centerHoverKey
                centerHoverTimerRef.current = setTimeout(() => {
                  const latestState = dragStateRef.current
                  const latestIntent = latestState.hoverIntent
                  if (
                    latestIntent?.panelId !== candidate.panelId ||
                    latestIntent.targetItemId !== targetItemId ||
                    latestIntent.zone !== 'center'
                  ) {
                    return
                  }

                  commitDragState({
                    ...latestState,
                    hoverIntent: {
                      ...latestIntent,
                      isCenterHoverReady: true,
                    },
                  })
                }, CENTER_HOVER_DELAY_MS)
              }
            } else {
              if (centerHoverTimerRef.current) {
                clearTimeout(centerHoverTimerRef.current)
                centerHoverTimerRef.current = null
              }
              centerHoverKeyRef.current = null
            }

            hoverIntent = {
              panelId: candidate.panelId,
              targetItemId,
              zone,
              isCenterHoverReady: isCenterReady,
            }

            if (isEdgeHoverZone(zone)) {
              const canUseDragDropPlan =
                (isDesktopOrigin(candidate) &&
                  isDesktopLayoutSource(candidate.item, candidate.originPosition)) ||
                (isFolderOrigin(candidate) && candidate.item.type === 'shortcut')
              const baseMovableItemIds = movableItemIdsByPanelId.get(panel.id) ?? []
              const movableItemIds =
                isFolderOrigin(candidate) &&
                candidate.origin.panelId === candidate.panelId
                  ? baseMovableItemIds.filter((itemId) => itemId !== candidate.origin.folderId)
                  : baseMovableItemIds
              const allowSwap =
                candidate.item.type !== 'widget' &&
                isDesktopOrigin(candidate) &&
                isSameOriginPanel(candidate)
              const swapPlan = canUseDragDropPlan && allowSwap
                ? (() => {
                    const cacheKey = [
                      candidate.panelId,
                      candidate.item.id,
                      targetItemId,
                      nextPosition.x,
                      nextPosition.y,
                      nextPosition.spanX,
                      nextPosition.spanY,
                      pointerZone ? 'direct-first' : 'anchored-first',
                      'swap-only',
                    ].join(':')
                    const cache = dragPlanCacheRef.current.swap
                    if (cache.has(cacheKey)) return cache.get(cacheKey) ?? null

                    const directSwapResult = pointerZone
                      ? calculateSwapLayoutPlan({
                          panelId: candidate.panelId,
                          grid,
                          positions: panel.positions,
                          sourceId: candidate.item.id,
                          targetId: targetItemId,
                        })
                      : null
                    const anchoredSwapResult = directSwapResult?.success
                      ? directSwapResult
                      : calculateAnchoredSwapLayoutPlan({
                          panelId: candidate.panelId,
                          grid,
                          positions: panel.positions,
                          sourceId: candidate.item.id,
                          targetId: targetItemId,
                          sourceNextPosition: nextPosition,
                        })
                    const plan = anchoredSwapResult.success
                      ? anchoredSwapResult.data
                      : null

                    cache.set(cacheKey, plan)
                    return plan
                  })()
                : null

              if (swapPlan) {
                if (pushPreviewTimerRef.current) {
                  clearTimeout(pushPreviewTimerRef.current)
                  pushPreviewTimerRef.current = null
                }
                pushPreviewKeyRef.current = null
                pushPreview = null

                const {
                  sourceNextPosition: swapSourceNextPosition,
                } = swapPlan
                const swapTargetNextPosition = swapPlan.moves[targetItemId]
                if (!swapTargetNextPosition) {
                  swapPreview = null
                  return
                }
                const swapPreviewKey = [
                  candidate.panelId,
                  candidate.item.id,
                  targetItemId,
                  zone,
                  swapSourceNextPosition.x,
                  swapSourceNextPosition.y,
                  swapTargetNextPosition.x,
                  swapTargetNextPosition.y,
                  'swap',
                ].join(':')
                const previousPreview = dragStateRef.current.swapPreview
                const isSameSwapPreview = swapPreviewKeyRef.current === swapPreviewKey
                const isSwapReady =
                  previousPreview?.panelId === candidate.panelId &&
                  previousPreview.sourceItemId === candidate.item.id &&
                  previousPreview.targetItemId === targetItemId &&
                  previousPreview.zone === zone &&
                  previousPreview.sourceNextPosition.x === swapSourceNextPosition.x &&
                  previousPreview.sourceNextPosition.y === swapSourceNextPosition.y &&
                  previousPreview.targetNextPosition.x === swapTargetNextPosition.x &&
                  previousPreview.targetNextPosition.y === swapTargetNextPosition.y &&
                  previousPreview.isReady

                if (!isSameSwapPreview) {
                  if (swapPreviewTimerRef.current) {
                    clearTimeout(swapPreviewTimerRef.current)
                  }
                  swapPreviewKeyRef.current = swapPreviewKey
                  swapPreviewTimerRef.current = setTimeout(() => {
                    const latestState = dragStateRef.current
                    const latestIntent = latestState.hoverIntent
                    const latestPreview = latestState.swapPreview
                    if (
                      latestIntent?.panelId !== candidate.panelId ||
                      latestIntent.targetItemId !== targetItemId ||
                      latestIntent.zone !== zone ||
                      latestPreview?.panelId !== candidate.panelId ||
                      latestPreview.sourceItemId !== candidate.item.id ||
                      latestPreview.targetItemId !== targetItemId ||
                      latestPreview.zone !== zone ||
                      latestPreview.sourceNextPosition.x !== swapSourceNextPosition.x ||
                      latestPreview.sourceNextPosition.y !== swapSourceNextPosition.y ||
                      latestPreview.targetNextPosition.x !== swapTargetNextPosition.x ||
                      latestPreview.targetNextPosition.y !== swapTargetNextPosition.y
                    ) {
                      return
                    }

                    commitDragState({
                      ...latestState,
                      swapPreview: {
                        ...latestPreview,
                        isReady: true,
                      },
                    })
                  }, EDGE_LAYOUT_HOVER_DELAY_MS)
                }

                swapPreview = {
                  panelId: candidate.panelId,
                  sourceItemId: candidate.item.id,
                  targetItemId,
                  sourceNextPosition: swapSourceNextPosition,
                  targetNextPosition: swapTargetNextPosition,
                  plan: swapPlan,
                  zone,
                  isReady: isSwapReady,
                }
              } else if (canUseDragDropPlan) {
                const pushPreviewKey = [
                  candidate.panelId,
                  candidate.item.id,
                  targetItemId,
                  zone,
                  nextPosition.x,
                  nextPosition.y,
                  nextPosition.spanX,
                  nextPosition.spanY,
                  'push',
                ].join(':')
                const previousPushPreview = dragStateRef.current.pushPreview
                const isSamePushPreview = pushPreviewKeyRef.current === pushPreviewKey
                const isPushReady =
                  previousPushPreview?.panelId === candidate.panelId &&
                  previousPushPreview.sourceItemId === candidate.item.id &&
                  previousPushPreview.targetItemId === targetItemId &&
                  previousPushPreview.zone === zone &&
                  previousPushPreview.sourceNextPosition.x === nextPosition.x &&
                  previousPushPreview.sourceNextPosition.y === nextPosition.y &&
                  previousPushPreview.sourceNextPosition.spanX === nextPosition.spanX &&
                  previousPushPreview.sourceNextPosition.spanY === nextPosition.spanY &&
                  previousPushPreview.isReady

                if (swapPreviewTimerRef.current) {
                  clearTimeout(swapPreviewTimerRef.current)
                  swapPreviewTimerRef.current = null
                }
                swapPreviewKeyRef.current = null

                if (!isSamePushPreview) {
                  if (pushPreviewTimerRef.current) {
                    clearTimeout(pushPreviewTimerRef.current)
                  }
                  pushPreviewKeyRef.current = pushPreviewKey
                  pushPreviewTimerRef.current = setTimeout(() => {
                    const latestState = dragStateRef.current
                    const latestIntent = latestState.hoverIntent
                    const latestDropPosition = latestState.dropTarget?.position
                    if (
                      latestIntent?.panelId !== candidate.panelId ||
                      latestIntent.targetItemId !== targetItemId ||
                      latestIntent.zone !== zone ||
                      !isEdgeHoverZone(latestIntent.zone) ||
                      latestDropPosition?.x !== nextPosition.x ||
                      latestDropPosition.y !== nextPosition.y ||
                      latestDropPosition.spanX !== nextPosition.spanX ||
                      latestDropPosition.spanY !== nextPosition.spanY
                    ) {
                      return
                    }

                    const cacheKey = [
                      candidate.panelId,
                      candidate.item.id,
                      targetItemId,
                      zone,
                      nextPosition.x,
                      nextPosition.y,
                      nextPosition.spanX,
                      nextPosition.spanY,
                      'reorder-ready',
                    ].join(':')
                    const cache = dragPlanCacheRef.current.reorder
                    const pushPlan = cache.has(cacheKey)
                      ? cache.get(cacheKey) ?? null
                      : (() => {
                          const result = calculateDragReorderLayoutPlan({
                            panelId: candidate.panelId,
                            grid,
                            positions: panel.positions,
                            sourceId: candidate.item.id,
                            sourcePosition: candidate.originPosition,
                            targetPosition: nextPosition,
                            movableItemIds,
                            preferredVector: getPushVectorFromZone(zone),
                          })
                          const plan = result.success ? result.data : null
                          cache.set(cacheKey, plan)
                          return plan
                        })()

                    if (!pushPlan || pushPlan.kind !== 'reorder') return

                    commitDragState({
                      ...latestState,
                      swapPreview: null,
                      pushPreview: {
                        panelId: candidate.panelId,
                        sourceItemId: candidate.item.id,
                        targetItemId,
                        sourceNextPosition: pushPlan.sourceNextPosition,
                        moves: pushPlan.moves,
                        plan: pushPlan,
                        zone,
                        isReady: true,
                      },
                    })
                  }, EDGE_LAYOUT_HOVER_DELAY_MS)
                }

                pushPreview = isPushReady ? previousPushPreview : null
              } else {
                if (pushPreviewTimerRef.current) {
                  clearTimeout(pushPreviewTimerRef.current)
                  pushPreviewTimerRef.current = null
                }
                pushPreviewKeyRef.current = null

                if (swapPreviewTimerRef.current) {
                  clearTimeout(swapPreviewTimerRef.current)
                  swapPreviewTimerRef.current = null
                }
                swapPreviewKeyRef.current = null
                swapPreview = null
              }
            } else {
              if (swapPreviewTimerRef.current) {
                clearTimeout(swapPreviewTimerRef.current)
                swapPreviewTimerRef.current = null
              }
              swapPreviewKeyRef.current = null
              if (pushPreviewTimerRef.current) {
                clearTimeout(pushPreviewTimerRef.current)
                pushPreviewTimerRef.current = null
              }
              pushPreviewKeyRef.current = null
            }
          }
        }
      }

      if (!hoverIntent) {
        if (centerHoverTimerRef.current) {
          clearTimeout(centerHoverTimerRef.current)
          centerHoverTimerRef.current = null
        }
        centerHoverKeyRef.current = null
        if (swapPreviewTimerRef.current) {
          clearTimeout(swapPreviewTimerRef.current)
          swapPreviewTimerRef.current = null
        }
        swapPreviewKeyRef.current = null
        if (pushPreviewTimerRef.current) {
          clearTimeout(pushPreviewTimerRef.current)
          pushPreviewTimerRef.current = null
        }
        pushPreviewKeyRef.current = null
      }

      if (!placeResult.success && !panel) {
        console.error('拖拽投影失败，目标面板不存在', candidate.panelId)
      }

      commitDragState({
        isDragging: forceDragging,
        draggingItemId: candidate.item.id,
        overlay,
        dropTarget: {
          panelId: candidate.panelId,
          position: nextPosition,
          valid:
            placeResult.success ||
            swapPreview?.isReady === true ||
            pushPreview?.isReady === true,
          canCommit:
            placeResult.success ||
            swapPreview?.isReady === true ||
            pushPreview?.isReady === true,
          radius: getVisualRadius(
            nextIconRect,
            resolveItemRadiusRatio(
              candidate.item.appearance,
              iconStyle.radiusRatio,
            ),
          ),
        },
        hoverIntent,
        swapPreview,
        pushPreview,
        layoutCommit: null,
      })
    },
    [
      commitDragState,
      getPanelItem,
      grid,
      iconStyle.radiusRatio,
      isHoverIntentTarget,
      isDesktopOrigin,
      isFolderOrigin,
      isSameOriginPanel,
      metrics,
      movableItemIdsByPanelId,
      occupancyMapByPanelId,
      panelMap,
      prepareDragSession,
    ],
  )

  const getSwapPreviewForCommit = useCallback(
    (candidate: DragCandidate, currentState: DesktopDragState) => {
      if (!isDesktopOrigin(candidate)) return null
      if (!isSameOriginPanel(candidate)) return null
      if (!currentState.isDragging) return null

      const { hoverIntent } = currentState
      if (hoverIntent?.zone === 'center' && hoverIntent.isCenterHoverReady) {
        return null
      }

      const swapPreview = currentState.swapPreview
      if (
        !swapPreview ||
        !swapPreview.isReady ||
        swapPreview.panelId !== candidate.panelId ||
        swapPreview.sourceItemId !== candidate.item.id ||
        swapPreview.targetItemId === candidate.item.id
      ) {
        return null
      }

      if (
        !hoverIntent ||
        hoverIntent.panelId !== swapPreview.panelId ||
        hoverIntent.targetItemId !== swapPreview.targetItemId ||
        hoverIntent.zone !== swapPreview.zone ||
        !isEdgeHoverZone(hoverIntent.zone)
      ) {
        return null
      }

      return swapPreview
    },
    [isDesktopOrigin, isSameOriginPanel],
  )

  const getFolderDropAction = useCallback(
    (candidate: DragCandidate, currentState: DesktopDragState) => {
      const hoverIntent = currentState.hoverIntent
      if (
        candidate.item.type !== 'shortcut' ||
        !currentState.isDragging ||
        hoverIntent?.zone !== 'center' ||
        !hoverIntent.isCenterHoverReady
      ) {
        return null
      }

      const panel = panelMap.get(candidate.panelId)
      const targetItem = panel ? getPanelItem(panel, hoverIntent.targetItemId) : null
      if (!targetItem || targetItem.id === candidate.item.id) return null

      if (targetItem.type === 'folder') {
        if (
          isFolderOrigin(candidate) &&
          candidate.origin.panelId === candidate.panelId &&
          candidate.origin.folderId === targetItem.id
        ) {
          return null
        }

        return {
          type: isFolderOrigin(candidate)
            ? ('folder-shortcut-to-folder' as const)
            : ('desktop-shortcut-to-folder' as const),
          targetItemId: targetItem.id,
        }
      }

      if (targetItem.type === 'shortcut') {
        return {
          type: isFolderOrigin(candidate)
            ? ('folder-shortcut-create-folder' as const)
            : ('desktop-shortcut-create-folder' as const),
          targetItemId: targetItem.id,
        }
      }

      return null
    },
    [getPanelItem, isFolderOrigin, panelMap],
  )

  const getReadyPushPreview = useCallback(
    (candidate: DragCandidate, currentState: DesktopDragState) => {
      if (!currentState.isDragging) return null
      if (
        !(
          (isDesktopOrigin(candidate) &&
            isDesktopLayoutSource(candidate.item, candidate.originPosition)) ||
          (isFolderOrigin(candidate) && candidate.item.type === 'shortcut')
        )
      ) {
        return null
      }

      const pushPreview = currentState.pushPreview
      if (
        pushPreview?.isReady !== true ||
        pushPreview.panelId !== candidate.panelId ||
        pushPreview.sourceItemId !== candidate.item.id
      ) {
        return null
      }

      const hoverIntent = currentState.hoverIntent
      if (
        hoverIntent?.panelId !== pushPreview.panelId ||
        hoverIntent.targetItemId !== pushPreview.targetItemId ||
        hoverIntent.zone !== pushPreview.zone ||
        !isEdgeHoverZone(hoverIntent.zone)
      ) {
        return null
      }

      return pushPreview
    },
    [isDesktopOrigin, isFolderOrigin],
  )

  const startLayoutCommitAnimation = useCallback(
    (
      candidate: DragCandidate,
      currentState: DesktopDragState,
      plan: DesktopLayoutPlan,
      durationMs: number,
      previewedItemIds: string[] = [],
      onComplete?: () => void,
    ) => {
      if (!currentState.overlay) {
        resetDrag()
        return
      }

      const panel = panelMap.get(plan.panelId)
      if (!panel) {
        resetDrag()
        return
      }

      clearDragTimers()

      const previewedItemIdSet = new Set(previewedItemIds)
      const targetRect = getFootprintRect(plan.sourceNextPosition, metrics)
      const overlayLeft = currentState.overlay.x - candidate.gridRect.left
      const overlayTop = currentState.overlay.y - candidate.gridRect.top
      const movedOffsets = Object.fromEntries(
        Object.entries(plan.moves).map(([itemId, nextPosition]) => {
          if (previewedItemIdSet.has(itemId)) return [itemId, { x: 0, y: 0 }]

          const currentPosition = panel.positions[itemId]
          if (!currentPosition) return [itemId, { x: 0, y: 0 }]

          const currentRect = getFootprintRect(currentPosition, metrics)
          const nextRect = getFootprintRect(nextPosition, metrics)
          return [
            itemId,
            {
              x: currentRect.left - nextRect.left,
              y: currentRect.top - nextRect.top,
            },
          ]
        }),
      )
      const layoutCommit: LayoutCommitAnimation = {
        id: `${plan.panelId}:${plan.sourceItemId}:${plan.kind}:${Date.now()}`,
        panelId: plan.panelId,
        sourceItemId: plan.sourceItemId,
        movedItemIds: Object.keys(plan.moves),
        sourceOffset: {
          x: overlayLeft - targetRect.left,
          y: overlayTop - targetRect.top,
        },
        movedOffsets,
        durationMs,
      }

      candidateRef.current = null
      commitDragState({
        isDragging: false,
        draggingItemId: null,
        overlay: null,
        dropTarget: null,
        hoverIntent: null,
        swapPreview: null,
        pushPreview: null,
        layoutCommit,
      })

      layoutCommitTimerRef.current = setTimeout(() => {
        const latestState = dragStateRef.current
        if (latestState.layoutCommit?.id !== layoutCommit.id) return

        commitDragState({
          ...latestState,
          layoutCommit: null,
        })
        onComplete?.()
      }, durationMs + 60)
    },
    [clearDragTimers, commitDragState, metrics, panelMap, resetDrag],
  )

  const cancelFolderOriginDrag = useCallback(
    (candidate: DragCandidate) => {
      if (candidate.origin.type === 'folder') {
        restoreFolderOnCancel(candidate.origin.folderId)
      }
      cleanupDragSession(candidate.panelId)
      resetDrag()
    },
    [cleanupDragSession, resetDrag, restoreFolderOnCancel],
  )

  const flushPendingPointerMove = useCallback(() => {
    if (pointerMoveFrameRef.current !== null) {
      cancelAnimationFrame(pointerMoveFrameRef.current)
      pointerMoveFrameRef.current = null
    }

    const pendingMove = pendingPointerMoveRef.current
    pendingPointerMoveRef.current = null
    if (!pendingMove || candidateRef.current !== pendingMove.candidate) return

    updateDragState(
      pendingMove.event,
      pendingMove.candidate,
      pendingMove.forceDragging,
    )
  }, [updateDragState])

  const handlePointerMove = useCallback(
    (event: PointerEvent) => {
      const candidate = candidateRef.current
      if (!candidate || event.pointerId !== candidate.pointerId) return

      const distance = Math.hypot(
        event.clientX - candidate.startX,
        event.clientY - candidate.startY,
      )
      const shouldStartDragging =
        dragStateRef.current.isDragging || distance >= DRAG_THRESHOLD_PX
      if (!shouldStartDragging) return

      event.preventDefault()
      pendingPointerMoveRef.current = {
        event,
        candidate,
        forceDragging: true,
      }

      if (pointerMoveFrameRef.current !== null) return

      pointerMoveFrameRef.current = requestAnimationFrame(() => {
        pointerMoveFrameRef.current = null
        const pendingMove = pendingPointerMoveRef.current
        pendingPointerMoveRef.current = null
        if (!pendingMove || candidateRef.current !== pendingMove.candidate) return

        updateDragState(
          pendingMove.event,
          pendingMove.candidate,
          pendingMove.forceDragging,
        )
      })
    },
    [updateDragState],
  )

  const handlePointerUp = useCallback(
    (event: PointerEvent) => {
      const candidate = candidateRef.current
      if (!candidate || event.pointerId !== candidate.pointerId) return

      flushPendingPointerMove()
      const latestDragState = dragStateRef.current
      if (latestDragState.isDragging) {
        suppressClickUntilRef.current = Date.now() + CLICK_SUPPRESS_AFTER_DRAG_MS
      }

      const folderDropAction = getFolderDropAction(candidate, latestDragState)
      if (folderDropAction) {
        let success = false

        if (folderDropAction.type === 'desktop-shortcut-to-folder') {
          success = isSameOriginPanel(candidate)
            ? moveShortcutToFolder(
                candidate.panelId,
                folderDropAction.targetItemId,
                candidate.item.id,
              )
            : moveShortcutToFolderAcrossPanels(
                candidate.origin.panelId,
                candidate.item.id,
                candidate.panelId,
                folderDropAction.targetItemId,
              )
        }

        if (folderDropAction.type === 'desktop-shortcut-create-folder') {
          success = isSameOriginPanel(candidate)
            ? createFolderFromShortcuts(
                candidate.panelId,
                folderDropAction.targetItemId,
                candidate.item.id,
              )
            : createFolderFromShortcutsAcrossPanels(
                candidate.origin.panelId,
                candidate.item.id,
                candidate.panelId,
                folderDropAction.targetItemId,
              )
        }

        if (
          folderDropAction.type === 'folder-shortcut-to-folder' &&
          candidate.origin.type === 'folder'
        ) {
          success = moveFolderShortcutToFolder(
            candidate.origin.panelId,
            candidate.origin.folderId,
            candidate.origin.shortcutId,
            candidate.panelId,
            folderDropAction.targetItemId,
          )
        }

        if (
          folderDropAction.type === 'folder-shortcut-create-folder' &&
          candidate.origin.type === 'folder'
        ) {
          success = createFolderFromFolderShortcut(
            candidate.origin.panelId,
            candidate.origin.folderId,
            candidate.origin.shortcutId,
            candidate.panelId,
            folderDropAction.targetItemId,
          )
        }

        if (success) {
          setActivePanelId(candidate.panelId)
          cleanupDragSession(candidate.panelId)
          resetDrag()
          return
        }

        if (candidate.origin.type === 'folder') {
          cancelFolderOriginDrag(candidate)
          return
        }

        cleanupDragSession(candidate.panelId)
        resetDrag()
        return
      }

      const readyPushPreview = getReadyPushPreview(candidate, latestDragState)
      if (readyPushPreview) {
        const isCrossPanelPush = !isSameOriginPanel(candidate)
        const pushPlan = readyPushPreview.plan
        const success =
          candidate.origin.type === 'folder'
            ? pushFolderShortcutToDesktop(
                candidate.origin.panelId,
                candidate.origin.folderId,
                candidate.origin.shortcutId,
                candidate.panelId,
                pushPlan.sourceNextPosition,
                pushPlan.moves,
              )
            : isSameOriginPanel(candidate)
              ? applyLayoutPlanInPanel(candidate.panelId, pushPlan)
              : applyLayoutPlanToPanel(
                  candidate.origin.panelId,
                  candidate.item.id,
                  candidate.panelId,
                  pushPlan,
                )
        if (success) {
          setActivePanelId(candidate.panelId)
          startLayoutCommitAnimation(
            candidate,
            latestDragState,
            pushPlan,
            PUSH_COMMIT_ANIMATION_MS,
            Object.keys(pushPlan.moves),
            isCrossPanelPush ? () => cleanupDragSession(candidate.panelId) : undefined,
          )
          if (!isCrossPanelPush) {
            cleanupDragSession(candidate.panelId)
          }
          return
        }

        if (candidate.origin.type === 'folder') {
          cancelFolderOriginDrag(candidate)
          return
        }

        cleanupDragSession(candidate.panelId)
        resetDrag()
        return
      }

      const swapPreview = getSwapPreviewForCommit(candidate, latestDragState)

      if (swapPreview) {
        const success = applyLayoutPlanInPanel(candidate.panelId, swapPreview.plan)
        if (success) {
          const previewedItemIds = swapPreview.isReady
            ? Object.keys(swapPreview.plan.moves)
            : []
          startLayoutCommitAnimation(
            candidate,
            latestDragState,
            swapPreview.plan,
            SWAP_COMMIT_ANIMATION_MS,
            previewedItemIds,
          )
          cleanupDragSession(candidate.panelId)
          return
        }

        cleanupDragSession(candidate.panelId)
        resetDrag()
        return
      } else if (latestDragState.isDragging && latestDragState.dropTarget?.canCommit) {
        const targetPosition = latestDragState.dropTarget.position
        const movePlan: DesktopLayoutPlan = {
          kind: 'move',
          panelId: candidate.panelId,
          sourceItemId: candidate.item.id,
          sourceNextPosition: targetPosition,
          moves: {},
        }
        let shouldStartMoveCommit = false
        let cleanupAfterMoveCommit = false

        if (candidate.origin.type === 'folder') {
          const success = moveShortcutFromFolderToDesktop(
            candidate.origin.panelId,
            candidate.origin.folderId,
            candidate.origin.shortcutId,
            candidate.panelId,
            targetPosition,
          )
          if (!success) {
            cancelFolderOriginDrag(candidate)
            return
          }
          setActivePanelId(candidate.panelId)
          shouldStartMoveCommit = true
          cleanupAfterMoveCommit = true
        } else {
          const isCrossPanelMove = !isSameOriginPanel(candidate)
          const success = isSameOriginPanel(candidate)
            ? applyLayoutPlanInPanel(candidate.panelId, movePlan)
            : applyLayoutPlanToPanel(
                candidate.origin.panelId,
                candidate.item.id,
                candidate.panelId,
                movePlan,
              )

          if (!success) {
            cleanupDragSession(candidate.panelId)
            resetDrag()
            return
          }

          shouldStartMoveCommit = true
          cleanupAfterMoveCommit = isCrossPanelMove
          if (isCrossPanelMove) {
            setActivePanelId(candidate.panelId)
          }
        }

        if (shouldStartMoveCommit) {
          startLayoutCommitAnimation(
            candidate,
            latestDragState,
            movePlan,
            MOVE_COMMIT_ANIMATION_MS,
            [],
            cleanupAfterMoveCommit
              ? () => cleanupDragSession(candidate.panelId)
              : undefined,
          )
          if (!cleanupAfterMoveCommit) {
            cleanupDragSession(candidate.panelId)
          }
          return
        }
      } else if (latestDragState.isDragging && candidate.origin.type === 'folder') {
        cancelFolderOriginDrag(candidate)
        return
      }

      cleanupDragSession(candidate.panelId)
      resetDrag()
    },
    [
      createFolderFromShortcuts,
      createFolderFromShortcutsAcrossPanels,
      createFolderFromFolderShortcut,
      getFolderDropAction,
      getReadyPushPreview,
      getSwapPreviewForCommit,
      cancelFolderOriginDrag,
      cleanupDragSession,
      flushPendingPointerMove,
      isSameOriginPanel,
      moveFolderShortcutToFolder,
      moveShortcutToFolder,
      moveShortcutToFolderAcrossPanels,
      moveShortcutFromFolderToDesktop,
      pushFolderShortcutToDesktop,
      resetDrag,
      setActivePanelId,
      startLayoutCommitAnimation,
      applyLayoutPlanInPanel,
      applyLayoutPlanToPanel,
    ],
  )

  const handlePointerCancel = useCallback(
    (event: PointerEvent) => {
      const candidate = candidateRef.current
      if (!candidate || event.pointerId !== candidate.pointerId) return
      flushPendingPointerMove()
      if (candidate.origin.type === 'folder') {
        cancelFolderOriginDrag(candidate)
        return
      }
      cleanupDragSession(candidate.panelId)
      resetDrag()
    },
    [cancelFolderOriginDrag, cleanupDragSession, flushPendingPointerMove, resetDrag],
  )

  const bindDraggableItem = useCallback(
    (
      panel: DesktopPanel,
      item: DesktopItem,
      position: DesktopPosition,
      getGridElement: () => HTMLElement | null,
    ) => {
      const disabled = !isDraggableItem(item, position)

      return {
        draggable: !disabled,
        onPointerDown: (event: ReactPointerEvent<HTMLElement>) => {
          if (disabled) return
          if (event.pointerType === 'mouse' && event.button !== 0) return

          const gridElement = getGridElement()
          if (!gridElement) {
            console.error('拖拽启动失败，桌面网格元素不存在')
            return
          }

          const target = event.currentTarget
          const itemRect = target.getBoundingClientRect()
          const gridRect = gridElement.getBoundingClientRect()

          candidateRef.current = {
            pointerId: event.pointerId,
            panelId: panel.id,
            item,
            origin: {
              type: 'desktop',
              panelId: panel.id,
              itemId: item.id,
              originPosition: position,
            },
            originPosition: position,
            gridRect,
            itemRect,
            startX: event.clientX,
            startY: event.clientY,
            offsetX: event.clientX - itemRect.left,
            offsetY: event.clientY - itemRect.top,
          }
        },
      }
    },
    [],
  )

  const registerGridElement = useCallback((panelId: string, element: HTMLElement | null) => {
    if (element) {
      gridElementMapRef.current.set(panelId, element)
      return
    }

    gridElementMapRef.current.delete(panelId)
  }, [])

  const startFolderDesktopDrag = useCallback(
    ({ origin, event, itemRect, offset }: StartFolderDesktopDragParams) => {
      prepareDragSession()

      const gridElement = gridElementMapRef.current.get(activePanelId)
      const activePanel = panelMap.get(activePanelId)
      if (!gridElement || !activePanel) {
        console.error('文件夹拖出到桌面失败，当前桌面网格不存在', activePanelId)
        cleanupDragSession(activePanelId)
        restoreFolderOnCancel(origin.folderId)
        return false
      }

      const originPosition = createSingleCellPosition(origin.shortcutId)
      const candidate: DragCandidate = {
        pointerId: event.pointerId,
        panelId: activePanel.id,
        item: origin.itemSnapshot,
        origin,
        originPosition,
        gridRect: gridElement.getBoundingClientRect(),
        itemRect,
        startX: event.clientX,
        startY: event.clientY,
        offsetX: offset.x,
        offsetY: offset.y,
      }

      candidateRef.current = candidate
      updateDragState(event, candidate, true)
      return true
    },
    [
      activePanelId,
      cleanupDragSession,
      panelMap,
      prepareDragSession,
      restoreFolderOnCancel,
      updateDragState,
    ],
  )

  const switchDragPanel = useCallback(
    (direction: PageSwitchDirection) => {
      const candidate = candidateRef.current
      if (!candidate || !dragStateRef.current.isDragging) return false

      const currentIndex = panels.findIndex((panel) => panel.id === candidate.panelId)
      if (currentIndex === -1) return false

      const nextIndex =
        direction === 'next'
          ? Math.min(currentIndex + 1, panels.length - 1)
          : Math.max(currentIndex - 1, 0)
      if (nextIndex === currentIndex) return false

      const nextPanel = panels[nextIndex]
      if (!nextPanel) return false

      const gridElement = gridElementMapRef.current.get(nextPanel.id)
      if (!gridElement) {
        console.error('拖拽切换桌面失败，目标桌面网格不存在', nextPanel.id)
        return false
      }

      const nextCandidate: DragCandidate = {
        ...candidate,
        panelId: nextPanel.id,
        gridRect: gridElement.getBoundingClientRect(),
      }
      candidateRef.current = nextCandidate
      setActivePanelId(nextPanel.id)

      const latestEvent = latestPointerEventRef.current
      if (latestEvent) {
        updateDragState(latestEvent, nextCandidate, true)
      }

      return true
    },
    [panels, setActivePanelId, updateDragState],
  )

  useEffect(() => () => {
    clearDragTimers()
    clearDragPlanCaches()
    candidateRef.current = null
    latestPointerEventRef.current = null
    gridElementMapRef.current.clear()
    if (hasPreparedDragRef.current) {
      cleanupEmptyPanels(activePanelIdRef.current)
      hasPreparedDragRef.current = false
      dragCreatedPanelIdRef.current = null
    }
  }, [cleanupEmptyPanels, clearDragPlanCaches, clearDragTimers])

  return {
    dragState,
    bindDraggableItem,
    registerGridElement,
    startFolderDesktopDrag,
    switchDragPanel,
    handlePointerMove,
    handlePointerUp,
    handlePointerCancel,
    shouldSuppressItemClick: () => Date.now() < suppressClickUntilRef.current,
  }
}
