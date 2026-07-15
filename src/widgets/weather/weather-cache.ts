import { z } from 'zod'

import { fetchWeatherSnapshot } from './api'
import type { WeatherSettings, WeatherSnapshot } from './types'

const WEATHER_CACHE_PREFIX = 'desktab-weather-cache:'
export const WEATHER_CACHE_TTL_MS = 2 * 60 * 60 * 1000

const weatherLocationSchema = z.object({
  id: z.number().nullable(),
  name: z.string(),
  admin1: z.string(),
  country: z.string(),
  latitude: z.number(),
  longitude: z.number(),
  timezone: z.string(),
})

const weatherSnapshotSchema = z.object({
  location: weatherLocationSchema,
  temperatureUnit: z.enum(['celsius', 'fahrenheit']),
  timezone: z.string(),
  fetchedAt: z.number(),
  current: z.object({
    time: z.string(),
    temperature: z.number(),
    apparentTemperature: z.number(),
    humidity: z.number(),
    weatherCode: z.number(),
    isDay: z.boolean(),
    windSpeed: z.number(),
    windDirection: z.number(),
    precipitation: z.number(),
    cloudCover: z.number(),
    pressure: z.number(),
  }),
  hourly: z.array(z.object({
    time: z.string(),
    temperature: z.number(),
    apparentTemperature: z.number(),
    humidity: z.number(),
    precipitationProbability: z.number(),
    weatherCode: z.number(),
    windSpeed: z.number(),
    visibility: z.number(),
  })),
  daily: z.array(z.object({
    date: z.string(),
    weatherCode: z.number(),
    temperatureMax: z.number(),
    temperatureMin: z.number(),
    apparentTemperatureMax: z.number(),
    apparentTemperatureMin: z.number(),
    precipitationProbability: z.number(),
    sunrise: z.string(),
    sunset: z.string(),
    uvIndexMax: z.number(),
  })),
})

type WeatherCacheListener = (snapshot: WeatherSnapshot | null) => void

const listeners = new Map<string, Set<WeatherCacheListener>>()
const inflightRequests = new Map<string, Promise<WeatherSnapshot>>()

/** 根据地点和单位生成稳定缓存键。 */
export const getWeatherCacheKey = (settings: WeatherSettings) => {
  const location = settings.location
  if (!location) return null
  const latitude = location.latitude.toFixed(4)
  const longitude = location.longitude.toFixed(4)
  return `${latitude},${longitude}:${settings.temperatureUnit}`
}

const getStorageKey = (key: string) => `${WEATHER_CACHE_PREFIX}${key}`

/** 读取并校验本机天气缓存。 */
export const readWeatherCache = (key: string): WeatherSnapshot | null => {
  try {
    const value = localStorage.getItem(getStorageKey(key))
    if (!value) return null
    return weatherSnapshotSchema.parse(JSON.parse(value))
  } catch (error) {
    console.error('读取天气缓存失败', error)
    try {
      localStorage.removeItem(getStorageKey(key))
    } catch (removeError) {
      console.error('清理损坏天气缓存失败', removeError)
    }
    return null
  }
}

const writeWeatherCache = (key: string, snapshot: WeatherSnapshot) => {
  try {
    localStorage.setItem(getStorageKey(key), JSON.stringify(snapshot))
  } catch (error) {
    console.error('写入天气缓存失败', error)
  }
  listeners.get(key)?.forEach((listener) => listener(snapshot))
}

/** 订阅同地点天气缓存更新。 */
export const subscribeWeatherCache = (
  key: string,
  listener: WeatherCacheListener,
) => {
  const current = listeners.get(key) ?? new Set<WeatherCacheListener>()
  current.add(listener)
  listeners.set(key, current)
  return () => {
    current.delete(listener)
    if (current.size === 0) listeners.delete(key)
  }
}

/** 获取天气；非强制模式仅在缓存超过两小时时请求。 */
export const loadWeather = async (
  settings: WeatherSettings,
  force = false,
): Promise<WeatherSnapshot | null> => {
  const key = getWeatherCacheKey(settings)
  if (!key || !settings.location) return null
  const cached = readWeatherCache(key)
  if (!force && cached && Date.now() - cached.fetchedAt < WEATHER_CACHE_TTL_MS) {
    return cached
  }

  const inflight = inflightRequests.get(key)
  if (inflight) return inflight

  const request = fetchWeatherSnapshot(settings.location, settings.temperatureUnit)
    .then((snapshot) => {
      writeWeatherCache(key, snapshot)
      return snapshot
    })
    .catch((error: unknown) => {
      console.error('更新天气失败', error)
      throw error
    })
    .finally(() => {
      inflightRequests.delete(key)
    })
  inflightRequests.set(key, request)
  return request
}
