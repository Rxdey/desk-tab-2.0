/** 桌面项目类型。 */
export type DesktopItemType = 'shortcut' | 'folder' | 'widget'

/** 可稳定持久化与同步的 JSON 数据。 */
export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue }

/** 图标来源类型。 */
export type DesktopIconSource = 'text' | 'favicon' | 'url' | 'upload' | 'iconify'

/** 图标配置。 */
export type DesktopIconConfig = {
  /** 图标来源。 */
  source: DesktopIconSource
  /** 图标值：文字、URL、Iconify 类名等。 */
  value: string
  /** 本地资源 key，用于 IndexedDB 资源。 */
  localKey?: string
  /** 图标前景色。 */
  color?: string
  /** 图标背景色。 */
  background?: string
  /** 图标圆角，单位 px。 */
  radius?: number
  /** 图标内部留白，单位 px。 */
  padding?: number
  /** 图标内容裁切圆角，单位 px。 */
  innerRadius?: number
  /** 是否显示图标投影。 */
  shadow?: boolean
}

/** 单个项目外观配置。 */
export type DesktopItemAppearance = {
  /** 项目背景色。 */
  background?: string
  /** 标签颜色。 */
  labelColor?: string
  /** 项目透明度，0-100。 */
  opacity?: number
  /** 项目圆角，单位 px。 */
  radius?: number
  /** 项目外圆角比例，按视觉区域短边换算；未设置时跟随全局。 */
  radiusRatio?: number
  /** 项目视觉尺寸比例；未设置时跟随全局。 */
  sizeRatio?: number
  /** 项目在单格可用区域内的垂直位置；未设置时跟随全局。 */
  verticalAlign?: number
  /** 是否显示项目标签；未设置时跟随全局。 */
  showLabel?: boolean
}

/** 导航图标桌面尺寸预设。 */
export type DesktopShortcutSizePreset = '1x1' | '1x2' | '2x1' | '2x2' | '4x2'

/** 文件夹桌面尺寸预设，第一版不支持 4x2。 */
export type DesktopFolderSizePreset = Exclude<DesktopShortcutSizePreset, '4x2'>

/** 桌面网格配置。 */
export type DesktopGridConfig = {
  /** 网格列数。 */
  column: number
  /** 网格行数。 */
  row: number
  /** 桌面显示区域宽度，单位 px。 */
  pageWidth: number
  /** 搜索框和桌面区域之间的距离，单位 px。 */
  searchGap: number
  /** 图标相对单元格可用区域的尺寸比例。 */
  iconSizeRatio: number
  /** 图标在垂直可用区域内的位置，0 靠上、0.5 居中、1 靠下。 */
  iconVerticalAlign: number
  /** 图标标签高度，单位 px。 */
  labelHeight: number
  /** 图标和标签之间的距离，单位 px。 */
  labelGap: number
  /** 是否显示图标标签。 */
  showLabel: boolean
}

/** 桌面遮罩配置。 */
export type DesktopMaskConfig = {
  /** 遮罩透明度，0-100。 */
  opacity: number
  /** 遮罩类型。 */
  type: 'normal' | 'radial-gradient'
  /** 径向渐变尺寸，仅 type 为 radial-gradient 时生效。 */
  radialSize: 'farthest-side' | 'closest-side' | 'farthest-corner' | 'closest-corner'
}

/** 壁纸类型。 */
export type DesktopWallpaperKind = 'image' | 'video' | 'web'

/** 壁纸资源来源。 */
export type DesktopWallpaperSource = 'builtin' | 'url' | 'upload'

/** 壁纸封面资源，当前只预留字段，视频封面后续接入。 */
export type DesktopWallpaperPoster = {
  /** 封面来源。 */
  source: 'upload' | 'url'
  /** 本地封面资源 key。 */
  localKey?: string
  /** 在线封面地址。 */
  url?: string
}

/** 壁纸填充模式。 */
export type DesktopWallpaperFit = 'cover' | 'contain' | 'fill'

/** 图片壁纸位置。 */
export type DesktopWallpaperPosition = 'center' | 'top' | 'bottom' | 'left' | 'right'

/** 图片壁纸重复模式。 */
export type DesktopWallpaperRepeat = 'no-repeat' | 'repeat' | 'repeat-x' | 'repeat-y'

/** 图片壁纸默认或覆盖参数。 */
export type DesktopImageWallpaperTuning = {
  /** 填充模式。 */
  fit?: DesktopWallpaperFit
  /** 显示位置。 */
  position?: DesktopWallpaperPosition
  /** 重复方式。 */
  repeat?: DesktopWallpaperRepeat
  /** 模糊半径，单位 px。 */
  blur?: number
  /** 壁纸底色。 */
  background?: string
}

/** 视频壁纸默认或覆盖参数。 */
export type DesktopVideoWallpaperTuning = {
  /** 填充模式。 */
  fit?: DesktopWallpaperFit
  /** 缩放比例。 */
  zoom?: number
  /** 模糊半径，单位 px。 */
  blur?: number
  /** 是否静音。 */
  muted?: boolean
  /** 是否循环。 */
  loop?: boolean
  /** 音量，0-1。 */
  volume?: number
  /** 播放倍速。 */
  playbackRate?: number
}

/** 网页壁纸默认或覆盖参数。 */
export type DesktopWebWallpaperTuning = {
  /** 缩放比例。 */
  zoom?: number
  /** 是否允许音频。 */
  allowAudio?: boolean
  /** 是否允许交互。 */
  allowInteraction?: boolean
  /** 沙盒模式。 */
  sandbox?: 'restricted' | 'relaxed'
}

/** 各类型壁纸默认参数。 */
export type DesktopWallpaperDefaults = {
  /** 图片壁纸默认参数。 */
  image: Required<DesktopImageWallpaperTuning>
  /** 视频壁纸默认参数。 */
  video: Required<DesktopVideoWallpaperTuning>
  /** 网页壁纸默认参数。 */
  web: Required<DesktopWebWallpaperTuning>
}

/** 壁纸基础字段。 */
export type DesktopWallpaperBase = {
  /** 壁纸唯一标识。 */
  id: string
  /** 壁纸名称。 */
  name: string
  /** 壁纸类型。 */
  kind: DesktopWallpaperKind
  /** 壁纸来源。 */
  source: DesktopWallpaperSource
  /** 在线或内置资源地址。 */
  url?: string
  /** 本地资源 key，用于 IndexedDB assets 表。 */
  localKey?: string
  /** 壁纸封面，视频壁纸后续使用。 */
  poster?: DesktopWallpaperPoster
  /** 壁纸来源归类：内置、自定义、未来在线收藏。 */
  origin?: 'builtin' | 'custom' | 'online'
  /** 是否只读，只读壁纸不可删除。 */
  readonly?: boolean
  /** 创建时间戳。 */
  createdAt: number
  /** 更新时间戳。 */
  updatedAt: number
}

/** 图片壁纸。 */
export type DesktopImageWallpaper = DesktopWallpaperBase & {
  kind: 'image'
  /** 图片壁纸独立覆盖参数。 */
  tuning?: DesktopImageWallpaperTuning
}

/** 视频壁纸。 */
export type DesktopVideoWallpaper = DesktopWallpaperBase & {
  kind: 'video'
  /** 视频壁纸独立覆盖参数。 */
  tuning?: DesktopVideoWallpaperTuning
}

/** 网页壁纸。 */
export type DesktopWebWallpaper = DesktopWallpaperBase & {
  kind: 'web'
  source: 'url'
  /** 网页壁纸独立覆盖参数。 */
  tuning?: DesktopWebWallpaperTuning
}

/** 壁纸条目。 */
export type DesktopWallpaperItem =
  | DesktopImageWallpaper
  | DesktopVideoWallpaper
  | DesktopWebWallpaper

/** 壁纸播放策略。 */
export type DesktopWallpaperStrategy = {
  /** 当前生效壁纸 ID。 */
  activeId: string | null
  /** 播放模式，当前阶段只使用 single。 */
  mode: 'single' | 'playlist'
  /** 播放列表配置，后续接入。 */
  playlist?: {
    /** 播放列表壁纸 ID。 */
    ids: string[]
    /** 切换模式。 */
    switchMode: 'manual' | 'interval' | 'randomOnOpen'
    /** 定时切换间隔，单位毫秒。 */
    intervalMs?: number
  }
}

/** 桌面壁纸配置。 */
export type DesktopWallpaperConfig = {
  /** 壁纸库。 */
  items: Record<string, DesktopWallpaperItem>
  /** 壁纸播放策略。 */
  strategy: DesktopWallpaperStrategy
  /** 全局默认壁纸参数。 */
  defaults: DesktopWallpaperDefaults
}

/** 桌面图标全局外观配置。 */
export type DesktopIconStyleConfig = {
  /** 图标圆角比例，按图标视觉区域短边换算，范围 0-0.5。 */
  radiusRatio: number
  /** 图标透明度，0-100。 */
  opacity: number
  /** 是否反转桌面快捷导航标签颜色，用于适配浅色壁纸。 */
  invertLabelColor: boolean
}

/** 桌面显示模式配置。 */
export type DesktopDisplayConfig = {
  /** 是否仅渲染搜索框并隐藏桌面内容。 */
  immersiveMode: boolean
}

/** 搜索框配置。 */
export type DesktopSearchBarConfig = {
  /** 是否显示搜索框。 */
  visible: boolean
  /** 搜索框距离顶部，单位 vh。 */
  topVh: number
  /** 搜索框宽度，单位 px。 */
  width: number
  /** 搜索框高度，单位 px。 */
  height: number
  /** 搜索框圆角，单位 px。 */
  radius: number
  /** 默认搜索引擎 ID。 */
  engineId: string
}

/** 搜索引擎配置。 */
export type SearchEngineItem = {
  /** 搜索引擎唯一标识。 */
  id: string
  /** 搜索引擎名称。 */
  name: string
  /** 搜索地址模板，必须包含 %s。 */
  url: string
  /** 搜索引擎图标配置。 */
  icon: DesktopIconConfig
  /** 是否启用。 */
  enabled: boolean
  /** 是否为内置引擎，内置引擎不可编辑或删除。 */
  readonly?: boolean
  /** 创建时间戳。 */
  createdAt: number
  /** 更新时间戳。 */
  updatedAt: number
}

/** 逻辑坐标，使用 0-based 坐标存储。 */
export type DesktopPosition = {
  /** 项目唯一标识。 */
  id: string
  /** 左上角列索引。 */
  x: number
  /** 左上角行索引。 */
  y: number
  /** 占用列数。 */
  spanX: number
  /** 占用行数。 */
  spanY: number
}

/** 桌面项目基础结构。 */
export type DesktopItemBase = {
  /** 项目唯一标识。 */
  id: string
  /** 项目类型。 */
  type: DesktopItemType
  /** 展示名称。 */
  title: string
  /** 描述信息。 */
  description?: string
  /** 排序权重。 */
  sort?: number
  /** 创建时间戳。 */
  createdAt: number
  /** 更新时间戳。 */
  updatedAt: number
}

/** 普通导航图标。 */
export type ShortcutItem = DesktopItemBase & {
  type: 'shortcut'
  /** 快捷方式目标地址。 */
  href: string
  /** 图标配置。 */
  icon: DesktopIconConfig
  /** 单项外观配置。 */
  appearance?: DesktopItemAppearance
}

/** 文件夹项目。 */
export type FolderItem = DesktopItemBase & {
  type: 'folder'
  /** 文件夹内的快捷方式，初版不支持嵌套文件夹。 */
  children: ShortcutItem[]
  /** 文件夹图标配置。 */
  icon: DesktopIconConfig
  /** 单项外观配置。 */
  appearance?: DesktopItemAppearance
}

/** 小组件实例项目。 */
export type WidgetItem = DesktopItemBase & {
  type: 'widget'
  /** 小组件定义 ID。 */
  widgetId: string
  /** 小组件定义版本。 */
  widgetVersion: number
  /** 小组件实例 ID。 */
  instanceId: string
  /** 小组件实例配置。 */
  settings: Record<string, JsonValue>
  /** 小组件本地资源槽位。 */
  assets: Record<string, string>
  /** 小组件视觉外观；未设置字段跟随全局图标配置。 */
  appearance?: DesktopItemAppearance
}

/** 桌面项目。 */
export type DesktopItem = ShortcutItem | FolderItem | WidgetItem

/** 单个桌面面板。 */
export type DesktopPanel = {
  /** 面板唯一标识。 */
  id: string
  /** 面板名称。 */
  name: string
  /** 面板内项目。 */
  items: DesktopItem[]
  /** 项目位置映射。 */
  positions: Record<string, DesktopPosition>
}

/** 桌面档案。 */
export type DesktopProfile = {
  /** 档案唯一标识。 */
  id: string
  /** 数据结构版本，用于后续本地持久化和云同步迁移。 */
  schemaVersion: number
  /** 档案名称。 */
  name: string
  /** 网格配置。 */
  grid: DesktopGridConfig
  /** 搜索框配置。 */
  searchBar: DesktopSearchBarConfig
  /** 搜索引擎列表。 */
  searchEngines: SearchEngineItem[]
  /** 桌面遮罩配置。 */
  mask: DesktopMaskConfig
  /** 桌面显示模式配置。 */
  display: DesktopDisplayConfig
  /** 桌面壁纸配置。 */
  wallpaper: DesktopWallpaperConfig
  /** 图标全局外观配置。 */
  iconStyle: DesktopIconStyleConfig
  /** 多桌面面板。 */
  panels: DesktopPanel[]
  /** 更新时间戳。 */
  updatedAt: number
}
