import {
  Component,
  lazy,
  memo,
  Suspense,
  type ErrorInfo,
  type ReactNode,
} from 'react'

import type { WidgetItem } from '@/types/desktop'

import {
  getEagerWidgetModule,
  getWidgetManifest,
  loadWidgetModule,
} from '../../registry'
import type { WidgetViewProps } from '../types'

const WIDGET_DESIGN_CELL_SIZE = 128
const widgetViewCache = new Map<string, ReturnType<typeof lazy>>()

const getLazyWidgetView = (widgetId: string) => {
  const cached = widgetViewCache.get(widgetId)
  if (cached) return cached
  const view = lazy(async () => {
    const module = await loadWidgetModule(widgetId)
    return { default: module.WidgetView }
  })
  widgetViewCache.set(widgetId, view)
  return view
}

type WidgetErrorBoundaryProps = {
  children: ReactNode
  widgetId: string
}

type WidgetErrorBoundaryState = { failed: boolean }

class WidgetErrorBoundary extends Component<
  WidgetErrorBoundaryProps,
  WidgetErrorBoundaryState
> {
  state: WidgetErrorBoundaryState = { failed: false }

  static getDerivedStateFromError(): WidgetErrorBoundaryState {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('小组件渲染失败', { widgetId: this.props.widgetId, error, info })
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="flex size-full items-center justify-center rounded-2xl bg-black/35 p-4 text-center text-sm text-white/72">
          组件加载失败
        </div>
      )
    }
    return this.props.children
  }
}

type WidgetRendererProps = {
  /** 小组件实例。 */
  item: WidgetItem
  /** 实际占位宽度。 */
  width: number
  /** 实际占位高度。 */
  height: number
  /** 当前逻辑尺寸。 */
  spanX: number
  /** 当前逻辑尺寸。 */
  spanY: number
  /** 所属桌面是否活跃。 */
  isActive: boolean
}

/** 按固定 128px 基准单元渲染并统一等比缩放小组件。 */
const WidgetRendererView = ({
  item,
  width,
  height,
  spanX,
  spanY,
  isActive,
}: WidgetRendererProps) => {
  const manifest = getWidgetManifest(item.widgetId)
  const size = manifest?.supportedSizes.find(
    (candidate) => candidate.spanX === spanX && candidate.spanY === spanY,
  )
  if (!manifest || !size || item.widgetVersion !== manifest.version) {
    console.error('小组件定义或尺寸不可用', {
      widgetId: item.widgetId,
      widgetVersion: item.widgetVersion,
      spanX,
      spanY,
    })
    return (
      <div className="flex size-full items-center justify-center rounded-xl bg-black/30 p-3 text-center text-xs text-white/70">
        组件不可用
      </div>
    )
  }

  const referenceWidth = spanX * WIDGET_DESIGN_CELL_SIZE
  const referenceHeight = spanY * WIDGET_DESIGN_CELL_SIZE
  const scale = Math.min(width / referenceWidth, height / referenceHeight)
  // 视觉区域受全局标签和尺寸设置影响，扩展参考画布以完整填满实际矩形。
  const designWidth = width / scale
  const designHeight = height / scale
  const WidgetView =
    getEagerWidgetModule(item.widgetId)?.WidgetView ??
    getLazyWidgetView(item.widgetId)
  const viewProps: WidgetViewProps = { item, size, isActive }

  return (
    <div className="size-full overflow-hidden">
      <div
        style={{
          width: designWidth,
          height: designHeight,
          transform: `scale(${scale})`,
          transformOrigin: 'left top',
        }}
      >
        <WidgetErrorBoundary widgetId={item.widgetId}>
          <Suspense
            fallback={
              <div className="flex size-full items-center justify-center rounded-2xl bg-black/25 text-sm text-white/60">
                加载中…
              </div>
            }
          >
            <WidgetView {...viewProps} />
          </Suspense>
        </WidgetErrorBoundary>
      </div>
    </div>
  )
}

export const WidgetRenderer = memo(WidgetRendererView)
