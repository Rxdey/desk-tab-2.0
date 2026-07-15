import type { JsonValue } from '@/types/desktop'

/** 天气组件固定城市。 */
export type WeatherLocation = Record<string, JsonValue> & {
  /** Open-Meteo 地点 ID；当前位置没有 ID。 */
  id: number | null
  /** 城市展示名。 */
  name: string
  /** 一级行政区。 */
  admin1: string
  /** 国家或地区。 */
  country: string
  /** 纬度。 */
  latitude: number
  /** 经度。 */
  longitude: number
  /** IANA 时区。 */
  timezone: string
}

/** 温度单位。 */
export type WeatherTemperatureUnit = 'celsius' | 'fahrenheit'

/** 天气组件设置。 */
export type WeatherSettings = Record<string, JsonValue> & {
  /** 固定城市；未配置时不请求天气。 */
  location: WeatherLocation | null
  /** 温度单位。 */
  temperatureUnit: WeatherTemperatureUnit
  /** 背景模式。 */
  backgroundMode: 'dynamic' | 'solid'
  /** 纯色背景。 */
  backgroundColor: string
}

/** 当前天气。 */
export type WeatherCurrent = {
  time: string
  temperature: number
  apparentTemperature: number
  humidity: number
  weatherCode: number
  isDay: boolean
  windSpeed: number
  windDirection: number
  precipitation: number
  cloudCover: number
  pressure: number
}

/** 单小时天气。 */
export type WeatherHourly = {
  time: string
  temperature: number
  apparentTemperature: number
  humidity: number
  precipitationProbability: number
  weatherCode: number
  windSpeed: number
  visibility: number
}

/** 单日天气。 */
export type WeatherDaily = {
  date: string
  weatherCode: number
  temperatureMax: number
  temperatureMin: number
  apparentTemperatureMax: number
  apparentTemperatureMin: number
  precipitationProbability: number
  sunrise: string
  sunset: string
  uvIndexMax: number
}

/** 已规范化天气快照。 */
export type WeatherSnapshot = {
  location: WeatherLocation
  temperatureUnit: WeatherTemperatureUnit
  timezone: string
  fetchedAt: number
  current: WeatherCurrent
  hourly: WeatherHourly[]
  daily: WeatherDaily[]
}

/** 城市检索结果。 */
export type WeatherLocationSearchResult = WeatherLocation
