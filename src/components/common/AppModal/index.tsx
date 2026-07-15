import { AnimatePresence, motion, type TargetAndTransition } from 'framer-motion'
import {
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { createPortal } from 'react-dom'

import { useMaskCloseGuard } from '@/hooks/useMaskCloseGuard'
import { useDesktopInteractionStore } from '@/store/modules/desktop-interaction.store'
import { cn } from '@/utils'

const POINTER_ORIGIN_VALID_MS = 1500
const MODAL_ANIMATION_DURATION = 0.26

type ModalOrigin = 'pointer' | 'center'

type ModalOriginSnapshot =
  | {
      kind: 'point'
      x: number
      y: number
    }
  | {
      kind: 'center'
    }

export type AppModalProps = {
  /** 是否打开弹窗。 */
  open: boolean
  /** 关闭回调。 */
  onClose?: () => void
  /** 弹窗标题。 */
  title?: ReactNode
  /** 弹窗内容。 */
  children?: ReactNode
  /** 底部区域，传 false 时隐藏。 */
  footer?: ReactNode | false
  /** 弹窗类名。 */
  className?: string
  /** 内容区域类名。 */
  childrenClassName?: string
  /** 遮罩类名。 */
  maskClassName?: string
  /** 弹窗内联样式。 */
  style?: CSSProperties
  /** 动画起点。 */
  origin?: ModalOrigin
  /** 点击遮罩是否关闭。 */
  clickMaskToClose?: boolean
  /** 是否显示右上角关闭按钮。 */
  closeable?: boolean
  /** 关闭动画完成后的回调。 */
  afterClose?: () => void
}

export type AppModalShowProps = Omit<AppModalProps, 'open' | 'children'> & {
  /** 函数式调用内容。 */
  content?: ReactNode
}

const getHiddenState = (snapshot: ModalOriginSnapshot | null): TargetAndTransition => {
  if (typeof window === 'undefined') {
    return { opacity: 0, scale: 0.96 }
  }

  if (snapshot?.kind !== 'point') {
    return { opacity: 0, scale: 0.92, x: 0, y: 0 }
  }

  return {
    opacity: 0,
    scale: 0,
    x: snapshot.x - window.innerWidth / 2,
    y: snapshot.y - window.innerHeight / 2,
  }
}

/** 项目通用弹窗：只负责遮罩、Portal、开合动画和基础结构。 */
const AppModalComponent = ({
  open,
  onClose,
  title,
  children,
  footer = false,
  className,
  childrenClassName,
  maskClassName,
  style,
  origin = 'pointer',
  clickMaskToClose = true,
  closeable = true,
  afterClose,
}: AppModalProps) => {
  const modalPointer = useDesktopInteractionStore((state) => state.modalPointer)
  const previousOpenRef = useRef(false)
  const [mounted, setMounted] = useState(false)
  const [originSnapshot, setOriginSnapshot] = useState<ModalOriginSnapshot | null>(null)
  const maskCloseGuard = useMaskCloseGuard({
    enabled: clickMaskToClose,
    onClose: () => onClose?.(),
  })

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    const wasOpen = previousOpenRef.current
    if (open && !wasOpen) {
      const isFresh = modalPointer ? Date.now() - modalPointer.at < POINTER_ORIGIN_VALID_MS : false
      setOriginSnapshot(
        origin === 'pointer' && modalPointer && isFresh
          ? { kind: 'point', x: modalPointer.x, y: modalPointer.y }
          : { kind: 'center' },
      )
    }

    previousOpenRef.current = open
  }, [modalPointer, open, origin])

  useEffect(() => {
    if (!open || !closeable) return

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      onClose?.()
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => {
      window.removeEventListener('keydown', handleKeyDown)
    }
  }, [closeable, onClose, open])

  if (!mounted) return null

  const hiddenState = getHiddenState(originSnapshot)

  return createPortal(
    <AnimatePresence
      mode="wait"
      onExitComplete={() => {
        if (!open) afterClose?.()
      }}
    >
      {open ? (
        <motion.div
          animate={{ opacity: 1 }}
          className={cn(
            'fixed inset-0 z-50 flex items-center justify-center bg-black/34 px-4 py-8 backdrop-blur-[2px]',
            maskClassName,
          )}
          exit={{ opacity: 0 }}
          initial={{ opacity: 0 }}
          {...maskCloseGuard}
          transition={{ duration: 0.18 }}
        >
          <motion.div
            animate={{
              opacity: 1,
              scale: 1,
              x: 0,
              y: 0,
            }}
            className={cn(
              'relative max-h-[min(720px,calc(100vh-64px))] w-[min(92vw,640px)] overflow-hidden rounded-[28px] border border-border bg-popover text-popover-foreground shadow-2xl shadow-black/20',
              className,
            )}
            exit={hiddenState}
            initial={hiddenState}
            onClick={(event) => event.stopPropagation()}
            onWheel={(event) => event.stopPropagation()}
            style={style}
            transition={{
              type: 'spring',
              stiffness: 380,
              damping: 34,
              duration: MODAL_ANIMATION_DURATION,
            }}
          >
            {title ? (
              <div className="flex min-h-14 items-center px-6 pr-14 text-lg font-semibold">
                {title}
              </div>
            ) : null}
            {closeable ? (
              <button
                aria-label="关闭"
                className="absolute right-2 top-2 z-10 flex size-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
                onClick={onClose}
                type="button"
              >
                <span className="i-lucide-x text-2xl" />
              </button>
            ) : null}
            <div className={cn('max-h-[calc(100vh-180px)] overflow-y-auto px-6 pb-6', childrenClassName)}>
              {children}
            </div>
            {footer ? <div className="flex items-center justify-end gap-3 px-6 pb-6">{footer}</div> : null}
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )
}

const show = (props: AppModalShowProps = {}) => {
  const container = document.createElement('div')
  document.body.appendChild(container)

  const root: Root = createRoot(container)
  let isDestroyed = false
  let requestClose: (() => void) | null = null
  let pendingClose = false

  const destroy = () => {
    if (isDestroyed) return
    isDestroyed = true
    root.unmount()
    container.remove()
  }

  const Host = () => {
    const [open, setOpen] = useState(true)
    const { content, afterClose, onClose, ...restProps } = props

    useEffect(() => {
      requestClose = () => setOpen(false)
      if (pendingClose) {
        setOpen(false)
      }

      return () => {
        requestClose = null
      }
    }, [])

    const handleClose = () => {
      setOpen(false)
      onClose?.()
    }

    return (
      <AppModalComponent
        {...restProps}
        afterClose={() => {
          afterClose?.()
          destroy()
        }}
        onClose={handleClose}
        open={open}
        origin={props.origin ?? 'center'}
      >
        {content}
      </AppModalComponent>
    )
  }

  root.render(<Host />)

  return {
    close: () => {
      pendingClose = true
      requestClose?.()
    },
  }
}

export const AppModal = Object.assign(AppModalComponent, { show })
