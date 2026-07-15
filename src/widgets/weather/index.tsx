import type { WidgetViewProps } from '../runtime'
import { WeatherDetailView } from './weather-detail-view'
import { WeatherSettingsView } from './settings-view'
import { normalizeWeatherSettings } from './settings'
import { getWeatherBackground, getWeatherVisual } from './weather-code'
import { useWeather } from './use-weather'

const formatTemperature = (value: number) => `${Math.round(value)}°`

const WeatherView = ({ item, size, isActive }: WidgetViewProps) => {
  const settings = normalizeWeatherSettings(item.settings)
  const { snapshot, loading, error } = useWeather(settings, isActive)
  const location = settings.location

  if (!location) {
    return (
      <div className="flex size-full flex-col items-center justify-center bg-white px-4 text-slate-700">
        <span className="i-lucide-map-pin mb-2 text-[34px] text-sky-500" />
        <span className="text-sm font-semibold">选择城市</span>
      </div>
    )
  }

  if (!snapshot) {
    return (
      <div className="flex size-full flex-col items-center justify-center bg-[linear-gradient(145deg,#31536f,#6c8fa5)] px-4 text-white">
        <span className={loading ? 'i-lucide-loader-circle animate-spin text-3xl' : 'i-lucide-cloud-off text-3xl'} />
        <span className="mt-2 max-w-full truncate text-sm font-medium">
          {error ? '天气暂不可用' : location.name}
        </span>
      </div>
    )
  }

  const visual = getWeatherVisual(snapshot.current.weatherCode)
  const background = settings.backgroundMode === 'solid'
    ? settings.backgroundColor
    : getWeatherBackground(snapshot.current.weatherCode, snapshot.current.isDay)

  return (
    <div
      className="relative size-full overflow-hidden text-white"
      style={{ background }}
    >
        <div className="absolute -right-7 -top-8 size-28 rounded-full bg-white/9 blur-2xl" />
        {size.id === '1x1' ? (
          <div className="relative flex size-full flex-col items-center justify-center">
            <span className={`${visual.icon} text-[36px] text-white/96`} />
            <div className="mt-1.5 text-[31px] leading-none font-light tracking-tight">
              {formatTemperature(snapshot.current.temperature)}
            </div>
            <div className="mt-1 text-[11px] font-medium text-white/74">{visual.label}</div>
          </div>
        ) : (
          <div className="relative flex size-full flex-col px-6 py-4">
            <div className="truncate text-[13px] font-medium text-white/78">
              {location.name}
            </div>
            <div className="mt-1 flex min-h-0 flex-1 items-center justify-between">
              <div className="min-w-0">
                <div className="text-[39px] leading-none font-light tracking-[-0.04em]">
                  {formatTemperature(snapshot.current.temperature)}
                </div>
                <div className="mt-2 text-[11px] text-white/72">
                  {visual.label} · 体感 {formatTemperature(snapshot.current.apparentTemperature)}
                </div>
              </div>
              <div className="flex shrink-0 flex-col items-center pl-5">
                <span className={`${visual.icon} text-[44px] text-white/94`} />
                <div className="mt-2 text-[11px] font-medium text-white/72">
                  {formatTemperature(snapshot.daily[0]?.temperatureMax ?? snapshot.current.temperature)} / {formatTemperature(snapshot.daily[0]?.temperatureMin ?? snapshot.current.temperature)}
                </div>
              </div>
            </div>
          </div>
        )}
    </div>
  )
}

export const WidgetView = WeatherView
export const WidgetSettingsView = WeatherSettingsView
export const WidgetDetailView = WeatherDetailView
