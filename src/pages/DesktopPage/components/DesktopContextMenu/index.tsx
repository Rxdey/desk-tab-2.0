import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { cn } from '@/utils'

export type DesktopContextMenuItem = {
  /** 菜单项唯一标识。 */
  key: string
  /** 菜单项文本。 */
  label: string
  /** Iconify 图标类名。 */
  icon?: string
  /** 是否是危险操作。 */
  danger?: boolean
  /** 是否禁用。 */
  disabled?: boolean
  /** 点击菜单项。 */
  onSelect?: () => void
  /** 子菜单项。 */
  children?: DesktopContextMenuItem[]
}

export type DesktopContextMenuState = {
  /** 菜单左上角 x 坐标。 */
  x: number
  /** 菜单左上角 y 坐标。 */
  y: number
  /** 菜单项。 */
  items: DesktopContextMenuItem[]
}

type DesktopContextMenuProps = {
  /** 当前菜单状态。 */
  menu: DesktopContextMenuState | null
  /** 关闭菜单。 */
  onClose: () => void
}

const MENU_WIDTH = 208
const SUBMENU_WIDTH = 176
const MENU_MAX_HEIGHT = 420
const WINDOW_PADDING = 10

/** 桌面右键菜单，使用固定坐标渲染，避免和桌面拖拽/3D 预览耦合。 */
export const DesktopContextMenu = ({ menu, onClose }: DesktopContextMenuProps) => {
  const menuRef = useRef<HTMLDivElement | null>(null)
  const itemRefMap = useRef(new Map<string, HTMLButtonElement>())
  const [mounted, setMounted] = useState(false)
  const [activeSubmenuKey, setActiveSubmenuKey] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!menu) return
    setActiveSubmenuKey(null)

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target
      if (target instanceof Node && menuRef.current?.contains(target)) return
      onClose()
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('wheel', onClose, { passive: true })
    window.addEventListener('resize', onClose)

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('wheel', onClose)
      window.removeEventListener('resize', onClose)
    }
  }, [menu, onClose])

  const position = useMemo(() => {
    if (!menu || typeof window === 'undefined') {
      return { left: 0, top: 0 }
    }

    return {
      left: Math.min(menu.x, window.innerWidth - MENU_WIDTH - WINDOW_PADDING),
      top: Math.min(menu.y, window.innerHeight - MENU_MAX_HEIGHT - WINDOW_PADDING),
    }
  }, [menu])

  const activeSubmenuItem =
    menu?.items.find((item) => item.key === activeSubmenuKey && item.children?.length) ??
    null
  const submenuPosition = useMemo(() => {
    if (!activeSubmenuItem || typeof window === 'undefined') {
      return { left: 0, top: 0 }
    }

    const triggerElement = itemRefMap.current.get(activeSubmenuItem.key)
    const triggerRect = triggerElement?.getBoundingClientRect()
    if (!triggerRect) return { left: 0, top: 0 }

    const shouldOpenLeft =
      triggerRect.right + SUBMENU_WIDTH + WINDOW_PADDING > window.innerWidth
    const left = shouldOpenLeft
      ? triggerRect.left - SUBMENU_WIDTH - 6
      : triggerRect.right + 6

    return {
      left: Math.max(WINDOW_PADDING, left),
      top: Math.min(
        triggerRect.top - 6,
        window.innerHeight - MENU_MAX_HEIGHT - WINDOW_PADDING,
      ),
    }
  }, [activeSubmenuItem])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {menu ? (
        <motion.div
          animate={{ opacity: 1, scale: 1, y: 0 }}
          className="fixed z-[80] min-w-52 rounded-xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-xl"
          exit={{ opacity: 0, scale: 0.96, y: -4 }}
          initial={{ opacity: 0, scale: 0.96, y: -4 }}
          onContextMenu={(event) => event.preventDefault()}
          ref={menuRef}
          style={{
            left: Math.max(WINDOW_PADDING, position.left),
            top: Math.max(WINDOW_PADDING, position.top),
            width: MENU_WIDTH,
            maxHeight: MENU_MAX_HEIGHT,
          }}
          transition={{ duration: 0.14, ease: [0.22, 1, 0.36, 1] }}
        >
          {menu.items.map((item) =>
            item.key.startsWith('separator') ? (
              <div
                className="my-1 h-px bg-border"
                key={item.key}
              />
            ) : (
              <button
                className={cn(
                  'flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left transition-colors',
                  item.disabled
                    ? 'cursor-not-allowed text-muted-foreground/45'
                    : 'text-popover-foreground hover:bg-accent hover:text-accent-foreground',
                  activeSubmenuKey === item.key &&
                    !item.disabled &&
                    'bg-accent text-accent-foreground',
                  item.danger && !item.disabled && 'text-destructive hover:bg-destructive/12 hover:text-destructive',
                )}
                disabled={item.disabled}
                key={item.key}
                onClick={() => {
                  if (item.disabled) return
                  if (item.children?.length) return
                  onClose()
                  item.onSelect?.()
                }}
                onPointerEnter={() => {
                  setActiveSubmenuKey(item.children?.length && !item.disabled ? item.key : null)
                }}
                ref={(element) => {
                  if (element) {
                    itemRefMap.current.set(item.key, element)
                    return
                  }

                  itemRefMap.current.delete(item.key)
                }}
                type="button"
              >
                {item.icon ? (
                  <span className={cn('text-base', item.icon)} />
                ) : (
                  <span className="size-4" />
                )}
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {item.children?.length ? (
                  <span className="i-lucide-chevron-right text-sm opacity-70" />
                ) : null}
              </button>
            ),
          )}
          {activeSubmenuItem ? (
            <motion.div
              animate={{ opacity: 1, scale: 1, x: 0 }}
              className="fixed z-[81] rounded-xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-xl"
              initial={{ opacity: 0, scale: 0.98, x: -4 }}
              onPointerEnter={() => setActiveSubmenuKey(activeSubmenuItem.key)}
              style={{
                left: submenuPosition.left,
                top: Math.max(WINDOW_PADDING, submenuPosition.top),
                width: SUBMENU_WIDTH,
                maxHeight: MENU_MAX_HEIGHT,
              }}
              transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
            >
              {activeSubmenuItem.children?.map((child) =>
                child.key.startsWith('separator') ? (
                  <div
                    className="my-1 h-px bg-border"
                    key={child.key}
                  />
                ) : (
                  <button
                    className={cn(
                      'flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left transition-colors',
                      child.disabled
                        ? 'cursor-not-allowed text-muted-foreground/45'
                        : 'text-popover-foreground hover:bg-accent hover:text-accent-foreground',
                      child.danger &&
                        !child.disabled &&
                        'text-destructive hover:bg-destructive/12 hover:text-destructive',
                    )}
                    disabled={child.disabled}
                    key={child.key}
                    onClick={() => {
                      if (child.disabled) return
                      onClose()
                      child.onSelect?.()
                    }}
                    type="button"
                  >
                    {child.icon ? (
                      <span className={cn('text-base', child.icon)} />
                    ) : (
                      <span className="size-4" />
                    )}
                    <span className="min-w-0 flex-1 truncate">{child.label}</span>
                  </button>
                ),
              )}
            </motion.div>
          ) : null}
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
