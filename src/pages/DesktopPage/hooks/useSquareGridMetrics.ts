import { useMemo } from 'react'

import { calculateDesktopGridMetrics, type DesktopGridMetrics } from '@/lib/desktop-core'
import type { DesktopGridConfig } from '@/types/desktop'

/** 计算桌面网格指标：桌面尺寸由配置宽度和行列数决定，不被剩余高度压缩。 */
export const useSquareGridMetrics = (grid: DesktopGridConfig): SquareGridMetrics => {
  return useMemo(() => calculateDesktopGridMetrics(grid), [grid])
}

export type SquareGridMetrics = DesktopGridMetrics
