import type {
  DesktopGridConfig,
  DesktopDisplayConfig,
  DesktopIconStyleConfig,
  DesktopMaskConfig,
  DesktopPanel,
  DesktopProfile,
  DesktopSearchBarConfig,
  DesktopWallpaperConfig,
  DesktopWallpaperItem,
  SearchEngineItem,
} from '@/types/desktop'

export type BackupScope = 'desktop' | 'wallpaper' | 'full'
export type BackupImportMode = 'replace' | 'merge'
export type BackupPayloadKind = 'desktop' | 'wallpaper'

export type BackupPayloadEntry = {
  /** 负载所属模块。 */
  kind: BackupPayloadKind
  /** ZIP 内相对路径。 */
  path: string
  /** UTF-8 JSON 字节长度。 */
  size: number
  /** JSON 内容 SHA-256。 */
  sha256: string
}

export type BackupAssetEntry = {
  /** 导出端 Profile 中的 localKey。 */
  sourceId: string
  /** 资源对象 SHA-256。 */
  sha256: string
  /** 资源用途。 */
  type: 'icon' | 'wallpaper' | 'widget'
  /** 原始资源名称。 */
  name: string
  /** 资源 MIME 类型。 */
  mimeType: string
  /** 原始字节长度。 */
  size: number
  /** ZIP 内对象路径。 */
  path: string
}

export type BackupManifest = {
  /** 固定协议标识。 */
  format: 'desktab-backup'
  /** 备份容器协议版本。 */
  formatVersion: 2
  /** Profile 数据结构版本。 */
  profileSchemaVersion: number
  /** 本次导出唯一标识。 */
  packageId: string
  /** 导出范围。 */
  scope: BackupScope
  /** 导出时间戳。 */
  exportedAt: number
  /** JSON 负载索引。 */
  payloads: BackupPayloadEntry[]
  /** 二进制资源索引。 */
  assets: BackupAssetEntry[]
}

export type BuiltinSearchEnginePreference = {
  /** 内置搜索引擎 ID。 */
  id: string
  /** 是否启用。 */
  enabled: boolean
}

export type DesktopBackupData = {
  /** 原档案名称。 */
  name: string
  /** 网格配置。 */
  grid: DesktopGridConfig
  /** 搜索框配置。 */
  searchBar: DesktopSearchBarConfig
  /** 内置搜索引擎偏好。 */
  builtinSearchEngines: BuiltinSearchEnginePreference[]
  /** 用户自定义搜索引擎。 */
  customSearchEngines: SearchEngineItem[]
  /** 遮罩配置。 */
  mask: DesktopMaskConfig
  /** 桌面显示模式。 */
  display: DesktopDisplayConfig
  /** 图标外观配置。 */
  iconStyle: DesktopIconStyleConfig
  /** 桌面面板。 */
  panels: DesktopPanel[]
}

export type WallpaperBackupData = {
  /** 用户自定义壁纸。 */
  customItems: DesktopWallpaperItem[]
  /** 壁纸播放策略。 */
  strategy: DesktopWallpaperConfig['strategy']
  /** 各类型壁纸默认参数。 */
  defaults: DesktopWallpaperConfig['defaults']
}

export type BackupInspection = {
  /** 已校验清单。 */
  manifest: BackupManifest
  /** 桌面负载。 */
  desktopData?: DesktopBackupData
  /** 壁纸负载。 */
  wallpaperData?: WallpaperBackupData
  /** 文件总大小。 */
  fileSize: number
  /** 面板数量。 */
  panelCount: number
  /** 桌面项目数量。 */
  itemCount: number
  /** 自定义壁纸数量。 */
  wallpaperCount: number
  /** 包含资源数量。 */
  assetCount: number
}

export type ExportSummary = {
  /** 导出范围。 */
  scope: BackupScope
  /** 保存文件名。 */
  fileName: string
  /** 打包资源数量。 */
  assetCount: number
  /** 原始负载总字节数。 */
  totalBytes: number
}

export type ImportSummary = {
  /** 导入方式。 */
  mode: BackupImportMode
  /** 导入范围。 */
  scope: BackupScope
  /** 写入后的完整 Profile。 */
  profile: DesktopProfile
  /** 新增面板数。 */
  addedPanelCount: number
  /** 新增壁纸数。 */
  addedWallpaperCount: number
  /** 新增搜索引擎数。 */
  addedSearchEngineCount: number
  /** 因重复跳过的资源或配置数量。 */
  skippedCount: number
  /** 因当前网格较小暂时隐藏的导入项目数。 */
  hiddenItemCount: number
}

export type BackupResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; canceled?: boolean }
