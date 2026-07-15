export type PixelRect = {
  /** 相对桌面网格左侧的像素位置。 */
  left: number
  /** 相对桌面网格顶部的像素位置。 */
  top: number
  /** 像素宽度。 */
  width: number
  /** 像素高度。 */
  height: number
}

export type DesktopGridMetrics = {
  /** 单页分页视口宽度。 */
  pageViewportWidth: number
  /** 水平单元格步长。 */
  cellPitchX: number
  /** 垂直单元格步长，当前与水平步长相同。 */
  cellPitchY: number
  /** 兼容现有拖拽计算的正方形单元格边长。 */
  cellSize: number
  /** 网格实际宽度。 */
  gridWidth: number
  /** 网格实际高度。 */
  gridHeight: number
  /** 单格图标可用区域高度。 */
  iconLaneHeight: number
  /** 单格图标正方形基准边长。 */
  baseVisualSize: number
  /** 图标在单格可用区域内的顶部偏移。 */
  visualOffsetY: number
  /** 标签占位高度。 */
  labelHeight: number
  /** 图标和标签间距。 */
  labelGap: number
  /** 标签总占位。 */
  labelLaneHeight: number
  /** 全局图标尺寸比例。 */
  iconSizeRatio: number
  /** 全局图标垂直位置。 */
  iconVerticalAlign: number
  /** 全局是否显示标签。 */
  showLabel: boolean
  /** 用户配置的标签高度，隐藏标签时仍保留原值。 */
  configuredLabelHeight: number
  /** 用户配置的标签间距，隐藏标签时仍保留原值。 */
  configuredLabelGap: number
}

export type DesktopItemGeometry = {
  /** 完整逻辑占位像素矩形。 */
  footprintRect: PixelRect
  /** 图标、文件夹或投影使用的视觉矩形。 */
  visualRect: PixelRect
  /** 外部标题矩形，隐藏标题时为 null。 */
  labelRect: PixelRect | null
}

export type DesktopItemGeometryPolicy = 'icon' | 'folder' | 'widget'
