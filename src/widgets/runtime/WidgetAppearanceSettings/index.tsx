import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import type {
  DesktopGridConfig,
  DesktopIconStyleConfig,
  DesktopItemAppearance,
} from '@/types/desktop'
import { cn } from '@/utils'

type WidgetAppearanceSettingsProps = {
  /** 当前实例外观覆盖。 */
  appearance: DesktopItemAppearance
  /** 全局网格配置。 */
  grid: DesktopGridConfig
  /** 全局图标外观。 */
  iconStyle: DesktopIconStyleConfig
  /** 更新完整外观覆盖。 */
  onChange: (appearance: DesktopItemAppearance) => void
  /** 深色天气面板使用反色样式。 */
  variant?: 'default' | 'inverse'
}

/** 移除指定覆盖字段，恢复跟随全局。 */
const omitAppearanceKeys = (
  appearance: DesktopItemAppearance,
  keys: Array<keyof DesktopItemAppearance>,
) => {
  const next = { ...appearance }
  keys.forEach((key) => delete next[key])
  return next
}

/** Widget 通用视觉设置，所有未写入字段都跟随全局。 */
export const WidgetAppearanceSettings = ({
  appearance,
  grid,
  iconStyle,
  onChange,
  variant = 'default',
}: WidgetAppearanceSettingsProps) => {
  const inverse = variant === 'inverse'
  const customLayout =
    appearance.sizeRatio !== undefined || appearance.verticalAlign !== undefined
  const customRadius = appearance.radiusRatio !== undefined
  const labelMode = appearance.showLabel === undefined
    ? 'global'
    : appearance.showLabel
      ? 'show'
      : 'hide'
  const mutedClass = inverse ? 'text-white/52' : 'text-muted-foreground'
  const panelClass = inverse
    ? 'bg-white/7 ring-1 ring-white/9'
    : 'border border-border bg-muted/20'

  return (
    <div className="grid gap-3">
      <div className={cn('rounded-xl p-3', panelClass)}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">自定义布局</div>
            <div className={cn('mt-0.5 text-[11px]', mutedClass)}>
              关闭时跟随全局图标大小和位置
            </div>
          </div>
          <Switch
            checked={customLayout}
            onCheckedChange={(checked) => {
              onChange(
                checked
                  ? {
                      ...appearance,
                      sizeRatio: grid.iconSizeRatio,
                      verticalAlign: grid.iconVerticalAlign,
                    }
                  : omitAppearanceKeys(appearance, ['sizeRatio', 'verticalAlign']),
              )
            }}
            size="sm"
          />
        </div>
        {customLayout ? (
          <div className="mt-4 grid gap-4">
            <div className="grid grid-cols-[1fr_46px] items-center gap-3">
              <span className={cn('text-xs', mutedClass)}>视觉大小</span>
              <span className={cn('text-right text-xs tabular-nums', mutedClass)}>
                {Math.round((appearance.sizeRatio ?? grid.iconSizeRatio) * 100)}%
              </span>
              <Slider
                className="col-span-2"
                max={100}
                min={40}
                onValueChange={([value = 85]) => onChange({
                  ...appearance,
                  sizeRatio: value / 100,
                })}
                step={1}
                value={[
                  Math.round((appearance.sizeRatio ?? grid.iconSizeRatio) * 100),
                ]}
              />
            </div>
            <div className="grid grid-cols-[1fr_46px] items-center gap-3">
              <span className={cn('text-xs', mutedClass)}>垂直位置</span>
              <span className={cn('text-right text-xs tabular-nums', mutedClass)}>
                {Math.round((appearance.verticalAlign ?? grid.iconVerticalAlign) * 100)}%
              </span>
              <Slider
                className="col-span-2"
                max={100}
                min={0}
                onValueChange={([value = 50]) => onChange({
                  ...appearance,
                  verticalAlign: value / 100,
                })}
                step={1}
                value={[
                  Math.round((appearance.verticalAlign ?? grid.iconVerticalAlign) * 100),
                ]}
              />
            </div>
          </div>
        ) : null}
      </div>

      <div className={cn('rounded-xl p-3', panelClass)}>
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium">自定义圆角</div>
            <div className={cn('mt-0.5 text-[11px]', mutedClass)}>
              关闭时跟随全局导航圆角
            </div>
          </div>
          <Switch
            checked={customRadius}
            onCheckedChange={(checked) => onChange(
              checked
                ? { ...appearance, radiusRatio: iconStyle.radiusRatio }
                : omitAppearanceKeys(appearance, ['radiusRatio']),
            )}
            size="sm"
          />
        </div>
        {customRadius ? (
          <div className="mt-4 grid grid-cols-[1fr_46px] items-center gap-3">
            <span className={cn('text-xs', mutedClass)}>圆角</span>
            <span className={cn('text-right text-xs tabular-nums', mutedClass)}>
              {Math.round((appearance.radiusRatio ?? iconStyle.radiusRatio) * 100)}%
            </span>
            <Slider
              className="col-span-2"
              max={50}
              min={0}
              onValueChange={([value = 22]) => onChange({
                ...appearance,
                radiusRatio: value / 100,
              })}
              step={1}
              value={[
                Math.round((appearance.radiusRatio ?? iconStyle.radiusRatio) * 100),
              ]}
            />
          </div>
        ) : null}
      </div>

      <div className={cn('rounded-xl p-3', panelClass)}>
        <div className="mb-2 text-sm font-medium">组件标签</div>
        <div className={cn('grid grid-cols-3 gap-1 rounded-lg p-1', inverse ? 'bg-black/16' : 'bg-muted')}>
          {([
            ['global', '跟随全局'],
            ['show', '显示'],
            ['hide', '隐藏'],
          ] as const).map(([mode, label]) => (
            <button
              className={cn(
                'h-8 rounded-md text-xs transition-colors',
                labelMode === mode
                  ? inverse
                    ? 'bg-white text-slate-900'
                    : 'bg-background text-foreground shadow-sm'
                  : inverse
                    ? 'text-white/52 hover:text-white'
                    : 'text-muted-foreground hover:text-foreground',
              )}
              key={mode}
              onClick={() => onChange(
                mode === 'global'
                  ? omitAppearanceKeys(appearance, ['showLabel'])
                  : { ...appearance, showLabel: mode === 'show' },
              )}
              type="button"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
