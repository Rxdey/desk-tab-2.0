import type { DesktopItemAppearance, DesktopPosition } from '@/types/desktop'

import type {
  DesktopGridMetrics,
  DesktopItemGeometry,
  DesktopItemGeometryPolicy,
  PixelRect,
} from './types'

/** 将逻辑位置转换为完整网格占位矩形。 */
export const getFootprintRect = (
  position: DesktopPosition,
  metrics: DesktopGridMetrics,
): PixelRect => ({
  left: position.x * metrics.cellPitchX,
  top: position.y * metrics.cellPitchY,
  width: position.spanX * metrics.cellPitchX,
  height: position.spanY * metrics.cellPitchY,
})

/** 统一计算桌面项目的占位、视觉与标签矩形。 */
export const getDesktopItemGeometry = (
  position: DesktopPosition,
  metrics: DesktopGridMetrics,
  _policy: DesktopItemGeometryPolicy = 'icon',
  appearance?: DesktopItemAppearance,
): DesktopItemGeometry => {
  const footprintRect = getFootprintRect(position, metrics)
  const showLabel = appearance?.showLabel ?? metrics.showLabel
  const labelHeight = showLabel ? metrics.configuredLabelHeight : 0
  const labelGap = showLabel ? metrics.configuredLabelGap : 0
  const iconLaneHeight = Math.max(1, metrics.cellPitchY - labelHeight - labelGap)
  const maximumBaseSize = Math.max(
    1,
    Math.min(metrics.cellPitchX, iconLaneHeight),
  )
  const sizeRatio = Math.min(
    1,
    Math.max(0.01, appearance?.sizeRatio ?? metrics.iconSizeRatio),
  )
  const baseVisualSize = Math.max(1, maximumBaseSize * sizeRatio)
  const verticalAlign = Math.min(
    1,
    Math.max(0, appearance?.verticalAlign ?? metrics.iconVerticalAlign),
  )
  const visualOffsetY = Math.max(0, iconLaneHeight - baseVisualSize) * verticalAlign
  const visualWidth =
    baseVisualSize + (position.spanX - 1) * metrics.cellPitchX
  const visualHeight =
    baseVisualSize + (position.spanY - 1) * metrics.cellPitchY
  const visualRect: PixelRect = {
    left: footprintRect.left + (footprintRect.width - visualWidth) / 2,
    top: footprintRect.top + visualOffsetY,
    width: visualWidth,
    height: visualHeight,
  }
  const labelRect = labelHeight > 0
    ? {
        left: footprintRect.left,
        top: footprintRect.top + footprintRect.height - labelHeight,
        width: footprintRect.width,
        height: labelHeight,
      }
    : null

  return { footprintRect, visualRect, labelRect }
}

/** 根据视觉区域短边计算圆角。 */
export const getVisualRadius = (
  rect: Pick<PixelRect, 'width' | 'height'>,
  radiusRatio: number,
) =>
  Math.min(rect.width, rect.height) * Math.min(0.5, Math.max(0, radiusRatio))

/** 获取项目最终使用的圆角比例，单项未覆盖时跟随全局。 */
export const resolveItemRadiusRatio = (
  appearance: DesktopItemAppearance | undefined,
  globalRadiusRatio: number,
) => Math.min(0.5, Math.max(0, appearance?.radiusRatio ?? globalRadiusRatio))
