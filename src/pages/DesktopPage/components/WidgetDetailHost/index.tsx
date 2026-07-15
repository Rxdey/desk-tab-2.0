import { useEffect, useState } from 'react'

import type {
  DesktopGridConfig,
  DesktopIconStyleConfig,
  DesktopItemAppearance,
  JsonValue,
  WidgetItem,
} from '@/types/desktop'
import { loadWidgetModule } from '@/widgets/registry'
import type { WidgetModule, WidgetSize } from '@/widgets/runtime'

type WidgetDetailHostProps = {
  /** 当前详情实例。 */
  item: WidgetItem | null
  /** 当前逻辑尺寸。 */
  size: WidgetSize | null
  /** 当前全局网格配置。 */
  grid: DesktopGridConfig
  /** 当前全局图标外观。 */
  iconStyle: DesktopIconStyleConfig
  /** 是否直接进入设置。 */
  settingsInitiallyOpen: boolean
  /** 关闭详情。 */
  onClose: () => void
  /** 保存设置和尺寸。 */
  onSave: (
    settings: Record<string, JsonValue>,
    sizeId: string,
    appearance: DesktopItemAppearance,
  ) => boolean
}

/** 按注册定义懒加载组件私有详情，不让桌面页感知天气等具体组件。 */
export const WidgetDetailHost = ({
  item,
  size,
  grid,
  iconStyle,
  settingsInitiallyOpen,
  onClose,
  onSave,
}: WidgetDetailHostProps) => {
  const [module, setModule] = useState<WidgetModule | null>(null)

  useEffect(() => {
    if (!item || !size) {
      setModule(null)
      return
    }
    let active = true
    void loadWidgetModule(item.widgetId)
      .then((loaded) => {
        if (active) setModule(loaded)
      })
      .catch((error: unknown) => {
        console.error('加载组件详情失败', error)
        if (active) onClose()
      })
    return () => {
      active = false
    }
  }, [item, onClose, size])

  const DetailView = module?.WidgetDetailView
  if (!item || !size || !DetailView) return null

  return (
    <DetailView
      item={item}
      grid={grid}
      iconStyle={iconStyle}
      onClose={onClose}
      onSave={onSave}
      settingsInitiallyOpen={settingsInitiallyOpen}
      size={size}
    />
  )
}
