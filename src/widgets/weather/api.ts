import { z } from 'zod'

import type {
  WeatherLocation,
  WeatherLocationSearchResult,
  WeatherSnapshot,
  WeatherTemperatureUnit,
} from './types'

const WEATHER_API_URL = 'https://api.open-meteo.com/v1/forecast'
const GEOCODING_API_URL = 'https://geocoding-api.open-meteo.com/v1/search'

const currentSchema = z.object({
  time: z.string(),
  temperature_2m: z.number(),
  apparent_temperature: z.number(),
  relative_humidity_2m: z.number(),
  weather_code: z.number(),
  is_day: z.number(),
  wind_speed_10m: z.number(),
  wind_direction_10m: z.number(),
  precipitation: z.number(),
  cloud_cover: z.number(),
  surface_pressure: z.number(),
})

const hourlySchema = z.object({
  time: z.array(z.string()),
  temperature_2m: z.array(z.number()),
  apparent_temperature: z.array(z.number()),
  relative_humidity_2m: z.array(z.number()),
  precipitation_probability: z.array(z.number()),
  weather_code: z.array(z.number()),
  wind_speed_10m: z.array(z.number()),
  visibility: z.array(z.number()),
})

const dailySchema = z.object({
  time: z.array(z.string()),
  weather_code: z.array(z.number()),
  temperature_2m_max: z.array(z.number()),
  temperature_2m_min: z.array(z.number()),
  apparent_temperature_max: z.array(z.number()),
  apparent_temperature_min: z.array(z.number()),
  precipitation_probability_max: z.array(z.number()),
  sunrise: z.array(z.string()),
  sunset: z.array(z.string()),
  uv_index_max: z.array(z.number()),
})

const forecastSchema = z.object({
  timezone: z.string(),
  current: currentSchema,
  hourly: hourlySchema,
  daily: dailySchema,
})

const geocodingSchema = z.object({
  results: z.array(z.object({
    id: z.number(),
    name: z.string(),
    latitude: z.number(),
    longitude: z.number(),
    timezone: z.string().optional(),
    country: z.string().optional(),
    admin1: z.string().optional(),
  })).optional(),
})

const ensureResponseOk = async (response: Response, action: string) => {
  if (response.ok) return
  const detail = await response.text().catch(() => '')
  throw new Error(`${action}失败：HTTP ${response.status}${detail ? ` · ${detail}` : ''}`)
}

/** 搜索 Open-Meteo 城市。 */
export const searchWeatherLocations = async (
  query: string,
  signal?: AbortSignal,
): Promise<WeatherLocationSearchResult[]> => {
  const trimmed = query.trim()
  if (trimmed.length < 2) return []

  const url = new URL(GEOCODING_API_URL)
  url.searchParams.set('name', trimmed)
  url.searchParams.set('count', '8')
  url.searchParams.set('language', 'zh')
  url.searchParams.set('format', 'json')

  const response = await fetch(url, { signal })
  await ensureResponseOk(response, '搜索城市')
  const parsed = geocodingSchema.parse(await response.json())
  return (parsed.results ?? []).map((item) => ({
    id: item.id,
    name: item.name,
    admin1: item.admin1 ?? '',
    country: item.country ?? '',
    latitude: item.latitude,
    longitude: item.longitude,
    timezone: item.timezone ?? 'auto',
  }))
}

/** 获取并规范化天气详情。 */
export const fetchWeatherSnapshot = async (
  location: WeatherLocation,
  temperatureUnit: WeatherTemperatureUnit,
): Promise<WeatherSnapshot> => {
  const url = new URL(WEATHER_API_URL)
  url.searchParams.set('latitude', String(location.latitude))
  url.searchParams.set('longitude', String(location.longitude))
  url.searchParams.set('current', [
    'temperature_2m',
    'apparent_temperature',
    'relative_humidity_2m',
    'weather_code',
    'is_day',
    'wind_speed_10m',
    'wind_direction_10m',
    'precipitation',
    'cloud_cover',
    'surface_pressure',
  ].join(','))
  url.searchParams.set('hourly', [
    'temperature_2m',
    'apparent_temperature',
    'relative_humidity_2m',
    'precipitation_probability',
    'weather_code',
    'wind_speed_10m',
    'visibility',
  ].join(','))
  url.searchParams.set('daily', [
    'weather_code',
    'temperature_2m_max',
    'temperature_2m_min',
    'apparent_temperature_max',
    'apparent_temperature_min',
    'precipitation_probability_max',
    'sunrise',
    'sunset',
    'uv_index_max',
  ].join(','))
  url.searchParams.set('forecast_days', '7')
  url.searchParams.set('timezone', location.timezone || 'auto')
  if (temperatureUnit === 'fahrenheit') {
    url.searchParams.set('temperature_unit', 'fahrenheit')
    url.searchParams.set('wind_speed_unit', 'mph')
  }

  const response = await fetch(url)
  await ensureResponseOk(response, '获取天气')
  const data = forecastSchema.parse(await response.json())

  return {
    location,
    temperatureUnit,
    timezone: data.timezone,
    fetchedAt: Date.now(),
    current: {
      time: data.current.time,
      temperature: data.current.temperature_2m,
      apparentTemperature: data.current.apparent_temperature,
      humidity: data.current.relative_humidity_2m,
      weatherCode: data.current.weather_code,
      isDay: data.current.is_day === 1,
      windSpeed: data.current.wind_speed_10m,
      windDirection: data.current.wind_direction_10m,
      precipitation: data.current.precipitation,
      cloudCover: data.current.cloud_cover,
      pressure: data.current.surface_pressure,
    },
    hourly: data.hourly.time.map((time, index) => ({
      time,
      temperature: data.hourly.temperature_2m[index] ?? 0,
      apparentTemperature: data.hourly.apparent_temperature[index] ?? 0,
      humidity: data.hourly.relative_humidity_2m[index] ?? 0,
      precipitationProbability: data.hourly.precipitation_probability[index] ?? 0,
      weatherCode: data.hourly.weather_code[index] ?? 0,
      windSpeed: data.hourly.wind_speed_10m[index] ?? 0,
      visibility: data.hourly.visibility[index] ?? 0,
    })),
    daily: data.daily.time.map((date, index) => ({
      date,
      weatherCode: data.daily.weather_code[index] ?? 0,
      temperatureMax: data.daily.temperature_2m_max[index] ?? 0,
      temperatureMin: data.daily.temperature_2m_min[index] ?? 0,
      apparentTemperatureMax: data.daily.apparent_temperature_max[index] ?? 0,
      apparentTemperatureMin: data.daily.apparent_temperature_min[index] ?? 0,
      precipitationProbability: data.daily.precipitation_probability_max[index] ?? 0,
      sunrise: data.daily.sunrise[index] ?? '',
      sunset: data.daily.sunset[index] ?? '',
      uvIndexMax: data.daily.uv_index_max[index] ?? 0,
    })),
  }
}
