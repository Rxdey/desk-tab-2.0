import { Moon, Sun } from 'lucide-react'
import { useTheme } from 'next-themes'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'

type DesktopThemeButtonProps = {
  /** 拖拽时隐藏，避免和分页切换热区冲突。 */
  hidden?: boolean
}

/** 桌面右上角主题切换入口。 */
export const DesktopThemeButton = ({ hidden = false }: DesktopThemeButtonProps) => {
  const [mounted, setMounted] = useState(false)
  const { resolvedTheme, setTheme } = useTheme()

  useEffect(() => {
    setMounted(true)
  }, [])

  const isDark = mounted && resolvedTheme === 'dark'

  return (
    <Button
      aria-label={isDark ? '切换到亮色主题' : '切换到暗色主题'}
      className="size-9 rounded-full border-white/12 bg-black/28 p-0 text-white shadow-xl shadow-black/20 backdrop-blur-md transition-all hover:scale-105 hover:bg-white/50 data-[hidden=true]:pointer-events-none data-[hidden=true]:opacity-0 cursor-pointer"
      data-hidden={hidden}
      onClick={() => setTheme(isDark ? 'light' : 'dark')}
      size="icon"
      type="button"
      variant="outline"
    >
      {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </Button>
  )
}
