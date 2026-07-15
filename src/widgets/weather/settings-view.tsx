import type { WidgetSettingsViewProps } from '../runtime'

/** 天气使用沉浸式详情内设置，此视图仅作为通用设置入口的后备提示。 */
export const WeatherSettingsView = (_props: WidgetSettingsViewProps) => (
  <div className="rounded-2xl bg-muted/45 px-4 py-8 text-center text-sm text-muted-foreground">
    请点击桌面天气组件，在天气详情中设置城市和显示方式。
  </div>
)
