import type { ComponentType } from 'react'

import type {
  DesktopGridConfig,
  DesktopIconStyleConfig,
  DesktopItemAppearance,
  JsonValue,
  WidgetItem,
} from '@/types/desktop'

/** 小组件支持的逻辑尺寸。 */
export type WidgetSize = {
  /** 尺寸标识。 */
  id: string
  /** 占用列数。 */
  spanX: number
  /** 占用行数。 */
  spanY: number
  /** 展示名称。 */
  label: string
}

/** 小组件轻量清单，启动时由注册器自动发现。 */
export type WidgetManifest = {
  /** 与目录名一致的稳定 ID。 */
  id: string
  /** 定义版本。 */
  version: number
  /** 展示名称。 */
  name: string
  /** 简短说明。 */
  description: string
  /** Iconify 类名。 */
  icon: string
  /** 默认尺寸。 */
  defaultSize: WidgetSize
  /** 允许使用的尺寸。 */
  supportedSizes: readonly WidgetSize[]
  /** 默认实例设置。 */
  defaultSettings: Record<string, JsonValue>
  /** 将持久化数据收敛为当前定义可用的设置。 */
  normalizeSettings: (value: unknown) => Record<string, JsonValue>
  /** 是否提供点击后打开的详情视图。 */
  hasDetailView?: boolean
}

/** 小组件实际视图参数。 */
export type WidgetViewProps = {
  /** 当前实例。 */
  item: WidgetItem
  /** 当前尺寸。 */
  size: WidgetSize
  /** 当前桌面是否活跃。 */
  isActive: boolean
}

/** 小组件设置视图参数。 */
export type WidgetSettingsViewProps = {
  /** 当前设置草稿。 */
  settings: Record<string, JsonValue>
  /** 当前资源槽位。 */
  assets: Record<string, string>
  /** 可直接预览的资源地址。 */
  assetUrls: Record<string, string>
  /** 更新完整设置草稿。 */
  onSettingsChange: (settings: Record<string, JsonValue>) => void
  /** 选择资源文件。 */
  onAssetSelect: (slot: string, file: File) => void
  /** 移除资源槽位。 */
  onAssetRemove: (slot: string) => void
}

/** 小组件详情视图参数。 */
export type WidgetDetailViewProps = {
  /** 当前实例。 */
  item: WidgetItem
  /** 当前尺寸。 */
  size: WidgetSize
  /** 当前全局网格，用于解析组件外观默认值。 */
  grid: DesktopGridConfig
  /** 当前全局图标外观，用于解析组件圆角等默认值。 */
  iconStyle: DesktopIconStyleConfig
  /** 是否直接展开组件设置。 */
  settingsInitiallyOpen: boolean
  /** 关闭详情。 */
  onClose: () => void
  /** 保存 JSON 设置、尺寸与实例外观。 */
  onSave: (
    settings: Record<string, JsonValue>,
    sizeId: string,
    appearance: DesktopItemAppearance,
  ) => boolean
}

/** 组件实现模块。 */
export type WidgetModule = {
  WidgetView: ComponentType<WidgetViewProps>
  WidgetSettingsView: ComponentType<WidgetSettingsViewProps>
  WidgetDetailView?: ComponentType<WidgetDetailViewProps>
}
