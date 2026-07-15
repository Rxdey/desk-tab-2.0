import { motion } from 'framer-motion'
import {
  useCallback,
  useRef,
  type MouseEvent as ReactMouseEvent,
} from 'react'

import { getDesktopItemGeometry } from '@/lib/desktop-core'
import type {
  DesktopIconStyleConfig,
  DesktopItem,
  DesktopPanel,
} from '@/types/desktop'
import { cn } from '@/utils'

import { DesktopGridItem, type BindDraggableItem } from './DesktopGridItem'
import { DesktopGridLines } from './DesktopGridLines'
import type { FolderReleaseAnimation } from './DesktopGridItem'
import type { DesktopDragState } from '../hooks/useDesktopDrag'
import type { SquareGridMetrics } from '../hooks/useSquareGridMetrics'

export type { FolderReleaseAnimation } from './DesktopGridItem'

type DesktopGridProps = {
  /** 当前桌面面板。 */
  panel: DesktopPanel
  /** 正方形网格计算结果。 */
  metrics: SquareGridMetrics
  /** 拖拽状态。 */
  dragState: DesktopDragState
  /** 图标全局外观配置。 */
  iconStyle: DesktopIconStyleConfig
  /** 绑定桌面项拖拽事件。 */
  bindDraggableItem: BindDraggableItem
  /** 注册桌面网格元素，供外部来源拖拽接管。 */
  registerGridElement: (panelId: string, element: HTMLElement | null) => void
  /** 打开文件夹。 */
  onOpenFolder: (folderId: string) => void
  /** 打开支持详情视图的小组件。 */
  onActivateWidget: (panelId: string, widgetId: string) => void
  /** 打开普通导航图标编辑弹窗。 */
  onEditShortcut: (panelId: string, shortcutId: string) => void
  /** 是否应忽略刚结束拖拽后浏览器补发的 click。 */
  shouldSuppressItemClick: () => boolean
  /** 是否显示桌面网格辅助线。 */
  showGridLines: boolean
  /** 是否处于编辑主页模式。 */
  isHomeEditing: boolean
  /** 是否为当前活跃桌面。 */
  isPanelActive: boolean
  /** 移除桌面项目。 */
  onRemoveItem: (panelId: string, itemId: string) => void
  /** 打开桌面项目右键菜单。 */
  onItemContextMenu: (
    event: ReactMouseEvent<HTMLElement>,
    panel: DesktopPanel,
    item: DesktopItem,
  ) => void
  /** 文件夹释放散开动画状态。 */
  folderReleaseAnimation: FolderReleaseAnimation | null
}

/** 桌面网格展示层，只处理容器、投影与项目编排。 */
export const DesktopGrid = ({
  panel,
  metrics,
  dragState,
  iconStyle,
  bindDraggableItem,
  registerGridElement,
  onOpenFolder,
  onActivateWidget,
  onEditShortcut,
  shouldSuppressItemClick,
  showGridLines,
  isHomeEditing,
  isPanelActive,
  onRemoveItem,
  onItemContextMenu,
  folderReleaseAnimation,
}: DesktopGridProps) => {
  const gridRef = useRef<HTMLDivElement | null>(null)
  const setGridRef = useCallback((element: HTMLDivElement | null) => {
    gridRef.current = element
    registerGridElement(panel.id, element)
  }, [panel.id, registerGridElement])
  const draggedItem = dragState.overlay?.item
  const targetRect = dragState.dropTarget?.panelId === panel.id
    ? getDesktopItemGeometry(
        dragState.dropTarget.position,
        metrics,
        draggedItem?.type === 'widget'
          ? 'widget'
          : draggedItem?.type === 'folder'
            ? 'folder'
            : 'icon',
        draggedItem?.appearance,
      ).visualRect
    : null

  return (
    <div
      className="relative shrink-0"
      ref={setGridRef}
      style={{
        width: metrics.gridWidth,
        height: metrics.gridHeight,
      }}
    >
      <DesktopGridLines
        iconStyle={iconStyle}
        metrics={metrics}
        visible={showGridLines}
      />

      {dragState.isDragging &&
      dragState.dropTarget?.panelId === panel.id &&
      targetRect ? (
        <motion.div
          animate={{
            x: targetRect.left,
            y: targetRect.top,
            width: targetRect.width,
            height: targetRect.height,
          }}
          className={cn(
            'pointer-events-none absolute left-0 top-0 z-0 transition-colors',
            dragState.dropTarget.valid
              ? 'bg-white/60'
              : 'bg-red-500/14',
          )}
          initial={false}
          style={{
            width: targetRect.width,
            height: targetRect.height,
            borderRadius: dragState.dropTarget.radius,
          }}
          transition={{
            type: 'spring',
            stiffness: 220,
            damping: 30,
            mass: 0.8,
          }}
        />
      ) : null}

      {panel.items.map((item) => {
        const position = panel.positions[item.id]
        if (!position) return null

        return (
          <DesktopGridItem
            bindDraggableItem={bindDraggableItem}
            dragState={dragState}
            folderReleaseAnimation={folderReleaseAnimation}
            gridRef={gridRef}
            iconStyle={iconStyle}
            isHomeEditing={isHomeEditing}
            isPanelActive={isPanelActive}
            item={item}
            key={item.id}
            metrics={metrics}
            onItemContextMenu={onItemContextMenu}
            onActivateWidget={onActivateWidget}
            onEditShortcut={onEditShortcut}
            onOpenFolder={onOpenFolder}
            onRemoveItem={onRemoveItem}
            panel={panel}
            position={position}
            shouldSuppressItemClick={shouldSuppressItemClick}
          />
        )
      })}
    </div>
  )
}
