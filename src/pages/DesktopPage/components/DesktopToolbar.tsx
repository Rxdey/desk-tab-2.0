import { memo } from 'react'

import { DesktopSettingsButton } from './DesktopSettingsButton'
import { DesktopThemeButton } from './DesktopThemeButton'
import { DesktopImmersiveButton } from './DesktopImmersiveButton'

type DesktopToolbarProps = {
  /** 打开设置抽屉。 */
  onOpenSettings: () => void
  /** 是否处于沉浸模式。 */
  immersiveMode: boolean
  /** 切换沉浸模式。 */
  onToggleImmersive: () => void
  /** 拖拽时隐藏工具按钮，避免影响跨桌面切页。 */
  hidden?: boolean
}

/** 桌面右上角工具条，层级高于分页热区。 */
export const DesktopToolbar = memo(({
  onOpenSettings,
  immersiveMode,
  onToggleImmersive,
  hidden = false,
}: DesktopToolbarProps) => {
  return (
    <div className="fixed right-4 top-4 z-50 flex items-center gap-2">
      <DesktopThemeButton hidden={hidden} />
      <DesktopImmersiveButton
        active={immersiveMode}
        hidden={hidden}
        onToggle={onToggleImmersive}
      />
      <DesktopSettingsButton hidden={hidden} onOpen={onOpenSettings} />
    </div>
  )
})

DesktopToolbar.displayName = 'DesktopToolbar'
