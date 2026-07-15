import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
} from 'react'

import type {
  DesktopIconStyleConfig,
  ShortcutItem,
} from '@/types/desktop'
import { resolveItemRadiusRatio } from '@/lib/desktop-core'
import { cn } from '@/utils'

import { DesktopIconGlyph, isImageIconConfig } from '../DesktopIconGlyph'
import { openShortcut } from '../../utils/shortcut-navigation'
import type { FolderPreviewLayout } from './layout'
import {
  getFolderShortcutInnerRadiusRatio,
  getFolderShortcutPaddingRatio,
} from './visual-style'

type ShortcutPreviewIconProps = {
  /** 快捷方式项目。 */
  shortcut: ShortcutItem
  /** 图标全局外观配置。 */
  iconStyle?: DesktopIconStyleConfig
  /** 是否允许直接打开快捷方式。 */
  interactive?: boolean
  /** 是否使用大文件夹内的小图标尺寸。 */
  compact?: boolean
  /** 是否禁用点击反馈和行为。 */
  disabled?: boolean
}

type MoreFolderCellProps = {
  /** 更多九宫格预览用的剩余快捷方式。 */
  shortcuts: ShortcutItem[]
  /** 是否禁用点击。 */
  disabled: boolean
  /** 当前预览布局。 */
  variant: FolderPreviewLayout['variant']
  /** 点击更多。 */
  onOpenFolder?: () => void
  /** 图标全局外观配置。 */
  iconStyle?: DesktopIconStyleConfig
}

const getPreviewIconRadius = (
  shortcut: ShortcutItem | undefined,
  iconStyle?: DesktopIconStyleConfig,
) => {
  if (!iconStyle) return '28%'
  return `${Math.round(resolveItemRadiusRatio(shortcut?.appearance, iconStyle.radiusRatio) * 100)}%`
}

const getPreviewIconPadding = (shortcut: ShortcutItem) =>
  `${getFolderShortcutPaddingRatio(shortcut.icon) * 100}%`

const getPreviewInnerRadius = (shortcut: ShortcutItem) =>
  `${getFolderShortcutInnerRadiusRatio(shortcut.icon) * 100}%`

const stopPreviewPointer = (event: ReactPointerEvent<HTMLSpanElement>) => {
  event.stopPropagation()
}

const stopPreviewContextMenu = (event: ReactMouseEvent<HTMLSpanElement>) => {
  event.preventDefault()
  event.stopPropagation()
}

export const ShortcutPreviewIcon = ({
  shortcut,
  iconStyle,
  interactive = false,
  compact = false,
  disabled = false,
}: ShortcutPreviewIconProps) => {
  const handleClick = (event: ReactMouseEvent<HTMLSpanElement>) => {
    if (!interactive) return

    event.preventDefault()
    event.stopPropagation()
    if (disabled) return

    openShortcut(shortcut)
  }

  return (
    <span
      className={cn(
        'flex items-center justify-center overflow-hidden transition-transform',
        compact ? 'size-[var(--folder-preview-icon-size)] shrink-0' : 'size-full',
        shortcut.icon.shadow !== false && 'shadow-sm shadow-black/20',
        interactive && !disabled && 'cursor-pointer active:scale-95',
      )}
      data-folder-preview-action={interactive ? 'true' : undefined}
      onClick={interactive ? handleClick : undefined}
      onContextMenu={interactive ? stopPreviewContextMenu : undefined}
      onPointerDown={interactive ? stopPreviewPointer : undefined}
      style={{
        borderRadius: getPreviewIconRadius(shortcut, iconStyle),
        background: shortcut.icon.background,
        color: shortcut.icon.color,
      }}
      title={interactive ? shortcut.title : undefined}
    >
      <span
        className="flex size-full items-center justify-center"
        style={{ padding: getPreviewIconPadding(shortcut) }}
      >
        <span
          className="flex size-full items-center justify-center overflow-hidden"
          style={{ borderRadius: getPreviewInnerRadius(shortcut) }}
        >
          <DesktopIconGlyph
            className={isImageIconConfig(shortcut.icon) ? 'size-full' : 'size-[82%]'}
            icon={shortcut.icon}
            title={shortcut.title}
          />
        </span>
      </span>
    </span>
  )
}

export const EmptyFolderIcon = () => (
  <span className="flex size-full items-center justify-center">
    <span className="i-lucide-folder size-[66%] text-white/92 drop-shadow-[0_2px_6px_rgba(0,0,0,0.18)]" />
  </span>
)

export const MoreFolderCell = ({
  shortcuts,
  disabled,
  variant,
  onOpenFolder,
  iconStyle,
}: MoreFolderCellProps) => {
  const isActionVariant = variant === 'row' || variant === 'column'
  const handleClick = (event: ReactMouseEvent<HTMLSpanElement>) => {
    event.preventDefault()
    event.stopPropagation()
    if (disabled) return

    onOpenFolder?.()
  }

  return (
    <span
      className={cn(
        'grid size-[var(--folder-preview-icon-size)] shrink-0 grid-cols-3 grid-rows-3 transition-transform',
        isActionVariant
          ? 'gap-[5%] bg-white/24 p-[9%] shadow-sm shadow-black/16'
          : 'gap-[8%] bg-white/18 p-[16%]',
        !disabled && 'cursor-pointer active:scale-95',
      )}
      data-folder-preview-action={isActionVariant ? 'true' : undefined}
      onClick={handleClick}
      onContextMenu={stopPreviewContextMenu}
      onPointerDown={stopPreviewPointer}
      title="更多"
      style={{ borderRadius: getPreviewIconRadius(undefined, iconStyle) }}
    >
      {Array.from({ length: 9 }).map((_, index) => {
        const shortcut = shortcuts[index]

        return (
          <span
            className="flex size-full items-center justify-center overflow-hidden bg-white/22"
            key={shortcut?.id ?? `more-empty-${index}`}
            style={
              shortcut
                ? {
                    background: shortcut.icon.background,
                    borderRadius: getPreviewIconRadius(shortcut, iconStyle),
                    color: shortcut.icon.color,
                  }
                : { borderRadius: getPreviewIconRadius(undefined, iconStyle) }
            }
          >
            {shortcut ? (
              <span
                className="flex size-full items-center justify-center"
                style={{ padding: getPreviewIconPadding(shortcut) }}
              >
                <span
                  className="flex size-full items-center justify-center overflow-hidden"
                  style={{ borderRadius: getPreviewInnerRadius(shortcut) }}
                >
                  <DesktopIconGlyph
                    className={isImageIconConfig(shortcut.icon) ? 'size-full' : 'size-[78%]'}
                    icon={shortcut.icon}
                    title={shortcut.title}
                  />
                </span>
              </span>
            ) : null}
          </span>
        )
      })}
    </span>
  )
}
