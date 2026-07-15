import { motion } from 'framer-motion'
import { memo, useEffect, useRef, useState } from 'react'

import type { PageSwitchDirection } from '../hooks/useDesktopDrag'
import { cn } from '@/utils'

const HOVER_SWITCH_DELAY_MS = 520

type DesktopDragPageSwitchZoneProps = {
  /** 是否处于桌面拖拽态。 */
  isDragging: boolean
  /** 是否允许切换到上一页。 */
  canSwitchPrevious: boolean
  /** 是否允许切换到下一页。 */
  canSwitchNext: boolean
  /** 触发切换。 */
  onSwitch: (direction: PageSwitchDirection) => boolean
}

type SwitchZoneProps = {
  /** 切换方向。 */
  direction: PageSwitchDirection
  /** 是否可用。 */
  enabled: boolean
  /** 是否处于 hover 高亮。 */
  active: boolean
  /** 是否处于桌面拖拽态。 */
  isDragging: boolean
  /** 指针进入。 */
  onPointerEnter: (direction: PageSwitchDirection, enabled: boolean) => void
  /** 指针离开。 */
  onPointerLeave: (direction: PageSwitchDirection) => void
  /** 点击切换。 */
  onClick: (direction: PageSwitchDirection, enabled: boolean) => void
}

const SwitchZone = ({
  direction,
  enabled,
  active,
  isDragging,
  onPointerEnter,
  onPointerLeave,
  onClick,
}: SwitchZoneProps) => {
  const isPrevious = direction === 'previous'

  return (
    <motion.div
      animate={{
        opacity: enabled ? 1 : 0.18,
        backgroundColor: active && isDragging ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0)',
      }}
      className={cn(
        'fixed top-0 z-40 flex h-screen w-24 items-center justify-center text-white transition-colors',
        isPrevious ? 'left-0' : 'right-0',
        enabled ? 'pointer-events-auto' : 'pointer-events-none',
      )}
      initial={false}
      onClick={() => onClick(direction, enabled)}
      onPointerEnter={() => onPointerEnter(direction, enabled)}
      onPointerLeave={() => onPointerLeave(direction)}
      transition={{ duration: 0.18, ease: 'easeOut' }}
    >
      <motion.div
        animate={{
          scale: active && isDragging ? 1.04 : 1,
          x: active ? (isPrevious ? -2 : 2) : 0,
        }}
        className="flex h-32 w-full items-center justify-center"
        transition={{ duration: 0.18, ease: 'easeOut' }}
      >
        <span
          aria-hidden="true"
          className={cn(
            'text-4xl cursor-pointer',
            isPrevious ? 'i-lucide-chevron-left' : 'i-lucide-chevron-right',
          )}
        />
      </motion.div>
    </motion.div>
  )
}

/** 拖拽跨桌面切换区域，只负责 hover 计时和视觉反馈。 */
export const DesktopDragPageSwitchZone = memo(({
  isDragging,
  canSwitchPrevious,
  canSwitchNext,
  onSwitch,
}: DesktopDragPageSwitchZoneProps) => {
  const [activeDirection, setActiveDirection] = useState<PageSwitchDirection | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const triggeredDirectionRef = useRef<PageSwitchDirection | null>(null)

  const clearHoverTimer = () => {
    if (!timerRef.current) return

    clearTimeout(timerRef.current)
    timerRef.current = null
  }

  useEffect(
    () => () => {
      clearHoverTimer()
    },
    [],
  )

  useEffect(() => {
    if (isDragging) return

    clearHoverTimer()
    setActiveDirection(null)
    triggeredDirectionRef.current = null
  }, [isDragging])

  const handlePointerEnter = (direction: PageSwitchDirection, enabled: boolean) => {
    if (!isDragging || !enabled || triggeredDirectionRef.current === direction) return

    clearHoverTimer()
    setActiveDirection(direction)
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      triggeredDirectionRef.current = direction
      setActiveDirection(null)
      onSwitch(direction)
    }, HOVER_SWITCH_DELAY_MS)
  }

  const handlePointerLeave = (direction: PageSwitchDirection) => {
    clearHoverTimer()
    setActiveDirection((currentDirection) =>
      currentDirection === direction ? null : currentDirection,
    )
    if (triggeredDirectionRef.current === direction) {
      triggeredDirectionRef.current = null
    }
  }

  const handleClick = (direction: PageSwitchDirection, enabled: boolean) => {
    if (!enabled || isDragging) return
    onSwitch(direction)
  }

  return (
    <>
      <SwitchZone
        active={activeDirection === 'previous'}
        direction="previous"
        enabled={canSwitchPrevious}
        isDragging={isDragging}
        onClick={handleClick}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
      />
      <SwitchZone
        active={activeDirection === 'next'}
        direction="next"
        enabled={canSwitchNext}
        isDragging={isDragging}
        onClick={handleClick}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
      />
    </>
  )
})

DesktopDragPageSwitchZone.displayName = 'DesktopDragPageSwitchZone'
