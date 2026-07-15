import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useMemo, useState } from 'react'

import { AppModal } from '@/components/common/AppModal'
import type { DesktopItemAppearance } from '@/types/desktop'
import type { WidgetDetailViewProps } from '../runtime'

import { normalizeWeatherSettings, toWeatherJsonSettings } from './settings'
import type { WeatherSettings } from './types'
import { useWeather } from './use-weather'
import { getWeatherBackground, getWeatherVisual } from './weather-code'
import { WeatherSettingsPanel } from './weather-settings-panel'

const formatTemperature = (value: number) => `${Math.round(value)}°`
const formatTime = (value: string) => value.slice(11, 16)
const formatUpdatedAt = (value: number) => new Intl.DateTimeFormat('zh-CN', {
  hour: '2-digit',
  minute: '2-digit',
}).format(value)

const getWeekday = (value: string, index: number) => index === 0
  ? '今天'
  : new Intl.DateTimeFormat('zh-CN', { weekday: 'short' }).format(new Date(`${value}T12:00:00`))

/** 沉浸式天气详情，管理入口只以内部覆盖层出现。 */
export const WeatherDetailView = ({
  item,
  size,
  grid,
  iconStyle,
  settingsInitiallyOpen,
  onClose,
  onSave,
}: WidgetDetailViewProps) => {
  const settings = normalizeWeatherSettings(item.settings)
  const [settingsOpen, setSettingsOpen] = useState(
    settingsInitiallyOpen || !settings.location,
  )
  const [saveError, setSaveError] = useState('')
  const { snapshot, loading, error, refresh } = useWeather(settings, true)

  useEffect(() => {
    if (!settings.location) setSettingsOpen(true)
  }, [settings.location])

  const hourly = useMemo(() => {
    if (!snapshot) return []
    const startIndex = Math.max(
      0,
      snapshot.hourly.findIndex((item) => item.time >= snapshot.current.time),
    )
    return snapshot.hourly.slice(startIndex, startIndex + 12)
  }, [snapshot])

  const visual = getWeatherVisual(snapshot?.current.weatherCode ?? 1)
  const background = snapshot
    ? getWeatherBackground(snapshot.current.weatherCode, snapshot.current.isDay)
    : 'linear-gradient(145deg, #284760 0%, #547d91 58%, #9b8f91 130%)'

  const applySettings = (
    next: WeatherSettings,
    sizeId: string,
    appearance: DesktopItemAppearance,
  ) => {
    const success = onSave(toWeatherJsonSettings(next), sizeId, appearance)
    setSaveError(success ? '' : '保存失败，当前桌面无法应用该设置')
    return success
  }

  return (
    <AppModal
      childrenClassName="h-full max-h-none overflow-hidden p-0"
      className="h-[min(86vh,560px)] max-h-none w-[min(94vw,920px)] border-0 bg-transparent text-white shadow-none"
      closeable={false}
      footer={false}
      onClose={onClose}
      open
      origin="center"
      title={false}
    >
      <div
        className="relative size-full overflow-hidden rounded-[28px] text-white"
        style={{ background }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(180deg,rgba(8,24,42,0.02),rgba(8,24,42,0.16))]" />
        <div className="pointer-events-none absolute -left-24 -top-32 size-96 rounded-full bg-white/8 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-44 right-10 size-[420px] rounded-full bg-slate-950/16 blur-3xl" />

        <div className="relative flex size-full flex-col px-7 py-6 sm:px-9 sm:py-7">
          <header className="flex items-start justify-between gap-4 pr-1">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-sm font-medium text-white/88">
                <span className="i-lucide-map-pin text-sm" />
                <span className="truncate">{settings.location?.name ?? '尚未选择城市'}</span>
              </div>
              {settings.location ? (
                <div className="mt-1 text-xs text-white/58">
                  {[settings.location.admin1, settings.location.country].filter(Boolean).join(' · ')}
                </div>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                aria-label="刷新天气"
                className="flex size-9 items-center justify-center rounded-full bg-slate-950/16 text-white/88 backdrop-blur-md transition-colors hover:bg-slate-950/24 hover:text-white disabled:opacity-45"
                disabled={!settings.location || loading}
                onClick={() => void refresh()}
                type="button"
              >
                <span className={loading ? 'i-lucide-loader-circle animate-spin' : 'i-lucide-refresh-cw'} />
              </button>
              <button
                aria-label="天气设置"
                className="flex size-9 items-center justify-center rounded-full bg-slate-950/16 text-white/88 backdrop-blur-md transition-colors hover:bg-slate-950/24 hover:text-white"
                onClick={() => setSettingsOpen(true)}
                type="button"
              >
                <span className="i-lucide-settings-2" />
              </button>
              <button
                aria-label="关闭"
                className="flex size-9 items-center justify-center rounded-full bg-slate-950/16 text-white/88 backdrop-blur-md transition-colors hover:bg-slate-950/24 hover:text-white"
                onClick={onClose}
                type="button"
              >
                <span className="i-lucide-x text-lg" />
              </button>
            </div>
          </header>

          {!settings.location ? (
            <div className="flex flex-1 flex-col items-start justify-center pb-10">
              <span className="i-lucide-cloud-sun text-[96px] text-white/84" />
              <div className="mt-5 text-4xl font-light tracking-tight">选择一个城市</div>
              <div className="mt-3 max-w-sm text-sm leading-6 text-white/58">
                设置城市后，这里会展示当前天气、逐小时趋势与未来七天预报。
              </div>
            </div>
          ) : snapshot ? (
            <>
              <section className="mt-4 flex items-end justify-between gap-8">
                <div className="flex items-center gap-6">
                  <span className={`${visual.icon} text-[82px] text-white/92`} />
                  <div>
                    <div className="text-[76px] leading-[0.9] font-extralight tracking-[-0.06em]">
                      {formatTemperature(snapshot.current.temperature)}
                    </div>
                    <div className="mt-3 text-sm text-white/82">
                      {visual.label} · 体感 {formatTemperature(snapshot.current.apparentTemperature)}
                    </div>
                  </div>
                </div>
                <div className="hidden grid-cols-2 gap-x-8 gap-y-3 rounded-2xl bg-slate-950/13 px-5 py-3.5 text-right backdrop-blur-sm sm:grid">
                  <div>
                    <div className="text-[11px] text-white/58">湿度</div>
                    <div className="mt-1 text-sm font-medium">{snapshot.current.humidity}%</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/58">风速</div>
                    <div className="mt-1 text-sm font-medium">{snapshot.current.windSpeed} {settings.temperatureUnit === 'fahrenheit' ? 'mph' : 'km/h'}</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/58">降水</div>
                    <div className="mt-1 text-sm font-medium">{snapshot.current.precipitation} mm</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-white/58">气压</div>
                    <div className="mt-1 text-sm font-medium">{Math.round(snapshot.current.pressure)} hPa</div>
                  </div>
                </div>
              </section>

              <section className="mt-5 rounded-[20px] bg-slate-950/13 px-5 py-3.5 backdrop-blur-sm">
                <div className="no-scrollbar flex gap-7 overflow-x-auto">
                  {hourly.map((hour, index) => {
                    const hourVisual = getWeatherVisual(hour.weatherCode)
                    return (
                      <div className="flex min-w-11 flex-col items-center" key={hour.time}>
                        <div className="text-[11px] text-white/62">{index === 0 ? '现在' : formatTime(hour.time)}</div>
                        <span className={`${hourVisual.icon} mt-2 text-xl text-white/92`} />
                        <div className="mt-2 text-sm font-medium">{formatTemperature(hour.temperature)}</div>
                        <div className="mt-1 text-[10px] text-sky-100/78">{hour.precipitationProbability}%</div>
                      </div>
                    )
                  })}
                </div>
              </section>

              <section className="mt-4 grid grid-cols-7 gap-2 rounded-[20px] bg-slate-950/13 px-3 py-3.5 backdrop-blur-sm">
                {snapshot.daily.map((day, index) => {
                  const dayVisual = getWeatherVisual(day.weatherCode)
                  return (
                    <div className="flex min-w-0 flex-col items-center" key={day.date}>
                      <div className="text-[11px] text-white/64">{getWeekday(day.date, index)}</div>
                      <span className={`${dayVisual.icon} mt-2 text-xl text-white/92`} />
                      <div className="mt-2 whitespace-nowrap text-xs">
                        <span className="font-medium">{formatTemperature(day.temperatureMax)}</span>
                        <span className="ml-1 text-white/58">{formatTemperature(day.temperatureMin)}</span>
                      </div>
                    </div>
                  )
                })}
              </section>

              <footer className="mt-3 flex items-center justify-between text-[10px] text-white/52">
                <span>{error || `更新于 ${formatUpdatedAt(snapshot.fetchedAt)}`}</span>
                <a className="hover:text-white/82" href="https://open-meteo.com/" rel="noreferrer" target="_blank">
                  Open-Meteo
                </a>
              </footer>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center">
              <span className={loading ? 'i-lucide-loader-circle animate-spin text-4xl' : 'i-lucide-cloud-off text-4xl'} />
              <div className="mt-4 text-sm text-white/68">{error || '正在获取天气…'}</div>
              {error ? (
                <button className="mt-4 rounded-full bg-white/12 px-4 py-2 text-xs hover:bg-white/18" onClick={() => void refresh()} type="button">
                  重新加载
                </button>
              ) : null}
            </div>
          )}
        </div>

        <AnimatePresence>
          {settingsOpen ? (
            <motion.div
              animate={{ x: 0 }}
              className="absolute inset-y-0 right-0 z-20 w-[min(100%,360px)] border-l border-white/10 will-change-transform"
              exit={{ x: 32 }}
              initial={{ x: 32 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            >
              <WeatherSettingsPanel
                appearance={item.appearance ?? {}}
                error={saveError}
                grid={grid}
                iconStyle={iconStyle}
                onApply={applySettings}
                onClose={() => {
                  if (settings.location) setSettingsOpen(false)
                }}
                settings={settings}
                sizeId={size.id}
              />
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </AppModal>
  )
}
