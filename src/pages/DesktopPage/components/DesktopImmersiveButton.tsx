import { Focus, LayoutGrid } from 'lucide-react'

import { Button } from '@/components/ui/button'

type DesktopImmersiveButtonProps = {
  /** 当前是否处于沉浸模式。 */
  active: boolean
  /** 切换沉浸模式。 */
  onToggle: () => void
  /** 拖拽时隐藏，避免干扰跨桌面切页。 */
  hidden?: boolean
}

/** 桌面右上角沉浸模式快捷入口。 */
export const DesktopImmersiveButton = ({
  active,
  onToggle,
  hidden = false,
}: DesktopImmersiveButtonProps) => (
  <Button
    aria-label={active ? '退出沉浸模式' : '进入沉浸模式'}
    className="size-9 cursor-pointer rounded-full border-white/12 bg-black/28 p-0 text-white shadow-xl shadow-black/20 backdrop-blur-md transition-all hover:scale-105 hover:bg-white/50 data-[active=true]:bg-white/45 data-[hidden=true]:pointer-events-none data-[hidden=true]:opacity-0"
    data-active={active}
    data-hidden={hidden}
    onClick={onToggle}
    size="icon"
    title={active ? '退出沉浸模式' : '进入沉浸模式'}
    type="button"
    variant="outline"
  >
    {active ? <LayoutGrid className="size-4" /> : <Focus className="size-4" />}
  </Button>
)

