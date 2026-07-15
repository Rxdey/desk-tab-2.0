import { Settings } from 'lucide-react'

import { Button } from '@/components/ui/button'

type DesktopSettingsButtonProps = {
  /** 打开设置抽屉。 */
  onOpen: () => void
  /** 拖拽时隐藏，避免和分页切换热区冲突。 */
  hidden?: boolean
}

/** 桌面右上角设置入口。 */
export const DesktopSettingsButton = ({ onOpen, hidden = false }: DesktopSettingsButtonProps) => {
  return (
    <Button
      aria-label="打开设置"
      className="size-9 rounded-full border-white/12 bg-black/28 p-0 text-white shadow-xl shadow-black/20 backdrop-blur-md transition-all hover:scale-105 hover:bg-white/50 data-[hidden=true]:pointer-events-none data-[hidden=true]:opacity-0 cursor-pointer"
      data-hidden={hidden}
      onClick={onOpen}
      size="icon"
      type="button"
      variant="outline"
    >
      <Settings className="size-4" />
    </Button>
  )
}
