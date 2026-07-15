import type { WidgetItem } from '@/types/desktop'

import type { WidgetManifest } from './types'

const createId = (prefix: string) => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return `${prefix}-${crypto.randomUUID()}`
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(16).slice(2)}`
}

/** 从定义创建全新的组件实例。 */
export const createWidgetInstance = (manifest: WidgetManifest): WidgetItem => {
  const now = Date.now()
  return {
    id: createId('widget'),
    type: 'widget',
    title: manifest.name,
    widgetId: manifest.id,
    widgetVersion: manifest.version,
    instanceId: createId('widget-instance'),
    settings: manifest.normalizeSettings(manifest.defaultSettings),
    assets: {},
    createdAt: now,
    updatedAt: now,
  }
}
