import type { DesktopPosition } from '@/types/desktop'

export type DesktopLayoutPlanKind = 'move' | 'swap' | 'reorder' | 'resize'

export type DesktopLayoutPlan = {
  /** 计划类型，用于 UI 动画和提交日志区分来源。 */
  kind: DesktopLayoutPlanKind
  /** 计划所属目标桌面面板。 */
  panelId: string
  /** source 项目 ID。 */
  sourceItemId: string
  /** source 最终位置。 */
  sourceNextPosition: DesktopPosition
  /** 被计划移动的其它项目最终位置。 */
  moves: Record<string, DesktopPosition>
  /** 主要命中的目标项目，空格落位时不存在。 */
  targetItemId?: string
}
