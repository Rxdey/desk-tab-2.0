import type { WidgetManifest, WidgetSize } from '../runtime'
import { DEFAULT_WEATHER_SETTINGS, normalizeWeatherSettings } from './settings'

export const WEATHER_WIDGET_SIZES = [
  { id: '1x1', spanX: 1, spanY: 1, label: '1×1 极简天气' },
  { id: '2x1', spanX: 2, spanY: 1, label: '2×1 当前天气' },
] as const satisfies readonly WidgetSize[]

const manifest: WidgetManifest = {
  id: 'weather',
  version: 1,
  name: '天气',
  description: '简洁查看当前天气，点击进入沉浸式天气详情。',
  icon: 'i-lucide-cloud-sun',
  defaultSize: WEATHER_WIDGET_SIZES[1],
  supportedSizes: WEATHER_WIDGET_SIZES,
  defaultSettings: DEFAULT_WEATHER_SETTINGS,
  normalizeSettings: normalizeWeatherSettings,
  hasDetailView: true,
}

export default manifest
