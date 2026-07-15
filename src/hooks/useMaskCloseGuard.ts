import { useRef, type MouseEvent, type PointerEvent } from 'react'

type MaskElement = HTMLDivElement

type UseMaskCloseGuardOptions = {
  /** 当前是否允许点击遮罩关闭。 */
  enabled: boolean
  /** 确认是完整遮罩点击后的关闭动作。 */
  onClose: () => void
}

/**
 * 只把“在遮罩按下并在遮罩松开”识别为遮罩点击。
 * 捕获阶段记录起止位置，避免从内容区域拖到遮罩松开时误关闭。
 */
export const useMaskCloseGuard = ({
  enabled,
  onClose,
}: UseMaskCloseGuardOptions) => {
  const startedOnMaskRef = useRef(false)
  const endedOnMaskRef = useRef(false)

  const reset = () => {
    startedOnMaskRef.current = false
    endedOnMaskRef.current = false
  }

  const onPointerDownCapture = (event: PointerEvent<MaskElement>) => {
    startedOnMaskRef.current = event.target === event.currentTarget
    endedOnMaskRef.current = false
  }

  const onPointerUpCapture = (event: PointerEvent<MaskElement>) => {
    endedOnMaskRef.current =
      startedOnMaskRef.current && event.target === event.currentTarget
  }

  const onPointerCancelCapture = () => reset()

  const onClick = (event: MouseEvent<MaskElement>) => {
    const shouldClose =
      enabled &&
      event.target === event.currentTarget &&
      startedOnMaskRef.current &&
      endedOnMaskRef.current
    reset()
    if (shouldClose) onClose()
  }

  return {
    onClick,
    onPointerCancelCapture,
    onPointerDownCapture,
    onPointerUpCapture,
  }
}
