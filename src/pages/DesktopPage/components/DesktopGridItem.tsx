import { motion } from 'framer-motion'
import {
  memo,
  useCallback,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react'

import { getFootprintRect, getHoverOffset } from '@/lib/desktop-core'
import type {
  DesktopIconStyleConfig,
  DesktopItem,
  DesktopPanel,
  DesktopPosition,
} from '@/types/desktop'
import { cn } from '@/utils'

import { DesktopItemContent } from './DesktopItemContent'
import type { DesktopDragState } from '../hooks/useDesktopDrag'
import type { SquareGridMetrics } from '../hooks/useSquareGridMetrics'
import { openShortcut } from '../utils/shortcut-navigation'

const ITEM_ANIMATION_EASE = [0.22, 1, 0.36, 1] as const
const ITEM_DEFAULT_ANIMATION_DURATION = 0.22
const SWAP_PREVIEW_ANIMATION_DURATION = 0.42
const PUSH_PREVIEW_ANIMATION_DURATION = 0.36
const FOLDER_RELEASE_ANIMATION_DURATION = 0.28
const FOLDER_RELEASE_STAGGER = 0.018

export type FolderReleaseAnimation = {
  /** 当前动画唯一标识，用于强制触发 initial。 */
  id: string
  /** 所属桌面面板 ID。 */
  panelId: string
  /** 被释放的文件夹 ID。 */
  folderId: string
  /** 文件夹释放前的位置。 */
  originPosition: DesktopPosition
  /** 被释放的快捷方式 ID，顺序用于 stagger。 */
  itemIds: string[]
}

export type BindDraggableItem = (
  panel: DesktopPanel,
  item: DesktopItem,
  position: DesktopPosition,
  getGridElement: () => HTMLElement | null,
) => {
  draggable: boolean
  onPointerDown: (event: ReactPointerEvent<HTMLElement>) => void
}

type DesktopGridItemProps = {
  /** 项目所属桌面面板。 */
  panel: DesktopPanel
  /** 当前桌面项目。 */
  item: DesktopItem
  /** 项目的逻辑网格位置。 */
  position: DesktopPosition
  /** 网格像素指标。 */
  metrics: SquareGridMetrics
  /** 当前桌面拖拽状态。 */
  dragState: DesktopDragState
  /** 图标全局外观配置。 */
  iconStyle: DesktopIconStyleConfig
  /** 绑定项目拖拽入口。 */
  bindDraggableItem: BindDraggableItem
  /** 所属网格元素引用。 */
  gridRef: RefObject<HTMLDivElement | null>
  /** 是否处于主页编辑模式。 */
  isHomeEditing: boolean
  /** 是否为当前活跃桌面。 */
  isPanelActive: boolean
  /** 文件夹释放散开动画。 */
  folderReleaseAnimation: FolderReleaseAnimation | null
  /** 判断刚结束拖拽后的点击是否应被忽略。 */
  shouldSuppressItemClick: () => boolean
  /** 打开文件夹。 */
  onOpenFolder: (folderId: string) => void
  /** 打开支持详情视图的小组件。 */
  onActivateWidget: (panelId: string, widgetId: string) => void
  /** 打开普通导航图标编辑弹窗。 */
  onEditShortcut: (panelId: string, shortcutId: string) => void
  /** 移除桌面项目。 */
  onRemoveItem: (panelId: string, itemId: string) => void
  /** 打开项目右键菜单。 */
  onItemContextMenu: (
    event: ReactMouseEvent<HTMLElement>,
    panel: DesktopPanel,
    item: DesktopItem,
  ) => void
}

/** 提取单个项目实际依赖的拖拽状态，隔离浮层坐标等逐帧更新。 */
const getRelevantDragState = (
  state: DesktopDragState,
  panelId: string,
  itemId: string,
) => ({
  isDraggingSource: state.isDragging && state.draggingItemId === itemId,
  hoverIntent:
    state.hoverIntent?.panelId === panelId && state.hoverIntent.targetItemId === itemId
      ? state.hoverIntent
      : null,
  swapPreview:
    state.swapPreview?.isReady === true &&
    state.swapPreview.panelId === panelId &&
    state.swapPreview.targetItemId === itemId
      ? state.swapPreview
      : null,
  pushPreviewPosition:
    state.pushPreview?.isReady === true && state.pushPreview.panelId === panelId
      ? state.pushPreview.moves[itemId]
      : undefined,
  layoutCommit:
    state.layoutCommit?.panelId === panelId &&
    (state.layoutCommit.sourceItemId === itemId ||
      state.layoutCommit.movedItemIds.includes(itemId))
      ? state.layoutCommit
      : null,
})

/** 比较逻辑位置的渲染字段是否一致。 */
const isSamePosition = (
  previous: DesktopPosition | undefined,
  next: DesktopPosition | undefined,
) =>
  previous === next ||
  (!!previous &&
    !!next &&
    previous.id === next.id &&
    previous.x === next.x &&
    previous.y === next.y &&
    previous.spanX === next.spanX &&
    previous.spanY === next.spanY)

/** 比较会影响项目视觉的 hover 状态。 */
const isSameHoverIntent = (
  previous: ReturnType<typeof getRelevantDragState>['hoverIntent'],
  next: ReturnType<typeof getRelevantDragState>['hoverIntent'],
) =>
  previous === next ||
  (!!previous &&
    !!next &&
    previous.zone === next.zone &&
    previous.isCenterHoverReady === next.isCenterHoverReady)

/** 比较会影响交换预览目标的状态。 */
const isSameSwapPreview = (
  previous: ReturnType<typeof getRelevantDragState>['swapPreview'],
  next: ReturnType<typeof getRelevantDragState>['swapPreview'],
) =>
  previous === next ||
  (!!previous &&
    !!next &&
    previous.isReady === next.isReady &&
    isSamePosition(previous.targetNextPosition, next.targetNextPosition))

/** 单个桌面项目渲染单元。 */
const DesktopGridItemView = ({
  panel,
  item,
  position,
  metrics,
  dragState,
  iconStyle,
  bindDraggableItem,
  gridRef,
  isHomeEditing,
  isPanelActive,
  folderReleaseAnimation,
  shouldSuppressItemClick,
  onOpenFolder,
  onActivateWidget,
  onEditShortcut,
  onRemoveItem,
  onItemContextMenu,
}: DesktopGridItemProps) => {
  const rect = getFootprintRect(position, metrics)
  const dragBindings = bindDraggableItem(panel, item, position, () => gridRef.current)
  const handleOpenCurrentFolder = useCallback(
    () => onOpenFolder(item.id),
    [item.id, onOpenFolder],
  )
  const relevantDragState = getRelevantDragState(dragState, panel.id, item.id)
  const { isDraggingSource, hoverIntent, swapPreview, pushPreviewPosition, layoutCommit } =
    relevantDragState
  const pushPreviewRect = pushPreviewPosition
    ? getFootprintRect(pushPreviewPosition, metrics)
    : null
  const swapPreviewRect = swapPreview
    ? getFootprintRect(swapPreview.targetNextPosition, metrics)
    : null
  const hoverOffset = swapPreviewRect || pushPreviewRect
    ? { x: 0, y: 0 }
    : getHoverOffset(hoverIntent?.zone ?? null)
  const layoutCommitOffset = layoutCommit
    ? layoutCommit.sourceItemId === item.id
      ? layoutCommit.sourceOffset
      : layoutCommit.movedOffsets[item.id]
    : null
  const isSettledLayoutCommitMovedItem =
    !!layoutCommit &&
    layoutCommit.sourceItemId !== item.id &&
    layoutCommitOffset?.x === 0 &&
    layoutCommitOffset.y === 0
  const shouldWiggle = isHomeEditing && item.type !== 'folder'
  const releaseAnimationIndex =
    folderReleaseAnimation?.panelId === panel.id
      ? folderReleaseAnimation.itemIds.indexOf(item.id)
      : -1
  const isReleaseAnimating = releaseAnimationIndex >= 0
  const releaseOriginRect =
    isReleaseAnimating && folderReleaseAnimation
      ? getFootprintRect(folderReleaseAnimation.originPosition, metrics)
      : null
  const releaseInitialOffset = releaseOriginRect
    ? { x: releaseOriginRect.left - rect.left, y: releaseOriginRect.top - rect.top }
    : null
  const settledLayout = {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  }
  const transition = isReleaseAnimating
    ? {
        duration: FOLDER_RELEASE_ANIMATION_DURATION,
        delay: releaseAnimationIndex * FOLDER_RELEASE_STAGGER,
        ease: ITEM_ANIMATION_EASE,
      }
    : isSettledLayoutCommitMovedItem
      ? { duration: 0 }
      : layoutCommit
        ? { duration: layoutCommit.durationMs / 1000, ease: ITEM_ANIMATION_EASE }
        : pushPreviewRect
          ? { duration: PUSH_PREVIEW_ANIMATION_DURATION, ease: ITEM_ANIMATION_EASE }
          : swapPreviewRect
            ? { duration: SWAP_PREVIEW_ANIMATION_DURATION, ease: ITEM_ANIMATION_EASE }
            : { duration: ITEM_DEFAULT_ANIMATION_DURATION, ease: ITEM_ANIMATION_EASE }

  return (
    <motion.button
      animate={{
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        opacity: isDraggingSource ? 0 : 1,
        scale: 1,
        x:
          (pushPreviewRect
            ? pushPreviewRect.left - rect.left
            : swapPreviewRect
              ? swapPreviewRect.left - rect.left
              : 0) + hoverOffset.x,
        y:
          (pushPreviewRect
            ? pushPreviewRect.top - rect.top
            : swapPreviewRect
              ? swapPreviewRect.top - rect.top
              : 0) + hoverOffset.y,
      }}
      className={cn(
        'group absolute z-10 flex min-h-0 flex-col items-center justify-start rounded-md text-white outline-none transition-colors',
        'focus-visible:ring-2 focus-visible:ring-white/70 select-none',
        dragBindings.draggable && !isReleaseAnimating && 'touch-none cursor-pointer',
        item.type === 'widget' && 'items-stretch justify-stretch p-0',
      )}
      initial={
        releaseInitialOffset
          ? { ...settledLayout, opacity: 1, scale: 1, ...releaseInitialOffset }
          : layoutCommitOffset
            ? { ...settledLayout, opacity: 1, scale: 1, ...layoutCommitOffset }
            : false
      }
      key={
        releaseInitialOffset && folderReleaseAnimation
          ? `${item.id}-${folderReleaseAnimation.id}`
          : layoutCommit
            ? `${item.id}-${layoutCommit.id}`
            : item.id
      }
      onClick={(event) => {
        if (isHomeEditing && item.type !== 'folder') {
          event.stopPropagation()
          if (item.type === 'shortcut') {
            onEditShortcut(panel.id, item.id)
          }
          return
        }
        if (shouldSuppressItemClick() || isReleaseAnimating) {
          event.preventDefault()
          event.stopPropagation()
          return
        }
        if (item.type === 'shortcut') {
          event.stopPropagation()
          openShortcut(item)
          return
        }
        if (item.type === 'widget') {
          event.stopPropagation()
          onActivateWidget(panel.id, item.id)
          return
        }
        if (item.type !== 'folder') return
        event.stopPropagation()
        onOpenFolder(item.id)
      }}
      onContextMenu={(event) => {
        if (isReleaseAnimating) {
          event.preventDefault()
          event.stopPropagation()
          return
        }
        onItemContextMenu(event, panel, item)
      }}
      data-desktop-item="true"
      onPointerDown={(event) => {
        if (isHomeEditing || isReleaseAnimating) return
        dragBindings.onPointerDown(event)
      }}
      transition={transition}
      type="button"
    >
      <motion.span
        animate={{ rotate: shouldWiggle ? [-1.2, 1.2, -1.2] : 0 }}
        className="relative flex h-full w-full min-h-0 flex-col items-center justify-start"
        transition={
          shouldWiggle
            ? { duration: 0.18, ease: 'easeInOut', repeat: Infinity }
            : { duration: 0.12 }
        }
      >
        {isHomeEditing && item.type !== 'folder' ? (
          <span
            aria-label={`移除${item.title}`}
            className="absolute right-1.5 top-0.5 z-20 flex size-5 items-center justify-center rounded-full bg-red-500 text-white shadow-lg shadow-black/30 transition-transform hover:scale-110"
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onRemoveItem(panel.id, item.id)
            }}
            onContextMenu={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
            onPointerDown={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              event.stopPropagation()
              onRemoveItem(panel.id, item.id)
            }}
            role="button"
            tabIndex={0}
          >
            <span className="i-lucide-minus text-[13px]" />
          </span>
        ) : null}
        {isHomeEditing && item.type === 'shortcut' ? (
          <span
            aria-label={`编辑${item.title}`}
            className="pointer-events-none absolute left-1.5 top-0.5 z-20 flex size-5 items-center justify-center rounded-full bg-background/92 text-foreground opacity-0 shadow-lg shadow-black/20 transition-[opacity,transform] hover:scale-110 group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100"
            onClick={(event) => {
              event.preventDefault()
              event.stopPropagation()
              onEditShortcut(panel.id, item.id)
            }}
            onContextMenu={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
            onPointerDown={(event) => {
              event.preventDefault()
              event.stopPropagation()
            }}
            onKeyDown={(event) => {
              if (event.key !== 'Enter' && event.key !== ' ') return
              event.preventDefault()
              event.stopPropagation()
              onEditShortcut(panel.id, item.id)
            }}
            role="button"
            tabIndex={0}
          >
            <span className="i-mdi-pencil-outline text-[13px]" />
          </span>
        ) : null}
        <DesktopItemContent
          isCenterHoverReady={hoverIntent?.isCenterHoverReady === true}
          isHomeEditing={isHomeEditing}
          isPanelActive={isPanelActive}
          iconStyle={iconStyle}
          item={item}
          metrics={metrics}
          onOpenFolder={item.type === 'folder' ? handleOpenCurrentFolder : undefined}
          position={position}
        />
      </motion.span>
    </motion.button>
  )
}

export const DesktopGridItem = memo(
  DesktopGridItemView,
  (previous, next) => {
    if (
      previous.panel !== next.panel ||
      previous.item !== next.item ||
      previous.position !== next.position ||
      previous.metrics !== next.metrics ||
      previous.iconStyle !== next.iconStyle ||
      previous.bindDraggableItem !== next.bindDraggableItem ||
      previous.gridRef !== next.gridRef ||
      previous.isHomeEditing !== next.isHomeEditing ||
      previous.isPanelActive !== next.isPanelActive ||
      previous.folderReleaseAnimation !== next.folderReleaseAnimation ||
      previous.shouldSuppressItemClick !== next.shouldSuppressItemClick ||
      previous.onOpenFolder !== next.onOpenFolder ||
      previous.onActivateWidget !== next.onActivateWidget ||
      previous.onEditShortcut !== next.onEditShortcut ||
      previous.onRemoveItem !== next.onRemoveItem ||
      previous.onItemContextMenu !== next.onItemContextMenu
    ) {
      return false
    }

    const previousState = getRelevantDragState(
      previous.dragState,
      previous.panel.id,
      previous.item.id,
    )
    const nextState = getRelevantDragState(next.dragState, next.panel.id, next.item.id)

    return (
      previousState.isDraggingSource === nextState.isDraggingSource &&
      isSameHoverIntent(previousState.hoverIntent, nextState.hoverIntent) &&
      isSameSwapPreview(previousState.swapPreview, nextState.swapPreview) &&
      isSamePosition(
        previousState.pushPreviewPosition,
        nextState.pushPreviewPosition,
      ) &&
      previousState.layoutCommit === nextState.layoutCommit
    )
  },
)

DesktopGridItem.displayName = 'DesktopGridItem'
