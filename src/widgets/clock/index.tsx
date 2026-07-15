import { useTheme } from 'next-themes'

import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'

import { useClockNow, type WidgetViewProps } from '../runtime'
import { ClockSettingsView } from './settings-view'
import { normalizeClockSettings } from './settings'
import { AnalogClock } from './views/analog-clock'
import { DigitalClock } from './views/digital-clock'
import { HeroClock } from './views/hero-clock'

/** 判断十六进制背景色是否适合使用深色前景。 */
const isLightHexColor = (color: string) => {
  const normalized = color.trim().replace(/^#/, '')
  const expanded = normalized.length === 3
    ? normalized.split('').map((character) => character.repeat(2)).join('')
    : normalized
  if (!/^[0-9a-fA-F]{6}$/.test(expanded)) return null

  const [red, green, blue] = [0, 2, 4].map((offset) =>
    Number.parseInt(expanded.slice(offset, offset + 2), 16),
  )
  return (red * 299 + green * 587 + blue * 114) / 1000 >= 160
}

const ClockView = ({ item, size, isActive }: WidgetViewProps) => {
  const settings = normalizeClockSettings(item.settings)
  const now = useClockNow(isActive, settings.showSeconds)
  const backgroundUrl = useAssetObjectUrl(item.assets.background)
  const { resolvedTheme } = useTheme()
  const backgroundIsLight = backgroundUrl
    ? null
    : isLightHexColor(settings.backgroundColor)
  const isLight = settings.theme === 'light' || (
    settings.theme === 'auto' &&
    (backgroundIsLight ?? resolvedTheme === 'light')
  )
  const foreground = isLight ? '#171717' : '#ffffff'
  const overlayOpacity = settings.backgroundOverlay / 100
  const imageOverlay = isLight
    ? `linear-gradient(135deg, rgba(255,255,255,${overlayOpacity * 0.72}), rgba(255,255,255,${overlayOpacity * 0.18}) 52%, rgba(255,255,255,${overlayOpacity * 0.46}))`
    : `linear-gradient(135deg, rgba(0,0,0,${overlayOpacity * 0.7}), rgba(0,0,0,${overlayOpacity * 0.16}) 52%, rgba(0,0,0,${overlayOpacity * 0.42}))`

  return (
    <div
      className="relative size-full overflow-hidden"
      style={{ color: foreground, backgroundColor: settings.backgroundColor }}
    >
        {backgroundUrl ? (
          <div
            className="absolute -inset-3 bg-cover bg-center"
            style={{
              backgroundImage: `url(${backgroundUrl})`,
              filter: `blur(${settings.backgroundBlur}px)`,
            }}
          />
        ) : null}
        {backgroundUrl ? (
          <div className="absolute inset-0" style={{ background: imageOverlay }} />
        ) : null}
        <div className="relative size-full">
          {size.id === '1x1' ? (
            <div className="flex size-full items-center justify-center">
              <AnalogClock now={now} settings={settings} size="compact" />
            </div>
          ) : size.id === '2x1' ? (
            <div className="flex size-full items-center px-7 py-4">
              <DigitalClock now={now} settings={settings} />
            </div>
          ) : size.id === '2x2' ? (
            <div className="flex size-full items-center justify-center">
              <AnalogClock now={now} settings={settings} size="large" />
            </div>
          ) : (
            <HeroClock now={now} settings={settings} />
          )}
        </div>
    </div>
  )
}

export const WidgetView = ClockView
export const WidgetSettingsView = ClockSettingsView
