import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react'

import type { DragOrigin } from '@/lib/desktop-core'
import type { ShortcutItem } from '@/types/desktop'

import type { StartFolderDesktopDragParams } from './useDesktopDrag'

const DRAG_THRESHOLD_PX = 5
const CLICK_SUPPRESS_AFTER_DRAG_MS = 420
const DESKTOP_HANDOFF_DELAY_MS = 360

export type FolderDragOriginPayload = Extract<DragOrigin, { type: 'folder' }>

type FolderDragCandidate = {
  pointerId: number
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  itemRect: DOMRect
  origin: FolderDragOriginPayload
}

type FolderDragOverlay = {
  shortcut: ShortcutItem
  x: number
  y: number
  width: number
  height: number
}

export type FolderDragSortState = {
  /** 是否已经进入拖拽排序状态。 */
  isDragging: boolean
  /** 正在拖拽的快捷方式 ID。 */
  draggingShortcutId: string | null
  /** 拖拽浮层。 */
  overlay: FolderDragOverlay | null
  /** 预览落位下标。 */
  nextIndex: number | null
  /** 当前指针是否仍在文件夹排序区域内。 */
  isInsideSortArea: boolean
  /** 为后续拖出桌面保留的来源 payload。 */
  origin: FolderDragOriginPayload | null
}

type UseFolderDragSortParams = {
  /** 来源桌面面板 ID。 */
  panelId: string
  /** 当前文件夹 ID。 */
  folderId: string
  /** 当前文件夹快捷方式列表。 */
  shortcuts: ShortcutItem[]
  /** 提交文件夹内排序。 */
  reorderFolderChildren: (
    panelId: string,
    folderId: string,
    shortcutId: string,
    nextIndex: number,
  ) => boolean
  /** 将离开文件夹的拖拽接力到桌面。 */
  startFolderDesktopDrag: (params: StartFolderDesktopDragParams) => boolean
}

const createInitialState = (): FolderDragSortState => ({
  isDragging: false,
  draggingShortcutId: null,
  overlay: null,
  nextIndex: null,
  isInsideSortArea: true,
  origin: null,
})

const isPointInsideRect = (
  point: {
    x: number
    y: number
  },
  rect: DOMRect | null,
) => {
  if (!rect) return false

  return (
    point.x >= rect.left &&
    point.x <= rect.right &&
    point.y >= rect.top &&
    point.y <= rect.bottom
  )
}

const getReorderedShortcuts = (
  shortcuts: ShortcutItem[],
  shortcutId: string | null,
  nextIndex: number | null,
) => {
  if (!shortcutId || nextIndex === null) return shortcuts

  const currentIndex = shortcuts.findIndex((item) => item.id === shortcutId)
  if (currentIndex === -1) return shortcuts

  const nextShortcuts = [...shortcuts]
  const [movedShortcut] = nextShortcuts.splice(currentIndex, 1)
  if (!movedShortcut) return shortcuts

  const clampedIndex = Math.min(Math.max(nextIndex, 0), nextShortcuts.length)
  nextShortcuts.splice(clampedIndex, 0, movedShortcut)

  return nextShortcuts
}

/** 文件夹内快捷方式拖拽排序，独立于桌面自由放置拖拽。 */
export const useFolderDragSort = ({
  panelId,
  folderId,
  shortcuts,
  reorderFolderChildren,
  startFolderDesktopDrag,
}: UseFolderDragSortParams) => {
  const sortAreaRef = useRef<HTMLDivElement | null>(null)
  const candidateRef = useRef<FolderDragCandidate | null>(null)
  const latestPointerEventRef = useRef<PointerEvent | null>(null)
  const desktopHandoffTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const shortcutElementMapRef = useRef(new Map<string, HTMLElement>())
  const suppressClickUntilRef = useRef(0)
  const suppressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const dragStateRef = useRef<FolderDragSortState>(createInitialState())
  const shortcutsRef = useRef(shortcuts)
  const [isReleaseSuppressed, setIsReleaseSuppressed] = useState(false)
  const [dragState, setDragState] = useState<FolderDragSortState>(
    createInitialState,
  )

  useEffect(() => {
    shortcutsRef.current = shortcuts
  }, [shortcuts])

  useEffect(
    () => () => {
      if (suppressTimerRef.current) {
        clearTimeout(suppressTimerRef.current)
      }
      if (desktopHandoffTimerRef.current) {
        clearTimeout(desktopHandoffTimerRef.current)
      }
    },
    [],
  )

  const commitDragState = useCallback((nextState: FolderDragSortState) => {
    dragStateRef.current = nextState
    setDragState(nextState)
  }, [])

  const resetDrag = useCallback(() => {
    if (desktopHandoffTimerRef.current) {
      clearTimeout(desktopHandoffTimerRef.current)
      desktopHandoffTimerRef.current = null
    }
    latestPointerEventRef.current = null
    candidateRef.current = null
    commitDragState(createInitialState())
  }, [commitDragState])

  const previewShortcuts = useMemo(
    () =>
      getReorderedShortcuts(
        shortcuts,
        dragState.draggingShortcutId,
        dragState.nextIndex,
      ),
    [dragState.draggingShortcutId, dragState.nextIndex, shortcuts],
  )

  const getSortedTargetIndex = useCallback(
    (point: { x: number; y: number }, candidate: FolderDragCandidate) => {
      const currentPreview = getReorderedShortcuts(
        shortcutsRef.current,
        candidate.origin.shortcutId,
        dragStateRef.current.nextIndex ?? candidate.origin.fromIndex,
      ).filter((item) => item.id !== candidate.origin.shortcutId)

      if (currentPreview.length === 0) return candidate.origin.fromIndex

      let closestIndex = 0
      let closestTarget:
        | {
            centerX: number
            centerY: number
            height: number
          }
        | null = null
      let closestDistance = Number.POSITIVE_INFINITY

      for (const [index, shortcut] of currentPreview.entries()) {
        const element = shortcutElementMapRef.current.get(shortcut.id)
        if (!element) continue

        const rect = element.getBoundingClientRect()
        const centerX = rect.left + rect.width / 2
        const centerY = rect.top + rect.height / 2
        const distance = Math.hypot(point.x - centerX, point.y - centerY)

        if (distance < closestDistance) {
          closestDistance = distance
          closestIndex = index
          closestTarget = {
            centerX,
            centerY,
            height: rect.height,
          }
        }
      }

      if (!closestTarget) return candidate.origin.fromIndex

      const isDifferentRow =
        Math.abs(point.y - closestTarget.centerY) > closestTarget.height * 0.35
      const shouldInsertAfter = isDifferentRow
        ? point.y > closestTarget.centerY
        : point.x > closestTarget.centerX

      return Math.min(
        Math.max(closestIndex + (shouldInsertAfter ? 1 : 0), 0),
        shortcutsRef.current.length - 1,
      )
    },
    [],
  )

  const setReleaseSuppressed = useCallback(() => {
    suppressClickUntilRef.current = Date.now() + CLICK_SUPPRESS_AFTER_DRAG_MS
    setIsReleaseSuppressed(true)

    if (suppressTimerRef.current) {
      clearTimeout(suppressTimerRef.current)
    }

    suppressTimerRef.current = setTimeout(() => {
      setIsReleaseSuppressed(false)
      suppressTimerRef.current = null
    }, CLICK_SUPPRESS_AFTER_DRAG_MS)
  }, [])

  const updateDragState = useCallback(
    (event: PointerEvent, candidate: FolderDragCandidate) => {
      latestPointerEventRef.current = event
      const point = { x: event.clientX, y: event.clientY }
      const sortAreaRect = sortAreaRef.current?.getBoundingClientRect() ?? null
      const isInsideSortArea = isPointInsideRect(point, sortAreaRect)
      const nextIndex = isInsideSortArea
        ? getSortedTargetIndex(point, candidate)
        : candidate.origin.fromIndex

      commitDragState({
        isDragging: true,
        draggingShortcutId: candidate.origin.shortcutId,
        overlay: {
          shortcut: candidate.origin.itemSnapshot,
          x: event.clientX - candidate.offsetX,
          y: event.clientY - candidate.offsetY,
          width: candidate.itemRect.width,
          height: candidate.itemRect.height,
        },
        nextIndex,
        isInsideSortArea,
        origin: candidate.origin,
      })

      if (isInsideSortArea) {
        if (desktopHandoffTimerRef.current) {
          clearTimeout(desktopHandoffTimerRef.current)
          desktopHandoffTimerRef.current = null
        }
        return
      }

      if (desktopHandoffTimerRef.current) return

      desktopHandoffTimerRef.current = setTimeout(() => {
        desktopHandoffTimerRef.current = null
        const latestEvent = latestPointerEventRef.current
        const latestCandidate = candidateRef.current
        if (!latestEvent || !latestCandidate || !dragStateRef.current.isDragging) {
          return
        }
        if (dragStateRef.current.isInsideSortArea) return

        const success = startFolderDesktopDrag({
          origin: latestCandidate.origin,
          event: latestEvent,
          itemRect: latestCandidate.itemRect,
          offset: {
            x: latestCandidate.offsetX,
            y: latestCandidate.offsetY,
          },
        })
        if (!success) return

        latestPointerEventRef.current = null
        candidateRef.current = null
        commitDragState(createInitialState())
      }, DESKTOP_HANDOFF_DELAY_MS)
    },
    [commitDragState, getSortedTargetIndex, startFolderDesktopDrag],
  )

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
      updateDragState(event, candidate)
    },
    [updateDragState],
  )

  const handlePointerUp = useCallback(
    (event: PointerEvent) => {
      const candidate = candidateRef.current
      if (!candidate || event.pointerId !== candidate.pointerId) return

      const latestState = dragStateRef.current
      if (!latestState.isDragging) {
        resetDrag()
        return
      }

      setReleaseSuppressed()

      if (latestState.isInsideSortArea && latestState.nextIndex !== null) {
        reorderFolderChildren(
          candidate.origin.panelId,
          candidate.origin.folderId,
          candidate.origin.shortcutId,
          latestState.nextIndex,
        )
      }

      resetDrag()
    },
    [reorderFolderChildren, resetDrag, setReleaseSuppressed],
  )

  const handlePointerCancel = useCallback(
    (event: PointerEvent) => {
      const candidate = candidateRef.current
      if (!candidate || event.pointerId !== candidate.pointerId) return

      if (dragStateRef.current.isDragging) {
        setReleaseSuppressed()
      }
      resetDrag()
    },
    [resetDrag, setReleaseSuppressed],
  )

  useEffect(() => {
    window.addEventListener('pointermove', handlePointerMove, { passive: false })
    window.addEventListener('pointerup', handlePointerUp)
    window.addEventListener('pointercancel', handlePointerCancel)

    return () => {
      window.removeEventListener('pointermove', handlePointerMove)
      window.removeEventListener('pointerup', handlePointerUp)
      window.removeEventListener('pointercancel', handlePointerCancel)
    }
  }, [handlePointerCancel, handlePointerMove, handlePointerUp])

  const bindShortcut = useCallback(
    (shortcut: ShortcutItem, index: number) => ({
      ref: (element: HTMLButtonElement | null) => {
        if (element) {
          shortcutElementMapRef.current.set(shortcut.id, element)
          return
        }

        shortcutElementMapRef.current.delete(shortcut.id)
      },
      onPointerDown: (event: ReactPointerEvent<HTMLButtonElement>) => {
        if (event.pointerType === 'mouse' && event.button !== 0) return

        const itemRect = event.currentTarget.getBoundingClientRect()
        candidateRef.current = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startY: event.clientY,
          offsetX: event.clientX - itemRect.left,
          offsetY: event.clientY - itemRect.top,
          itemRect,
          origin: {
            type: 'folder',
            panelId,
            folderId,
            shortcutId: shortcut.id,
            fromIndex: index,
            itemSnapshot: shortcut,
          },
        }
      },
    }),
    [folderId, panelId],
  )

  return {
    sortAreaRef,
    dragState,
    previewShortcuts,
    bindShortcut,
    isModalCloseLocked: dragState.isDragging || isReleaseSuppressed,
    shouldSuppressShortcutClick: () => Date.now() < suppressClickUntilRef.current,
  }
}
