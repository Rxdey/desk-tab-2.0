import type { DesktopGridConfig, DesktopPosition } from '@/types/desktop'

/** 桌面核心算法输入上下文。 */
export type DesktopCoreContext = {
  /** 网格配置。 */
  grid: DesktopGridConfig
  /** 当前项目位置表。 */
  positions: Record<string, DesktopPosition>
}

/** 网格单元格坐标。 */
export type GridPoint = {
  /** 列索引，0-based。 */
  x: number
  /** 行索引，0-based。 */
  y: number
}

/** 像素坐标。 */
export type PixelPoint = {
  /** 横向像素坐标。 */
  x: number
  /** 纵向像素坐标。 */
  y: number
}

/** 操作结果，避免核心算法抛出不可控异常。 */
export type CoreResult<T> =
  | {
      success: true
      data: T
    }
  | {
      success: false
      error: string
    }
