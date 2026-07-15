export type WeatherVisual = {
  /** 中文天气描述。 */
  label: string
  /** 静态 Iconify 类名。 */
  icon: string
  /** 白天沉浸背景。 */
  dayGradient: string
  /** 夜间沉浸背景。 */
  nightGradient: string
}

const CLEAR: WeatherVisual = {
  label: '晴',
  icon: 'i-lucide-sun',
  dayGradient: 'linear-gradient(145deg, #2f9fe6 0%, #68c4ee 54%, #f0b36a 130%)',
  nightGradient: 'linear-gradient(145deg, #182957 0%, #304a80 58%, #795d91 130%)',
}

const PARTLY_CLOUDY: WeatherVisual = {
  label: '多云',
  icon: 'i-lucide-cloud-sun',
  dayGradient: 'linear-gradient(145deg, #4b91c4 0%, #75b3d3 56%, #d5b47e 130%)',
  nightGradient: 'linear-gradient(145deg, #203152 0%, #425d7d 62%, #806f89 130%)',
}

const OVERCAST: WeatherVisual = {
  label: '阴',
  icon: 'i-lucide-cloud',
  dayGradient: 'linear-gradient(145deg, #4f7898 0%, #719db6 56%, #a8c3cf 130%)',
  nightGradient: 'linear-gradient(145deg, #213149 0%, #405b72 60%, #718394 130%)',
}

const FOG: WeatherVisual = {
  label: '雾',
  icon: 'i-lucide-cloud-fog',
  dayGradient: 'linear-gradient(145deg, #668fa3 0%, #8fb1bd 58%, #c7d9db 130%)',
  nightGradient: 'linear-gradient(145deg, #293b4b 0%, #526d79 62%, #83959b 130%)',
}

const RAIN: WeatherVisual = {
  label: '雨',
  icon: 'i-lucide-cloud-rain',
  dayGradient: 'linear-gradient(145deg, #285c82 0%, #3f82a9 58%, #72a6bd 130%)',
  nightGradient: 'linear-gradient(145deg, #152a43 0%, #2c5677 58%, #547f98 130%)',
}

const SNOW: WeatherVisual = {
  label: '雪',
  icon: 'i-lucide-snowflake',
  dayGradient: 'linear-gradient(145deg, #6394b5 0%, #9fc7dc 58%, #e4f1f5 130%)',
  nightGradient: 'linear-gradient(145deg, #2d4564 0%, #6082a1 58%, #a4bac9 130%)',
}

const THUNDERSTORM: WeatherVisual = {
  label: '雷雨',
  icon: 'i-lucide-cloud-lightning',
  dayGradient: 'linear-gradient(145deg, #394a75 0%, #5d70a0 58%, #876fa0 130%)',
  nightGradient: 'linear-gradient(145deg, #191d3b 0%, #353c70 58%, #654f83 130%)',
}

/** 将 WMO 天气代码映射为本地视觉。 */
export const getWeatherVisual = (code: number): WeatherVisual => {
  if (code === 0) return CLEAR
  if (code === 1 || code === 2) return PARTLY_CLOUDY
  if (code === 3) return OVERCAST
  if (code === 45 || code === 48) return FOG
  if ((code >= 51 && code <= 67) || (code >= 80 && code <= 82)) return RAIN
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return SNOW
  if (code >= 95) return THUNDERSTORM
  return PARTLY_CLOUDY
}

/** 获取天气场景背景。 */
export const getWeatherBackground = (code: number, isDay: boolean) => {
  const visual = getWeatherVisual(code)
  return isDay ? visual.dayGradient : visual.nightGradient
}
