import type { WidgetManifest, WidgetModule } from './runtime/types'
import * as clockWidgetModule from './clock'
import * as weatherWidgetModule from './weather'

const manifestModules = import.meta.glob<{ default: WidgetManifest }>(
  './*/manifest.ts',
  { eager: true },
)
const widgetModuleLoaders = import.meta.glob<WidgetModule>('./*/index.tsx')

const getFolderId = (path: string) => path.split('/')[1] ?? ''

const manifests = Object.entries(manifestModules)
  .map(([path, module]) => {
    const folderId = getFolderId(path)
    if (!folderId || module.default.id !== folderId) {
      console.error('小组件清单 ID 与目录不一致', { path, id: module.default.id })
      return null
    }
    return module.default
  })
  .filter((manifest): manifest is WidgetManifest => !!manifest)
  .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))

const manifestMap = new Map(manifests.map((manifest) => [manifest.id, manifest]))
const moduleLoaderMap = new Map(
  Object.entries(widgetModuleLoaders).map(([path, loader]) => [getFolderId(path), loader]),
)
const eagerWidgetModuleMap = new Map<string, WidgetModule>([
  ['clock', clockWidgetModule],
  ['weather', weatherWidgetModule],
])

/** 获取全部内置组件清单。 */
export const getWidgetManifests = () => manifests

/** 按 ID 获取组件清单。 */
export const getWidgetManifest = (widgetId: string) => manifestMap.get(widgetId) ?? null

/** 当前内置核心组件同步加载，避免新标签页首次渲染出现 Suspense 闪烁。 */
export const getEagerWidgetModule = (widgetId: string) =>
  eagerWidgetModuleMap.get(widgetId) ?? null

/** 懒加载组件实现。 */
export const loadWidgetModule = async (widgetId: string) => {
  const eagerModule = getEagerWidgetModule(widgetId)
  if (eagerModule) return eagerModule
  const loader = moduleLoaderMap.get(widgetId)
  if (!loader) throw new Error(`小组件实现不存在：${widgetId}`)
  return loader()
}
