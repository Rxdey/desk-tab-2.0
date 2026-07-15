import { motion } from 'framer-motion'
import { memo, useMemo } from 'react'

import { getDesktopItemGeometry, getVisualRadius } from '@/lib/desktop-core'
import type { DesktopIconStyleConfig } from '@/types/desktop'

import type { SquareGridMetrics } from '../hooks/useSquareGridMetrics'

type DesktopGridLinesProps = {
  /** 网格像素指标。 */
  metrics: SquareGridMetrics
  /** 图标圆角配置。 */
  iconStyle: DesktopIconStyleConfig
  /** 是否显示辅助线。 */
  visible: boolean
}

/** 静态网格辅助线，仅在指标或圆角变化时重新生成。 */
export const DesktopGridLines = memo(({
  metrics,
  iconStyle,
  visible,
}: DesktopGridLinesProps) => {
  const cells = useMemo(() => {
    const columnCount = Math.round(metrics.gridWidth / metrics.cellPitchX)
    const rowCount = Math.round(metrics.gridHeight / metrics.cellPitchY)

    return Array.from({ length: columnCount * rowCount }, (_, index) => {
      const x = index % columnCount
      const y = Math.floor(index / columnCount)
      const visualRect = getDesktopItemGeometry(
        { id: `grid-cell-${index}`, x, y, spanX: 1, spanY: 1 },
        metrics,
      ).visualRect

      return {
        id: `grid-cell-${index}`,
        visualRect,
        radius: getVisualRadius(visualRect, iconStyle.radiusRatio),
      }
    })
  }, [iconStyle.radiusRatio, metrics])

  return (
    <motion.div
      animate={{ opacity: visible ? 1 : 0 }}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0"
      initial={false}
      transition={{ duration: 0.36, ease: 'easeOut' }}
    >
      {cells.map(({ id, visualRect, radius }) => (
        <div
          className="absolute border border-white/20 bg-white/10 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.015)]"
          key={id}
          style={{
            left: visualRect.left,
            top: visualRect.top,
            width: visualRect.width,
            height: visualRect.height,
            borderRadius: radius,
          }}
        />
      ))}
    </motion.div>
  )
})

DesktopGridLines.displayName = 'DesktopGridLines'
