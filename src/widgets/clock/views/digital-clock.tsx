import type { ClockSettings } from '../settings'

type DigitalClockProps = {
  now: Date
  settings: ClockSettings
  large?: boolean
}

const formatTime = (now: Date, settings: ClockSettings) =>
  new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    second: settings.showSeconds ? '2-digit' : undefined,
    hour12: settings.hourCycle === '12',
  }).format(now)

const formatDate = (now: Date, settings: ClockSettings) =>
  new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: settings.showWeekday ? 'long' : undefined,
  }).format(now)

export const DigitalClock = ({ now, settings, large = false }: DigitalClockProps) => (
  <div className="flex min-w-0 flex-col justify-center">
    <div
      className="whitespace-nowrap font-light leading-none tracking-[-0.055em] tabular-nums drop-shadow-[0_3px_14px_rgba(0,0,0,0.24)]"
      style={{ fontSize: large ? 82 : 51 }}
    >
      {formatTime(now, settings)}
    </div>
    {settings.showDate ? (
      <div
        className="mt-3 truncate font-medium tracking-wide opacity-72"
        style={{ fontSize: large ? 19 : 14 }}
      >
        {formatDate(now, settings)}
      </div>
    ) : null}
  </div>
)
