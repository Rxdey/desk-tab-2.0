import type { WidgetManifest, WidgetSize } from '../runtime'
import { DEFAULT_CLOCK_SETTINGS, normalizeClockSettings } from './settings'

export const CLOCK_WIDGET_SIZES = [
  { id: '1x1', spanX: 1, spanY: 1, label: '1×1 极简表盘' },
  { id: '2x1', spanX: 2, spanY: 1, label: '2×1 数字时钟' },
  { id: '2x2', spanX: 2, spanY: 2, label: '2×2 大表盘' },
  { id: '4x2', spanX: 4, spanY: 2, label: '4×2 完整时钟' },
] as const satisfies readonly WidgetSize[]

const manifest: WidgetManifest = {
  id: 'clock',
  version: 1,
  name: '时钟',
  description: '随尺寸切换模拟表盘、数字时钟与完整时间面板。',
  icon: 'i-lucide-clock-3',
  defaultSize: CLOCK_WIDGET_SIZES[1],
  supportedSizes: CLOCK_WIDGET_SIZES,
  defaultSettings: DEFAULT_CLOCK_SETTINGS,
  normalizeSettings: normalizeClockSettings,
}

export default manifest
