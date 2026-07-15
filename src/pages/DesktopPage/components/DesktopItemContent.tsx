import { memo } from 'react'

import { DEFAULT_ICON_INNER_RADIUS } from '@/constants/desktop'
import {
  getDesktopItemGeometry,
  getVisualRadius,
  resolveItemRadiusRatio,
} from '@/lib/desktop-core'
import type {
  DesktopIconStyleConfig,
  DesktopItem,
  DesktopPosition,
} from '@/types/desktop'
import { cn } from '@/utils'
import { WidgetRenderer } from '@/widgets/runtime'

import type { SquareGridMetrics } from '../hooks/useSquareGridMetrics'
import {
  DesktopFolderPreview,
  isActionFolderPosition,
} from './DesktopFolderPreview'
import { DesktopIconGlyph, isImageIconConfig } from './DesktopIconGlyph'

type DesktopItemContentProps = {
  /** 桌面项目。 */
  item: DesktopItem
  /** 项目网格位置。 */
  position: DesktopPosition
  /** 正方形网格计算结果。 */
  metrics: SquareGridMetrics
  /** 是否是拖拽浮层。 */
  isOverlay?: boolean
  /** 是否显示中心合并意图。 */
  isCenterHoverReady?: boolean
  /** 图标全局外观配置。 */
  iconStyle?: DesktopIconStyleConfig
  /** 打开当前文件夹。大尺寸文件夹的更多入口使用。 */
  onOpenFolder?: () => void
  /** 是否处于编辑主页模式。 */
  isHomeEditing?: boolean
  /** 所属桌面是否活跃。 */
  isPanelActive?: boolean
}

const ICON_SIZE_TRANSITION =
  'left, top, width, height, border-radius, border-color, background-color, padding, transform'
const ICON_INNER_TRANSITION =
  'border-radius, background-color, color, opacity, padding, box-shadow'
const ICON_SIZE_TRANSITION_DURATION = '220ms'
const ICON_SIZE_TRANSITION_EASING = 'cubic-bezier(0.22, 1, 0.36, 1)'
const FOLDER_ACTION_PREVIEW_SLOT_RATIO = 0.68

type DesktopItemLabelProps = {
  title: string
  geometry: ReturnType<typeof getDesktopItemGeometry>
  isOverlay: boolean
  iconStyle?: DesktopIconStyleConfig
}

/** 图标、文件夹和组件共享同一套外部标签渲染。 */
const DesktopItemLabel = ({
  title,
  geometry,
  isOverlay,
  iconStyle,
}: DesktopItemLabelProps) => {
  if (!geometry.labelRect) return null
  return (
    <span
      className={cn(
        'absolute truncate px-1 text-center text-[12px] leading-none font-medium',
        iconStyle?.invertLabelColor
          ? 'text-black drop-shadow-[0_1px_2px_rgba(255,255,255,0.2)]'
          : 'text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.2)]',
        isOverlay && 'opacity-0',
      )}
      style={{
        left: geometry.labelRect.left - geometry.footprintRect.left,
        top: geometry.labelRect.top - geometry.footprintRect.top,
        width: geometry.labelRect.width,
        height: geometry.labelRect.height,
      }}
    >
      {title}
    </span>
  )
}

/** 桌面项目内容，供网格项和拖拽浮层复用。 */
const DesktopItemContentView = ({
  item,
  position,
  metrics,
  isOverlay = false,
  isCenterHoverReady = false,
  iconStyle,
  onOpenFolder,
  isHomeEditing = false,
  isPanelActive = false,
}: DesktopItemContentProps) => {
  if (item.type === 'widget') {
    const geometry = getDesktopItemGeometry(
      position,
      metrics,
      'widget',
      item.appearance,
    )
    const visualRect = geometry.visualRect
    const radius = getVisualRadius(
      visualRect,
      resolveItemRadiusRatio(item.appearance, iconStyle?.radiusRatio ?? 0.22),
    )
    return (
      <>
        <span
          className={cn(
            'absolute overflow-hidden',
            isOverlay && 'shadow-2xl shadow-black/30',
          )}
          style={{
            left: visualRect.left - geometry.footprintRect.left,
            top: visualRect.top - geometry.footprintRect.top,
            width: visualRect.width,
            height: visualRect.height,
            borderRadius: radius,
            opacity: (iconStyle?.opacity ?? 100) / 100,
          }}
        >
          <WidgetRenderer
            height={visualRect.height}
            isActive={isPanelActive}
            item={item}
            spanX={position.spanX}
            spanY={position.spanY}
            width={visualRect.width}
          />
        </span>
        <DesktopItemLabel
          geometry={geometry}
          iconStyle={iconStyle}
          isOverlay={isOverlay}
          title={item.title}
        />
      </>
    )
  }

  const geometry = getDesktopItemGeometry(
    position,
    metrics,
    item.type === 'folder' ? 'folder' : 'icon',
    item.appearance,
  )
  const iconRect = geometry.visualRect
  const folderActionSlotSize = Math.max(
    1,
    metrics.baseVisualSize * FOLDER_ACTION_PREVIEW_SLOT_RATIO,
  )
  const iconRadius = iconStyle
    ? getVisualRadius(
        iconRect,
        resolveItemRadiusRatio(item.appearance, iconStyle.radiusRatio),
      )
    : (item.icon.radius ?? 22)
  const iconOpacity = (iconStyle?.opacity ?? 100) / 100
  const intentPadding = isCenterHoverReady ? 5 : 0
  const isImageShortcutIcon =
    item.type === 'shortcut' && isImageIconConfig(item.icon)
  const hasIconShadow = item.icon.shadow ?? true
  const iconInnerRadius = item.icon.innerRadius ?? DEFAULT_ICON_INNER_RADIUS
  const hasActionFolderPreview =
    item.type === 'folder' && isActionFolderPosition(position)

  return (
    <>
      <span
        className={cn(
          'absolute flex shrink-0 items-center justify-center',
          !hasActionFolderPreview && 'active:scale-90',
          isOverlay && 'shadow-2xl shadow-black/30',
        )}
        style={{
          width: iconRect.width,
          height: iconRect.height,
          left: iconRect.left - geometry.footprintRect.left,
          top: iconRect.top - geometry.footprintRect.top,
          borderRadius: iconRadius,
          border: isCenterHoverReady
            ? '2px solid rgba(255,255,255,0.58)'
            : '2px solid transparent',
          background: isCenterHoverReady
            ? 'rgba(255,255,255,0.12)'
            : 'transparent',
          padding: intentPadding,
          transitionDuration: isOverlay ? '0ms' : ICON_SIZE_TRANSITION_DURATION,
          transitionProperty: ICON_SIZE_TRANSITION,
          transitionTimingFunction: ICON_SIZE_TRANSITION_EASING,
        }}
      >
        <span
          className={cn(
            'flex size-full items-center justify-center overflow-hidden',
            hasIconShadow && 'shadow-xl shadow-black/18',
            isOverlay && hasIconShadow && 'shadow-2xl shadow-black/30',
          )}
          style={{
            borderRadius: Math.max(0, iconRadius - intentPadding),
            background: item.icon.background,
            color: item.icon.color,
            opacity: iconOpacity,
            padding: item.type === 'folder' ? 0 : item.icon.padding,
            transitionDuration: isOverlay
              ? '0ms'
              : ICON_SIZE_TRANSITION_DURATION,
            transitionProperty: ICON_INNER_TRANSITION,
            transitionTimingFunction: ICON_SIZE_TRANSITION_EASING,
          }}
        >
          {item.type === 'folder' ? (
            <DesktopFolderPreview
              actionSlotSize={folderActionSlotSize}
              disabled={isHomeEditing || isOverlay}
              folder={item}
              iconStyle={iconStyle}
              onOpenFolder={onOpenFolder}
              position={position}
            />
          ) : (
            <span
              className="flex size-full items-center justify-center overflow-hidden"
              style={{
                borderRadius: iconInnerRadius,
                transitionDuration: isOverlay
                  ? '0ms'
                  : ICON_SIZE_TRANSITION_DURATION,
                transitionProperty: 'border-radius',
                transitionTimingFunction: ICON_SIZE_TRANSITION_EASING,
              }}
            >
              <DesktopIconGlyph
                className={isImageShortcutIcon ? 'size-full' : 'size-[72%]'}
                icon={item.icon}
                title={item.title}
              />
            </span>
          )}
        </span>
      </span>
      <DesktopItemLabel
        geometry={geometry}
        iconStyle={iconStyle}
        isOverlay={isOverlay}
        title={item.title}
      />
    </>
  )
}

export const DesktopItemContent = memo(DesktopItemContentView)

DesktopItemContent.displayName = 'DesktopItemContent'
