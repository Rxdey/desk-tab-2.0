import type { ClockSettings } from '../settings'

type AnalogClockProps = {
  now: Date
  settings: ClockSettings
  size: 'compact' | 'medium' | 'large'
}

/** CSS 指针模拟表盘，不启动独立动画循环。 */
export const AnalogClock = ({ now, settings, size }: AnalogClockProps) => {
  const seconds = now.getSeconds()
  const minutes = now.getMinutes() + seconds / 60
  const hours = (now.getHours() % 12) + minutes / 60
  const compact = size === 'compact'
  const medium = size === 'medium'
  const dialSize = compact ? 112 : medium ? 176 : 216
  const radius = compact ? 45 : medium ? 72 : 90

  return (
    <div
      className="relative shrink-0 rounded-full border border-white/12 bg-white/[0.025] shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]"
      style={{ width: dialSize, height: dialSize }}
    >
      {Array.from({ length: 12 }).map((_, index) => (
        <span
          className="absolute left-1/2 top-1/2 rounded-full bg-current opacity-65"
          key={index}
          style={{
            width: compact ? 2 : 3,
            height: index % 3 === 0 ? (compact ? 8 : 13) : (compact ? 5 : 8),
            transform: `translate(-50%, -50%) rotate(${index * 30}deg) translateY(-${radius}px)`,
          }}
        />
      ))}
      <span
        className="absolute bottom-1/2 left-1/2 rounded-full bg-current shadow-[0_2px_4px_rgba(0,0,0,0.2)]"
        style={{
          width: compact ? 4 : 7,
          height: compact ? 28 : medium ? 45 : 55,
          transform: `translateX(-50%) rotate(${hours * 30}deg)`,
          transformOrigin: '50% 100%',
        }}
      />
      <span
        className="absolute bottom-1/2 left-1/2 rounded-full bg-current opacity-90 shadow-[0_2px_4px_rgba(0,0,0,0.18)]"
        style={{
          width: compact ? 3 : 5,
          height: compact ? 39 : medium ? 62 : 76,
          transform: `translateX(-50%) rotate(${minutes * 6}deg)`,
          transformOrigin: '50% 100%',
        }}
      />
      {settings.showSeconds ? (
        <span
          className="absolute bottom-1/2 left-1/2 rounded-full"
          style={{
            width: compact ? 1.5 : 2,
            height: compact ? 42 : medium ? 69 : 84,
            background: settings.accentColor,
            transform: `translateX(-50%) rotate(${seconds * 6}deg)`,
            transformOrigin: '50% 100%',
          }}
        />
      ) : null}
      <span
        className="absolute left-1/2 top-1/2 rounded-full border-2 border-white/70 shadow-sm"
        style={{
          width: compact ? 8 : 13,
          height: compact ? 8 : 13,
          background: settings.accentColor,
          transform: 'translate(-50%, -50%)',
        }}
      />
    </div>
  )
}
