import ColorSwatchPicker from '@/components/ColorSwatchPicker'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/utils'

import type { WidgetSettingsViewProps } from '../runtime'
import { normalizeClockSettings, type ClockSettings } from './settings'

const CLOCK_ACCENT_COLORS = [
  '#ffffff',
  '#fbbf24',
  '#fb7185',
  '#60a5fa',
  '#34d399',
  '#a78bfa',
] as const

const CLOCK_BACKGROUND_COLORS = [
  '#ffffff',
  '#f1f5f9',
  '#0f172a',
  '#1e293b',
  '#172554',
  '#3f1d2e',
] as const

const SettingSwitch = ({
  label,
  checked,
  onChange,
}: {
  label: string
  checked: boolean
  onChange: (checked: boolean) => void
}) => (
  <label className="flex items-center justify-between gap-4 rounded-xl bg-muted/45 px-3 py-2.5 text-sm">
    <span>{label}</span>
    <Switch checked={checked} onCheckedChange={onChange} size="sm" />
  </label>
)

export const ClockSettingsView = ({
  settings,
  assets,
  assetUrls,
  onSettingsChange,
  onAssetSelect,
  onAssetRemove,
}: WidgetSettingsViewProps) => {
  const value = normalizeClockSettings(settings)
  const update = (patch: Partial<ClockSettings>) =>
    onSettingsChange(normalizeClockSettings({ ...value, ...patch }))
  const backgroundUrl = assetUrls.background

  return (
    <div className="grid grid-cols-2 gap-5 max-sm:grid-cols-1">
      <div className="grid content-start gap-3">
        <div className="grid grid-cols-2 gap-2">
          <SettingSwitch
            checked={value.hourCycle === '24'}
            label="24 小时制"
            onChange={(checked) => update({ hourCycle: checked ? '24' : '12' })}
          />
          <SettingSwitch
            checked={value.showSeconds}
            label="显示秒"
            onChange={(showSeconds) => update({ showSeconds })}
          />
          <SettingSwitch
            checked={value.showDate}
            label="显示日期"
            onChange={(showDate) => update({ showDate })}
          />
          <SettingSwitch
            checked={value.showWeekday}
            label="显示星期"
            onChange={(showWeekday) => update({ showWeekday })}
          />
        </div>

        <div className="grid gap-2 rounded-xl border border-border p-3">
          <Label>主题</Label>
          <div className="grid grid-cols-3 gap-2">
            {(['auto', 'light', 'dark'] as const).map((theme) => (
              <Button
                className={cn('h-8', value.theme === theme && 'border-primary bg-primary/10')}
                key={theme}
                onClick={() => update({ theme })}
                type="button"
                variant="outline"
              >
                {theme === 'auto' ? '自动' : theme === 'light' ? '亮色' : '暗色'}
              </Button>
            ))}
          </div>
        </div>

        <div className="grid gap-2 rounded-xl border border-border p-3">
          <Label>强调色</Label>
          <ColorSwatchPicker
            className="mt-0"
            onChange={(accentColor) => update({ accentColor })}
            presetColors={CLOCK_ACCENT_COLORS}
            value={value.accentColor}
          />
        </div>
      </div>

      <div className="grid content-start gap-3">
        <div className="grid gap-2 rounded-xl border border-border p-3">
          <Label>背景色</Label>
          <ColorSwatchPicker
            className="mt-0"
            onChange={(backgroundColor) => update({ backgroundColor })}
            presetColors={CLOCK_BACKGROUND_COLORS}
            value={value.backgroundColor}
          />
        </div>

        <div className="grid gap-3 rounded-xl border border-border p-3">
          <div className="flex items-center justify-between gap-3">
            <Label>背景图片</Label>
            <div className="flex gap-2">
              {(assets.background || backgroundUrl) ? (
                <Button
                  className="h-8"
                  onClick={() => onAssetRemove('background')}
                  type="button"
                  variant="ghost"
                >
                  清除
                </Button>
              ) : null}
              <Button asChild className="h-8" variant="outline">
                <label>
                  选择图片
                  <input
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0]
                      event.target.value = ''
                      if (file) onAssetSelect('background', file)
                    }}
                    type="file"
                  />
                </label>
              </Button>
            </div>
          </div>
          <div
            className="aspect-[2/1] overflow-hidden rounded-xl border border-border bg-muted"
            style={{
              backgroundColor: value.backgroundColor,
              backgroundImage: backgroundUrl ? `url(${backgroundUrl})` : undefined,
              backgroundPosition: 'center',
              backgroundSize: 'cover',
            }}
          />
        </div>

        <div className="grid gap-4 rounded-xl border border-border p-3">
          <div className="grid grid-cols-[1fr_46px] items-center gap-3">
            <span className="text-sm text-muted-foreground">遮罩</span>
            <span className="text-right text-sm tabular-nums text-muted-foreground">
              {value.backgroundOverlay}%
            </span>
            <Slider
              className="col-span-2"
              max={80}
              min={0}
              onValueChange={([backgroundOverlay = 0]) => update({ backgroundOverlay })}
              step={1}
              value={[value.backgroundOverlay]}
            />
          </div>
          <div className="grid grid-cols-[1fr_46px] items-center gap-3">
            <span className="text-sm text-muted-foreground">模糊</span>
            <span className="text-right text-sm tabular-nums text-muted-foreground">
              {value.backgroundBlur}px
            </span>
            <Slider
              className="col-span-2"
              max={20}
              min={0}
              onValueChange={([backgroundBlur = 0]) => update({ backgroundBlur })}
              step={1}
              value={[value.backgroundBlur]}
            />
          </div>
        </div>
      </div>
    </div>
  )
}
