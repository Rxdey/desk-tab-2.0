import type { JsonValue } from '@/types/desktop'

export type ClockSettings = Record<string, JsonValue> & {
  hourCycle: '12' | '24'
  showSeconds: boolean
  showDate: boolean
  showWeekday: boolean
  theme: 'auto' | 'light' | 'dark'
  accentColor: string
  backgroundColor: string
  backgroundOverlay: number
  backgroundBlur: number
}

export const DEFAULT_CLOCK_SETTINGS: ClockSettings = {
  hourCycle: '24',
  showSeconds: false,
  showDate: true,
  showWeekday: true,
  theme: 'auto',
  accentColor: '#ffffff',
  backgroundColor: '#ffffff',
  backgroundOverlay: 22,
  backgroundBlur: 0,
}

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback

/** 将持久化设置收敛为时钟当前版本支持的字段。 */
export const normalizeClockSettings = (value: unknown): ClockSettings => {
  const settings = value && typeof value === 'object'
    ? value as Record<string, unknown>
    : {}
  return {
    hourCycle: settings.hourCycle === '12' ? '12' : '24',
    showSeconds:
      typeof settings.showSeconds === 'boolean'
        ? settings.showSeconds
        : DEFAULT_CLOCK_SETTINGS.showSeconds,
    showDate:
      typeof settings.showDate === 'boolean'
        ? settings.showDate
        : DEFAULT_CLOCK_SETTINGS.showDate,
    showWeekday:
      typeof settings.showWeekday === 'boolean'
        ? settings.showWeekday
        : DEFAULT_CLOCK_SETTINGS.showWeekday,
    theme:
      settings.theme === 'light' || settings.theme === 'dark'
        ? settings.theme
        : 'auto',
    accentColor:
      typeof settings.accentColor === 'string'
        ? settings.accentColor
        : DEFAULT_CLOCK_SETTINGS.accentColor,
    backgroundColor:
      typeof settings.backgroundColor === 'string' && settings.backgroundColor !== 'transparent'
        ? settings.backgroundColor
        : DEFAULT_CLOCK_SETTINGS.backgroundColor,
    backgroundOverlay: clamp(
      settings.backgroundOverlay,
      0,
      80,
      DEFAULT_CLOCK_SETTINGS.backgroundOverlay,
    ),
    backgroundBlur: clamp(
      settings.backgroundBlur,
      0,
      20,
      DEFAULT_CLOCK_SETTINGS.backgroundBlur,
    ),
  }
}
