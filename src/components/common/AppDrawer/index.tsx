import { AnimatePresence, motion, type Variants } from 'framer-motion'
import { X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'

import { useMaskCloseGuard } from '@/hooks/useMaskCloseGuard'
import { cn } from '@/utils'

export type AppDrawerPlacement = 'left' | 'right' | 'bottom'
export type AppDrawerTone = 'dark' | 'light'

export type AppDrawerProps = {
  /** 是否打开抽屉。 */
  open: boolean
  /** 开合状态变化。 */
  onOpenChange: (open: boolean) => void
  /** 抽屉标题。 */
  title?: ReactNode
  /** 抽屉内容。 */
  children?: ReactNode
  /** 抽屉弹出方向。 */
  placement?: AppDrawerPlacement
  /** 配置菜单色调，后续可接亮色/暗色设置。 */
  tone?: AppDrawerTone
  /** 抽屉类名。 */
  className?: string
  /** 内容类名。 */
  childrenClassName?: string
  /** 遮罩类名。 */
  maskClassName?: string
  /** 抽屉内联样式。 */
  style?: CSSProperties
  /** 点击遮罩是否关闭。 */
  clickMaskToClose?: boolean
  /** 是否显示右上角关闭按钮。 */
  closeable?: boolean
  /** 是否锁定 body 滚动。 */
  lockScroll?: boolean
}

const DRAWER_TRANSITION = {
  type: 'spring',
  stiffness: 360,
  damping: 36,
  mass: 0.9,
} as const

const drawerVariants: Record<AppDrawerPlacement, Variants> = {
  left: {
    hidden: { x: '-100%', opacity: 1 },
    visible: { x: 0, opacity: 1 },
  },
  right: {
    hidden: { x: '100%', opacity: 1 },
    visible: { x: 0, opacity: 1 },
  },
  bottom: {
    hidden: { y: '100%', opacity: 1 },
    visible: { y: 0, opacity: 1 },
  },
}

const placementClassName: Record<AppDrawerPlacement, string> = {
  left: 'left-0 top-0 h-full w-[min(430px,calc(100vw-28px))]',
  right: 'right-0 top-0 h-full w-[min(430px,calc(100vw-28px))]',
  bottom: 'bottom-0 left-0 max-h-[min(720px,calc(100vh-28px))] w-full rounded-t-[26px]',
}

const toneClassName: Record<AppDrawerTone, string> = {
  dark: [
    'border-white/12 bg-zinc-950/88 text-white shadow-black/42',
    '[--drawer-muted:rgba(255,255,255,0.58)]',
    '[--drawer-soft:rgba(255,255,255,0.08)]',
    '[--drawer-active:rgba(255,255,255,0.14)]',
    '[--drawer-border:rgba(255,255,255,0.1)]',
  ].join(' '),
  light: [
    'border-zinc-950/10 bg-white/90 text-zinc-950 shadow-zinc-950/18',
    '[--drawer-muted:rgba(39,39,42,0.62)]',
    '[--drawer-soft:rgba(24,24,27,0.06)]',
    '[--drawer-active:rgba(24,24,27,0.1)]',
    '[--drawer-border:rgba(24,24,27,0.1)]',
  ].join(' '),
}

/** 项目通用抽屉：负责 Portal、遮罩、方向动画和滚动锁。 */
export const AppDrawer = ({
  open,
  onOpenChange,
  title,
  children,
  placement = 'right',
  tone = 'light',
  className,
  childrenClassName,
  maskClassName,
  style,
  clickMaskToClose = true,
  closeable = true,
  lockScroll = true,
}: AppDrawerProps) => {
  const [mounted, setMounted] = useState(false)
  const maskCloseGuard = useMaskCloseGuard({
    enabled: clickMaskToClose,
    onClose: () => onOpenChange(false),
  })

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open || !closeable) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      onOpenChange(false)
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [closeable, onOpenChange, open])

  useEffect(() => {
    if (!open || !lockScroll) return

    const originalOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.body.style.overflow = originalOverflow
    }
  }, [lockScroll, open])

  const variants = useMemo(() => drawerVariants[placement], [placement])

  if (!mounted) return null

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          animate={{ opacity: 1 }}
          className={cn('fixed inset-0 z-50 bg-black/18', maskClassName)}
          exit={{ opacity: 0.3 }}
          initial={{ opacity: 0.3 }}
          {...maskCloseGuard}
          transition={{ duration: 0.18 }}
        >
          <motion.aside
            animate="visible"
            className={cn(
              'fixed flex min-h-0 flex-col overflow-hidden border shadow-2xl backdrop-blur-2xl',
              placement !== 'bottom' && 'rounded-none',
              placementClassName[placement],
              toneClassName[tone],
              className,
            )}
            data-tone={tone}
            exit="hidden"
            initial="hidden"
            onClick={(event) => event.stopPropagation()}
            onWheel={(event) => event.stopPropagation()}
            style={style}
            transition={DRAWER_TRANSITION}
            variants={variants}
          >
            {(title || closeable) ? (
              <div className="flex h-16 shrink-0 items-center justify-between gap-3 border-b border-[color:var(--drawer-border)] px-5">
                <div className="min-w-0 text-base font-semibold">{title}</div>
                {closeable ? (
                  <button
                    aria-label="关闭设置"
                    className="flex size-8 shrink-0 items-center justify-center rounded-md text-[color:var(--drawer-muted)] transition-colors hover:bg-[color:var(--drawer-soft)] hover:text-current"
                    onClick={() => onOpenChange(false)}
                    type="button"
                  >
                    <X className="size-4" />
                  </button>
                ) : null}
              </div>
            ) : null}
            <div className={cn('min-h-0 flex-1 overflow-y-auto', childrenClassName)}>
              {children}
            </div>
          </motion.aside>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}
