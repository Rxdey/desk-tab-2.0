import { useEffect } from 'react'

import { useDesktopInteractionStore } from '@/store/modules/desktop-interaction.store'

/** 记录最近一次指针位置，供通用弹窗开合动画使用。 */
export const useModalPointerTracker = () => {
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      useDesktopInteractionStore.getState().setModalPointer({
        x: event.clientX,
        y: event.clientY,
        at: Date.now(),
      })
    }

    window.addEventListener('pointerdown', handlePointerDown, { capture: true })

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, { capture: true })
    }
  }, [])
}
