import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import ColorSwatchPicker from '@/components/ColorSwatchPicker'
import { DEFAULT_FOLDER_ICON_BACKGROUND } from '@/constants/desktop'

export type DesktopFolderColorTarget = {
  /** 弹层左上角 x 坐标。 */
  x: number
  /** 弹层左上角 y 坐标。 */
  y: number
  /** 所属桌面面板 ID。 */
  panelId: string
  /** 文件夹 ID。 */
  folderId: string
  /** 当前颜色。 */
  color: string
}

type DesktopFolderColorPopoverProps = {
  /** 当前颜色面板目标。 */
  target: DesktopFolderColorTarget | null
  /** 颜色变化。 */
  onChange: (panelId: string, folderId: string, color: string) => void
  /** 关闭颜色面板。 */
  onClose: () => void
}

const POPOVER_WIDTH = 236
const POPOVER_HEIGHT = 140
const WINDOW_PADDING = 10
const FOLDER_COLOR_PRESETS = [
  DEFAULT_FOLDER_ICON_BACKGROUND,
  '#ffffff',
  '#000000',
  '#ef4444',
  '#f59e0b',
  '#10b981',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
] as const

/** 文件夹颜色选择面板，仅更新桌面图标背景色。 */
export const DesktopFolderColorPopover = ({
  target,
  onChange,
  onClose,
}: DesktopFolderColorPopoverProps) => {
  const popoverRef = useRef<HTMLDivElement | null>(null)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!target) return

    const handlePointerDown = (event: PointerEvent) => {
      const eventTarget = event.target
      if (eventTarget instanceof Node && popoverRef.current?.contains(eventTarget)) {
        return
      }
      if (
        eventTarget instanceof HTMLElement &&
        eventTarget.closest('[data-color-picker-popover]')
      ) {
        return
      }
      onClose()
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', onClose)

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', onClose)
    }
  }, [onClose, target])

  const position = useMemo(() => {
    if (!target || typeof window === 'undefined') {
      return { left: 0, top: 0 }
    }

    return {
      left: Math.max(
        WINDOW_PADDING,
        Math.min(target.x, window.innerWidth - POPOVER_WIDTH - WINDOW_PADDING),
      ),
      top: Math.max(
        WINDOW_PADDING,
        Math.min(target.y, window.innerHeight - POPOVER_HEIGHT - WINDOW_PADDING),
      ),
    }
  }, [target])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {target ? (
        <motion.div
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="fixed z-[82] w-[236px] rounded-xl border border-border bg-popover p-3 text-popover-foreground shadow-xl"
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          onContextMenu={(event) => event.preventDefault()}
          ref={popoverRef}
          style={{
            left: position.left,
            top: position.top,
          }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="mb-2 flex items-center justify-between gap-3">
            <div className="text-xs font-medium text-muted-foreground">文件夹颜色</div>
            <button
              className="flex h-7 items-center gap-1 rounded-md px-2 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
              onClick={() =>
                onChange(
                  target.panelId,
                  target.folderId,
                  DEFAULT_FOLDER_ICON_BACKGROUND,
                )
              }
              type="button"
            >
              <span className="i-solar-history-broken text-sm" />
              重置
            </button>
          </div>
          <ColorSwatchPicker
            className="mt-0"
            onChange={(color) => onChange(target.panelId, target.folderId, color)}
            presetColors={FOLDER_COLOR_PRESETS}
            value={target.color}
          />
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
