import { useEffect, useState } from 'react'

import ColorSwatchPicker from '@/components/ColorSwatchPicker'
import { Button } from '@/components/ui/button'
import type {
  DesktopGridConfig,
  DesktopIconStyleConfig,
  DesktopItemAppearance,
} from '@/types/desktop'
import { cn } from '@/utils'
import { WidgetAppearanceSettings } from '@/widgets/runtime'

import { searchWeatherLocations } from './api'
import { normalizeWeatherSettings } from './settings'
import type {
  WeatherLocation,
  WeatherLocationSearchResult,
  WeatherSettings,
} from './types'

const WEATHER_BACKGROUND_COLORS = [
  '#315b8a',
  '#426e78',
  '#595274',
  '#71545e',
  '#3f5968',
  '#26354f',
] as const

type WeatherSettingsPanelProps = {
  settings: WeatherSettings
  sizeId: string
  appearance: DesktopItemAppearance
  grid: DesktopGridConfig
  iconStyle: DesktopIconStyleConfig
  error: string
  onApply: (
    settings: WeatherSettings,
    sizeId: string,
    appearance: DesktopItemAppearance,
  ) => boolean
  onClose: () => void
}

const formatLocationMeta = (location: WeatherLocation) =>
  [location.admin1, location.country].filter(Boolean).join(' · ')

/** 天气详情内部设置层，城市搜索只在用户输入时请求。 */
export const WeatherSettingsPanel = ({
  settings,
  sizeId,
  appearance,
  grid,
  iconStyle,
  error,
  onApply,
  onClose,
}: WeatherSettingsPanelProps) => {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<WeatherLocationSearchResult[]>([])
  const [searching, setSearching] = useState(false)
  const [locating, setLocating] = useState(false)
  const [localError, setLocalError] = useState('')

  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed.length < 2) {
      setResults([])
      setSearching(false)
      return
    }

    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      setSearching(true)
      setLocalError('')
      void searchWeatherLocations(trimmed, controller.signal)
        .then(setResults)
        .catch((searchError: unknown) => {
          if (controller.signal.aborted) return
          console.error('搜索天气城市失败', searchError)
          setLocalError('城市搜索失败，请稍后重试')
          setResults([])
        })
        .finally(() => {
          if (!controller.signal.aborted) setSearching(false)
        })
    }, 350)

    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [query])

  const applyPatch = (
    patch: Partial<WeatherSettings>,
    nextSizeId = sizeId,
    nextAppearance = appearance,
  ) => {
    setLocalError('')
    const nextSettings = normalizeWeatherSettings({ ...settings, ...patch })
    if (!onApply(nextSettings, nextSizeId, nextAppearance)) {
      setLocalError('保存失败，当前桌面可能无法使用该尺寸')
      return false
    }
    return true
  }

  const selectLocation = (location: WeatherLocation) => {
    if (!applyPatch({ location })) return
    setQuery('')
    setResults([])
  }

  const useCurrentLocation = () => {
    if (!navigator.geolocation) {
      setLocalError('当前浏览器不支持定位服务')
      return
    }
    setLocating(true)
    setLocalError('')
    navigator.geolocation.getCurrentPosition(
      (position) => {
        selectLocation({
          id: null,
          name: '当前位置',
          admin1: '',
          country: '',
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'auto',
        })
        setLocating(false)
      },
      (locationError) => {
        console.error('获取当前位置失败', locationError)
        setLocalError(
          locationError.code === locationError.PERMISSION_DENIED
            ? '定位权限已被拒绝，可改用城市搜索'
            : '暂时无法获取当前位置',
        )
        setLocating(false)
      },
      { enableHighAccuracy: false, maximumAge: 30 * 60 * 1000, timeout: 10_000 },
    )
  }

  return (
    <aside className="flex h-full w-full flex-col overflow-y-auto bg-[#14283d]/95 px-5 py-5 text-white backdrop-blur-xl">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-base font-semibold">天气设置</div>
          <div className="mt-0.5 text-xs text-white/48">城市与桌面显示</div>
        </div>
        <button
          aria-label="收起设置"
          className="flex size-9 items-center justify-center rounded-full bg-white/9 text-white/76 transition-colors hover:bg-white/16 hover:text-white"
          onClick={onClose}
          type="button"
        >
          <span className="i-lucide-chevron-right text-lg" />
        </button>
      </div>

      <section className="mt-6">
        <div className="mb-2 text-xs font-medium tracking-wide text-white/52">位置</div>
        {settings.location ? (
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-white/10 px-3.5 py-3">
            <span className="i-lucide-map-pin shrink-0 text-lg text-sky-200" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">{settings.location.name}</div>
              {formatLocationMeta(settings.location) ? (
                <div className="mt-0.5 truncate text-[11px] text-white/48">
                  {formatLocationMeta(settings.location)}
                </div>
              ) : null}
            </div>
          </div>
        ) : null}

        <div className="relative">
          <span className="i-lucide-search absolute left-3 top-1/2 -translate-y-1/2 text-base text-white/42" />
          <input
            className="h-10 w-full rounded-xl border border-white/12 bg-white/9 pl-9 pr-3 text-sm text-white outline-none placeholder:text-white/38 focus:border-white/28 focus:bg-white/12"
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索城市或地区"
            value={query}
          />
        </div>

        {query.trim().length >= 2 ? (
          <div className="mt-2 max-h-48 overflow-y-auto rounded-xl bg-black/20 p-1">
            {searching ? (
              <div className="flex items-center justify-center gap-2 px-3 py-5 text-xs text-white/56">
                <span className="i-lucide-loader-circle animate-spin" />
                搜索中
              </div>
            ) : results.length > 0 ? (
              results.map((location) => (
                <button
                  className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-white/10"
                  key={`${location.id}-${location.latitude}-${location.longitude}`}
                  onClick={() => selectLocation(location)}
                  type="button"
                >
                  <span className="i-lucide-map-pin shrink-0 text-sm text-white/48" />
                  <span className="min-w-0">
                    <span className="block truncate text-sm">{location.name}</span>
                    <span className="block truncate text-[11px] text-white/44">
                      {formatLocationMeta(location) || '位置结果'}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <div className="px-3 py-5 text-center text-xs text-white/48">没有找到相关城市</div>
            )}
          </div>
        ) : null}

        <Button
          className="mt-2 h-9 w-full border-white/12 bg-white/8 text-white hover:bg-white/14 hover:text-white"
          disabled={locating}
          onClick={useCurrentLocation}
          type="button"
          variant="outline"
        >
          <span className={locating ? 'i-lucide-loader-circle animate-spin' : 'i-lucide-navigation'} />
          {locating ? '定位中…' : '使用当前位置'}
        </Button>
      </section>

      <section className="mt-6">
        <div className="mb-2 text-xs font-medium tracking-wide text-white/52">温度单位</div>
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-black/16 p-1">
          {(['celsius', 'fahrenheit'] as const).map((unit) => (
            <button
              className={cn(
                'h-8 rounded-lg text-xs font-medium transition-colors',
                settings.temperatureUnit === unit
                  ? 'bg-white text-slate-900'
                  : 'text-white/58 hover:bg-white/8 hover:text-white',
              )}
              key={unit}
              onClick={() => applyPatch({ temperatureUnit: unit })}
              type="button"
            >
              {unit === 'celsius' ? '摄氏度 °C' : '华氏度 °F'}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-2 text-xs font-medium tracking-wide text-white/52">桌面背景</div>
        <div className="grid grid-cols-2 gap-2">
          {(['dynamic', 'solid'] as const).map((mode) => (
            <button
              className={cn(
                'h-9 rounded-xl border text-xs transition-colors',
                settings.backgroundMode === mode
                  ? 'border-white/52 bg-white/16 text-white'
                  : 'border-white/10 bg-white/6 text-white/56 hover:bg-white/10',
              )}
              key={mode}
              onClick={() => applyPatch({ backgroundMode: mode })}
              type="button"
            >
              {mode === 'dynamic' ? '跟随天气' : '纯色'}
            </button>
          ))}
        </div>
        {settings.backgroundMode === 'solid' ? (
          <ColorSwatchPicker
            className="mt-3"
            onChange={(backgroundColor) => applyPatch({ backgroundColor })}
            presetColors={WEATHER_BACKGROUND_COLORS}
            value={settings.backgroundColor}
          />
        ) : null}
      </section>

      <section className="mt-6">
        <div className="mb-2 text-xs font-medium tracking-wide text-white/52">组件尺寸</div>
        <div className="grid grid-cols-2 gap-2">
          {['1x1', '2x1'].map((candidate) => (
            <button
              className={cn(
                'h-9 rounded-xl border text-xs transition-colors',
                sizeId === candidate
                  ? 'border-white/52 bg-white/16 text-white'
                  : 'border-white/10 bg-white/6 text-white/56 hover:bg-white/10',
              )}
              key={candidate}
              onClick={() => applyPatch({}, candidate)}
              type="button"
            >
              {candidate.replace('x', '×')}
            </button>
          ))}
        </div>
      </section>

      <section className="mt-6">
        <div className="mb-2 text-xs font-medium tracking-wide text-white/52">组件外观</div>
        <WidgetAppearanceSettings
          appearance={appearance}
          grid={grid}
          iconStyle={iconStyle}
          onChange={(nextAppearance) => {
            applyPatch({}, sizeId, nextAppearance)
          }}
          variant="inverse"
        />
      </section>

      {(localError || error) ? (
        <div className="mt-4 rounded-xl bg-red-500/16 px-3 py-2 text-xs text-red-100">
          {localError || error}
        </div>
      ) : null}

      <div className="mt-auto pt-8 text-[11px] leading-5 text-white/38">
        天气数据由{' '}
        <a
          className="text-white/62 underline-offset-2 hover:underline"
          href="https://open-meteo.com/"
          rel="noreferrer"
          target="_blank"
        >
          Open-Meteo
        </a>{' '}
        提供
        <br />
        天气最多每两小时自动更新一次
      </div>
    </aside>
  )
}
