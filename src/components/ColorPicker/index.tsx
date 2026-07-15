'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SketchPicker, type ColorResult } from 'react-color'

import { cn } from '@/utils'

type Props = {
  /** 当前颜色值。 */
  value?: string
  /** 颜色变化回调。 */
  onChange?: (value: string) => void
  /** 触发器标题。 */
  title?: string
  /** 额外类名。 */
  className?: string
}

type PopoverPosition = {
  /** 弹层左侧坐标。 */
  left: number
  /** 弹层顶部坐标。 */
  top: number
}

const POPOVER_WIDTH = 220
const POPOVER_HEIGHT = 320
const WINDOW_PADDING = 10

const toColorString = (next: ColorResult) => {
  const alpha = next.rgb.a ?? 1
  if (alpha >= 1) return next.hex

  const { r, g, b } = next.rgb
  const normalizedAlpha = Math.max(0, Math.min(1, alpha))
  return `rgba(${r}, ${g}, ${b}, ${normalizedAlpha})`
}

const getPopoverPosition = (triggerElement: HTMLElement): PopoverPosition => {
  const rect = triggerElement.getBoundingClientRect()
  const left = Math.max(
    WINDOW_PADDING,
    Math.min(rect.left, window.innerWidth - POPOVER_WIDTH - WINDOW_PADDING),
  )
  const top = Math.max(
    WINDOW_PADDING,
    Math.min(rect.bottom + 8, window.innerHeight - POPOVER_HEIGHT - WINDOW_PADDING),
  )

  return { left, top }
}

const ColorPicker = ({ value, onChange, title, className }: Props) => {
  const [color, setColor] = useState(value || '#000')
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState<PopoverPosition>({ left: 0, top: 0 })
  const triggerRef = useRef<HTMLButtonElement | null>(null)
  const popoverRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    setColor(value || '#000')
  }, [value])

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return
    setPosition(getPopoverPosition(triggerRef.current))
  }, [])

  useEffect(() => {
    if (!open) return

    updatePosition()

    const handlePointerDown = (event: PointerEvent) => {
      const eventTarget = event.target
      if (!(eventTarget instanceof Node)) return

      if (
        triggerRef.current?.contains(eventTarget) ||
        popoverRef.current?.contains(eventTarget)
      ) {
        return
      }

      setOpen(false)
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }

    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('resize', updatePosition)
    window.addEventListener('scroll', updatePosition, true)

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('resize', updatePosition)
      window.removeEventListener('scroll', updatePosition, true)
    }
  }, [open, updatePosition])

  const handleColorChange = (next: ColorResult) => {
    const nextColor = toColorString(next)
    if (nextColor === color) return

    setColor(nextColor)
    onChange?.(nextColor)
  }

  const handleTriggerClick = () => {
    if (!triggerRef.current) return

    setPosition(getPopoverPosition(triggerRef.current))
    setOpen((currentOpen) => !currentOpen)
  }

  return (
    <>
      <button
        aria-label={title || '自定义颜色'}
        className={cn(
          'size-6 shrink-0 overflow-hidden rounded-sm border border-border bg-background p-0.5 shadow-sm',
          className,
        )}
        onClick={handleTriggerClick}
        ref={triggerRef}
        title={title}
        type="button"
      >
        <span className="alpha-bg block size-full rounded-sm overflow-hidden">
          <span
            className="block size-full rounded-sm"
            style={{ backgroundColor: color }}
          />
        </span>
      </button>

      {open && typeof document !== 'undefined'
        ? createPortal(
            <div
              className="fixed z-[9999] rounded-lg border border-border bg-popover p-2 text-popover-foreground shadow-xl"
              data-color-picker-popover
              onClick={(event) => event.stopPropagation()}
              onContextMenu={(event) => event.preventDefault()}
              onPointerDown={(event) => event.stopPropagation()}
              ref={popoverRef}
              style={{
                left: position.left,
                top: position.top,
              }}
            >
              <SketchPicker
                color={color}
                onChange={handleColorChange}
              />
            </div>,
            document.body,
          )
        : null}
    </>
  )
}

export default ColorPicker
