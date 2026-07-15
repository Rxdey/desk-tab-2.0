import { DEFAULT_ICON_INNER_RADIUS } from '@/constants/desktop'
import type { DesktopIconConfig } from '@/types/desktop'

const ICON_STYLE_REFERENCE_SIZE = 96

/** 将桌面图标的像素内边距转换为可随文件夹缩略图缩放的比例。 */
export const getFolderShortcutPaddingRatio = (icon: DesktopIconConfig) => {
  const padding = Math.max(0, icon.padding ?? 0)
  return Math.min(0.48, padding / ICON_STYLE_REFERENCE_SIZE)
}

/** 将独立内圆角转换为内容区域比例，供不同尺寸的文件夹图标共用。 */
export const getFolderShortcutInnerRadiusRatio = (icon: DesktopIconConfig) => {
  const padding = Math.max(0, icon.padding ?? 0)
  const innerSize = Math.max(1, ICON_STYLE_REFERENCE_SIZE - padding * 2)
  const innerRadius = Math.max(
    0,
    icon.innerRadius ?? DEFAULT_ICON_INNER_RADIUS,
  )
  return Math.min(0.5, innerRadius / innerSize)
}
