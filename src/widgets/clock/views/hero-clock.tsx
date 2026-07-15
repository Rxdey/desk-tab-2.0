import { AnalogClock } from './analog-clock'
import { DigitalClock } from './digital-clock'
import type { ClockSettings } from '../settings'

type HeroClockProps = {
  now: Date
  settings: ClockSettings
}

export const HeroClock = ({ now, settings }: HeroClockProps) => (
  <div className="flex size-full items-center justify-between gap-8 px-10 py-7">
    <div className="min-w-0 flex-1">
      <div className="mb-5 flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.24em] opacity-60">
        <span
          className="size-2 rounded-full shadow-[0_0_14px_currentColor]"
          style={{ background: settings.accentColor, color: settings.accentColor }}
        />
        DeskTab Time
      </div>
      <DigitalClock large now={now} settings={settings} />
    </div>
    <AnalogClock now={now} settings={settings} size="medium" />
  </div>
)
