import type { DesktopGridConfig } from '@/types/desktop'

import type { DesktopGridMetrics } from './types'

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, Number.isFinite(value) ? value : min))

/** 根据用户配置计算桌面像素指标，不根据浏览器视口压缩。 */
export const calculateDesktopGridMetrics = (
  grid: DesktopGridConfig,
): DesktopGridMetrics => {
  const column = Math.max(1, grid.column)
  const row = Math.max(1, grid.row)
  const pageViewportWidth = Math.max(1, grid.pageWidth)
  const cellPitchX = pageViewportWidth / column
  const cellPitchY = cellPitchX
  const configuredLabelHeight = Math.max(0, grid.labelHeight)
  const configuredLabelGap = Math.max(0, grid.labelGap)
  const labelHeight = grid.showLabel ? configuredLabelHeight : 0
  const labelGap = grid.showLabel ? configuredLabelGap : 0
  const labelLaneHeight = labelHeight + labelGap
  const iconLaneHeight = Math.max(1, cellPitchY - labelLaneHeight)
  const maximumBaseSize = Math.max(1, Math.min(cellPitchX, iconLaneHeight))
  const iconSizeRatio = clamp(grid.iconSizeRatio, 0.01, 1)
  const baseVisualSize = Math.max(1, maximumBaseSize * iconSizeRatio)
  const verticalFreeSpace = Math.max(0, iconLaneHeight - baseVisualSize)
  const visualOffsetY = verticalFreeSpace * clamp(grid.iconVerticalAlign, 0, 1)

  return {
    pageViewportWidth,
    cellPitchX,
    cellPitchY,
    cellSize: cellPitchX,
    gridWidth: pageViewportWidth,
    gridHeight: cellPitchY * row,
    iconLaneHeight,
    baseVisualSize,
    visualOffsetY,
    labelHeight,
    labelGap,
    labelLaneHeight,
    iconSizeRatio,
    iconVerticalAlign: clamp(grid.iconVerticalAlign, 0, 1),
    showLabel: grid.showLabel,
    configuredLabelHeight,
    configuredLabelGap,
  }
}
