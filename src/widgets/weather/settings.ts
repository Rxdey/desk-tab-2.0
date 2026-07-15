import type { JsonValue } from '@/types/desktop'

import type { WeatherLocation, WeatherSettings } from './types'

export const DEFAULT_WEATHER_SETTINGS: WeatherSettings = {
  location: null,
  temperatureUnit: 'celsius',
  backgroundMode: 'dynamic',
  backgroundColor: '#315b8a',
}

const normalizeLocation = (value: unknown): WeatherLocation | null => {
  if (!value || typeof value !== 'object') return null
  const location = value as Record<string, unknown>
  if (
    typeof location.name !== 'string' ||
    typeof location.latitude !== 'number' ||
    !Number.isFinite(location.latitude) ||
    typeof location.longitude !== 'number' ||
    !Number.isFinite(location.longitude)
  ) {
    return null
  }

  return {
    id: typeof location.id === 'number' ? location.id : null,
    name: location.name,
    admin1: typeof location.admin1 === 'string' ? location.admin1 : '',
    country: typeof location.country === 'string' ? location.country : '',
    latitude: Math.min(90, Math.max(-90, location.latitude)),
    longitude: Math.min(180, Math.max(-180, location.longitude)),
    timezone: typeof location.timezone === 'string' && location.timezone
      ? location.timezone
      : 'auto',
  }
}

/** 将天气组件持久化设置收敛为当前版本。 */
export const normalizeWeatherSettings = (value: unknown): WeatherSettings => {
  const settings = value && typeof value === 'object'
    ? value as Record<string, unknown>
    : {}

  return {
    location: normalizeLocation(settings.location),
    temperatureUnit:
      settings.temperatureUnit === 'fahrenheit' ? 'fahrenheit' : 'celsius',
    backgroundMode: settings.backgroundMode === 'solid' ? 'solid' : 'dynamic',
    backgroundColor:
      typeof settings.backgroundColor === 'string' && settings.backgroundColor
        ? settings.backgroundColor
        : DEFAULT_WEATHER_SETTINGS.backgroundColor,
  }
}

/** 转换为 Widget Runtime 接受的 JSON 设置。 */
export const toWeatherJsonSettings = (settings: WeatherSettings) =>
  settings as Record<string, JsonValue>
