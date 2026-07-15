import { type ReactNode, useEffect, useMemo, useState } from 'react'

import { Cloud, Palette, Server, X } from 'lucide-react'
import { useTheme } from 'next-themes'

import DSlider from '@/components/DSlider'
import DSwitch from '@/components/DSwitch'
import ScrollTabs from '@/components/ScrollTabs/ScrollTabs'
import Target from '@/components/Target'
import { AppDrawer } from '@/components/common/AppDrawer'
import {
  DEFAULT_GRID_CONFIG,
  DESKTOP_ICON_SIZE_PRESET_RATIO,
} from '@/constants/desktop'
import { getHiddenPositionIds } from '@/lib/desktop-core'
import type { DesktopSettingsTab } from '@/store/modules/desktop-interaction.store'
import type {
  DesktopGridConfig,
  DesktopIconStyleConfig,
  DesktopMaskConfig,
  DesktopProfile,
  DesktopSearchBarConfig,
  DesktopWallpaperConfig,
  DesktopWallpaperKind,
} from '@/types/desktop'
import { cn } from '@/utils'

import { BackendServiceSettingsPanel } from './BackendServiceSettingsPanel'
import { BackupSyncPanel } from './BackupSyncPanel'
import type { CleanupUnusedAssetsResult } from './BackupSyncPanel/types'
import { WallpaperSettingsPanel } from './WallpaperSettingsPanel'

type DesktopSettingsDrawerProps = {
  /** 是否打开设置抽屉。 */
  open: boolean
  /** 设置抽屉开合。 */
  onOpenChange: (open: boolean) => void
  /** 当前设置分区。 */
  activeTab: DesktopSettingsTab
  /** 切换设置分区。 */
  onTabChange: (tab: DesktopSettingsTab) => void
  /** 当前桌面档案，用于展示配置摘要。 */
  profile: DesktopProfile
  /** 更新网格配置。 */
  updateGridConfig: (patch: Partial<DesktopGridConfig>) => void
  /** 更新搜索框配置。 */
  updateSearchBarConfig: (patch: Partial<DesktopSearchBarConfig>) => void
  /** 恢复搜索框配置。 */
  resetSearchBarConfig: () => void
  /** 更新遮罩配置。 */
  updateMaskConfig: (patch: Partial<DesktopMaskConfig>) => void
  /** 恢复遮罩配置。 */
  resetMaskConfig: () => void
  /** 更新壁纸全局默认参数。 */
  updateWallpaperDefaults: <K extends DesktopWallpaperKind>(
    kind: K,
    patch: Partial<DesktopWallpaperConfig['defaults'][K]>,
  ) => void
  /** 恢复某类壁纸全局默认参数。 */
  resetWallpaperDefaults: (kind: DesktopWallpaperKind) => void
  /** 打开壁纸管理面板。 */
  onOpenWallpaperManager: () => void
  /** 更新图标全局外观配置。 */
  updateIconStyleConfig: (patch: Partial<DesktopIconStyleConfig>) => void
  /** 恢复图标全局外观配置。 */
  resetIconStyleConfig: () => void
  /** 清空 IndexedDB 和全部持久化配置。 */
  clearAllPersistedData: () => Promise<boolean>
  /** 清理 IndexedDB 中没有被当前配置引用的资源。 */
  cleanupUnusedAssets: () => Promise<CleanupUnusedAssetsResult>
  /** 采用本地备份导入后的档案。 */
  onProfileImported: (profile: DesktopProfile) => void
}

type SettingCardProps = {
  /** 配置块标题。 */
  title: string
  /** 配置块描述。 */
  description?: string
  /** 恢复默认。 */
  onRestore?: () => void
  /** 配置块内容。 */
  children: ReactNode
}

const SettingCard = ({
  title,
  description,
  onRestore,
  children,
}: SettingCardProps) => {
  return (
    <div className="bg-background text-foreground my-4 rounded-lg p-4 shadow-sm">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <div className="text-base font-semibold">{title}</div>
          {description ? (
            <div className="text-muted-foreground mt-1 text-sm">
              {description}
            </div>
          ) : null}
        </div>
        {onRestore ? (
          <button
            aria-label={`恢复${title}默认设置`}
            className="text-muted-foreground hover:bg-muted hover:text-foreground flex size-8 shrink-0 items-center justify-center rounded-md transition-all hover:-rotate-45"
            onClick={onRestore}
            title="恢复默认"
            type="button"
          >
            <span className="i-solar-history-broken text-lg" />
          </button>
        ) : null}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </div>
  )
}

const toNumber = (value: string | number) =>
  Number.parseFloat(String(value)) || 0

const LAYOUT_PRESETS = ['3x6', '3x7', '3x8', '4x6', '4x7', '4x8'] as const
const RADIAL_SIZE_OPTIONS: Array<{
  label: string
  value: DesktopMaskConfig['radialSize']
}> = [
  { label: '最远边', value: 'farthest-side' },
  { label: '最近边', value: 'closest-side' },
  { label: '最远角', value: 'farthest-corner' },
  { label: '最近角', value: 'closest-corner' },
]

/** 桌面设置抽屉外壳，布局参考旧项目设置模块。 */
export const DesktopSettingsDrawer = ({
  open,
  onOpenChange,
  activeTab,
  onTabChange,
  profile,
  updateGridConfig,
  updateSearchBarConfig,
  resetSearchBarConfig,
  updateMaskConfig,
  resetMaskConfig,
  updateWallpaperDefaults,
  resetWallpaperDefaults,
  onOpenWallpaperManager,
  updateIconStyleConfig,
  resetIconStyleConfig,
  clearAllPersistedData,
  cleanupUnusedAssets,
  onProfileImported,
}: DesktopSettingsDrawerProps) => {
  const { resolvedTheme } = useTheme()
  const [drawerSection, setDrawerSection] = useState<
    'desktop' | 'service' | 'data'
  >('desktop')
  const layoutPreset = `${profile.grid.row}x${profile.grid.column}`
  const matchedLayoutPreset = LAYOUT_PRESETS.some(
    (preset) => preset === layoutPreset,
  )
    ? layoutPreset
    : ''
  const matchedIconSizePreset =
    Object.entries(DESKTOP_ICON_SIZE_PRESET_RATIO).find(
      ([, ratio]) => Math.abs(ratio - profile.grid.iconSizeRatio) < 0.001,
    )?.[0] ?? ''
  const hiddenItemCount = useMemo(
    () =>
      profile.panels.reduce(
        (count, panel) =>
          count + getHiddenPositionIds(panel.positions, profile.grid).length,
        0,
      ),
    [profile.grid, profile.panels],
  )

  useEffect(() => {
    if (open) setDrawerSection('desktop')
  }, [open])

  return (
    <AppDrawer
      childrenClassName="bg-zinc-100 p-0 dark:bg-zinc-900"
      maskClassName="!bg-transparent"
      className="w-[min(540px,90vw)] shadow-none backdrop-blur-none"
      onOpenChange={onOpenChange}
      open={open}
      placement="right"
      closeable={false}
      tone={resolvedTheme === 'dark' ? 'dark' : 'light'}
    >
      <div className="flex h-full min-h-0 flex-col">
        <div className="bg-background text-muted-foreground mb-2 grid shrink-0 grid-cols-[40px_1fr_40px] items-center px-4 py-2">
          <div />
          <div className="flex items-center justify-center gap-3">
            <button
              className={cn(
                'flex min-w-20 flex-col items-center gap-1 rounded-lg px-3 py-1.5 transition-colors',
                drawerSection === 'desktop'
                  ? 'bg-muted text-foreground'
                  : 'hover:bg-muted/60 hover:text-foreground',
              )}
              onClick={() => setDrawerSection('desktop')}
              type="button"
            >
              <Palette className="size-[22px]" />
              <span className="text-xs">桌面</span>
            </button>
            <button
              className={cn(
                'flex min-w-20 flex-col items-center gap-1 rounded-lg px-3 py-1.5 transition-colors',
                drawerSection === 'service'
                  ? 'bg-muted text-foreground'
                  : 'hover:bg-muted/60 hover:text-foreground',
              )}
              onClick={() => setDrawerSection('service')}
              type="button"
            >
              <Server className="size-[22px]" />
              <span className="text-xs">服务</span>
            </button>
            <button
              className={cn(
                'flex min-w-20 flex-col items-center gap-1 rounded-lg px-3 py-1.5 transition-colors',
                drawerSection === 'data'
                  ? 'bg-muted text-foreground'
                  : 'hover:bg-muted/60 hover:text-foreground',
              )}
              onClick={() => setDrawerSection('data')}
              type="button"
            >
              <Cloud className="size-[22px]" />
              <span className="text-xs">数据同步</span>
            </button>
          </div>
          <button
            aria-label="关闭设置"
            className="hover:bg-muted flex size-8 items-center justify-center rounded-md transition-colors"
            onClick={() => onOpenChange(false)}
            type="button"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1">
          {drawerSection === 'desktop' ? (
            <ScrollTabs
              activeKey={activeTab}
              className="h-full"
              onChange={(key) => onTabChange(key as DesktopSettingsTab)}
            >
              <ScrollTabs.Item tabkey="wallpaper" title="背景">
                <WallpaperSettingsPanel
                  onOpenManager={onOpenWallpaperManager}
                  profile={profile}
                  resetWallpaperDefaults={resetWallpaperDefaults}
                  updateWallpaperDefaults={updateWallpaperDefaults}
                />
              </ScrollTabs.Item>

              <ScrollTabs.Item tabkey="mask" title="遮罩">
                <SettingCard onRestore={resetMaskConfig} title="遮罩">
                  <DSlider
                    max={100}
                    min={0}
                    name="opacity"
                    onChange={(value) =>
                      updateMaskConfig({ opacity: toNumber(value) })
                    }
                    step={1}
                    title="遮罩浓度"
                    unit="%"
                    value={profile.mask.opacity}
                  />
                  <Target.group
                    inline
                    mini
                    name="type"
                    onChange={(value) =>
                      updateMaskConfig({
                        type: value as DesktopMaskConfig['type'],
                      })
                    }
                    title="遮罩类型"
                    value={profile.mask.type}
                  >
                    <Target tagkey="normal" title="普通" />
                    <Target tagkey="radial-gradient" title="径向" />
                  </Target.group>
                  {profile.mask.type === 'radial-gradient' ? (
                    <Target.group
                      inline
                      mini
                      name="radialSize"
                      onChange={(value) =>
                        updateMaskConfig({
                          radialSize: value as DesktopMaskConfig['radialSize'],
                        })
                      }
                      title="径向大小"
                      value={profile.mask.radialSize}
                    >
                      {RADIAL_SIZE_OPTIONS.map((item) => (
                        <Target
                          key={item.value}
                          tagkey={item.value}
                          title={item.label}
                        />
                      ))}
                    </Target.group>
                  ) : null}
                </SettingCard>
              </ScrollTabs.Item>

              <ScrollTabs.Item tabkey="search" title="搜索框">
                <SettingCard
                  description="搜索框样式"
                  onRestore={() => {
                    resetSearchBarConfig()
                    updateGridConfig({
                      searchGap: DEFAULT_GRID_CONFIG.searchGap,
                    })
                  }}
                  title="搜索框"
                >
                  <DSlider
                    max={100}
                    min={0}
                    onChange={(value) =>
                      updateSearchBarConfig({ topVh: toNumber(value) })
                    }
                    step={1}
                    title="距离顶部"
                    unit="vh"
                    value={profile.searchBar.topVh}
                  />
                  <DSlider
                    max={900}
                    min={320}
                    onChange={(value) =>
                      updateSearchBarConfig({ width: toNumber(value) })
                    }
                    step={10}
                    title="宽度"
                    unit="px"
                    value={profile.searchBar.width}
                  />
                  <DSlider
                    max={80}
                    min={36}
                    onChange={(value) => {
                      const nextHeight = toNumber(value)
                      updateSearchBarConfig({
                        height: nextHeight,
                        radius: Math.min(
                          profile.searchBar.radius,
                          nextHeight / 2,
                        ),
                      })
                    }}
                    step={1}
                    title="高度"
                    unit="px"
                    value={profile.searchBar.height}
                  />
                  <DSlider
                    max={100}
                    min={0}
                    onChange={(value) => {
                      const radiusRatio = toNumber(value) / 100
                      updateSearchBarConfig({
                        radius: Math.round(
                          (profile.searchBar.height / 2) * radiusRatio,
                        ),
                      })
                    }}
                    step={1}
                    title="圆角"
                    unit="%"
                    value={Math.round(
                      (profile.searchBar.radius /
                        (profile.searchBar.height / 2)) *
                        100,
                    )}
                  />
                  <DSwitch
                    inline
                    onChange={(value) =>
                      updateSearchBarConfig({ visible: !value })
                    }
                    title="隐藏搜索框"
                    value={!profile.searchBar.visible}
                  />
                  <DSlider
                    max={200}
                    min={0}
                    onChange={(value) =>
                      updateGridConfig({ searchGap: toNumber(value) })
                    }
                    step={1}
                    title="搜索间距"
                    unit="px"
                    value={profile.grid.searchGap}
                  />
                </SettingCard>
              </ScrollTabs.Item>

              <ScrollTabs.Item tabkey="shortcut" title="导航">
                <SettingCard
                  description="导航图标设置"
                  onRestore={() => {
                    resetIconStyleConfig()
                    updateGridConfig({
                      iconSizeRatio: DEFAULT_GRID_CONFIG.iconSizeRatio,
                      iconVerticalAlign: DEFAULT_GRID_CONFIG.iconVerticalAlign,
                      labelHeight: DEFAULT_GRID_CONFIG.labelHeight,
                      labelGap: DEFAULT_GRID_CONFIG.labelGap,
                      showLabel: true,
                    })
                  }}
                  title="快捷导航"
                >
                  <Target.group
                    inline
                    mini
                    name="iconSizePreset"
                    onChange={(value) => {
                      const preset =
                        value as keyof typeof DESKTOP_ICON_SIZE_PRESET_RATIO
                      updateGridConfig({
                        iconSizeRatio: DESKTOP_ICON_SIZE_PRESET_RATIO[preset],
                      })
                    }}
                    title="图标大小"
                    value={matchedIconSizePreset}
                  >
                    <Target tagkey="small" title="小" />
                    <Target tagkey="medium" title="中" />
                    <Target tagkey="large" title="大" />
                  </Target.group>
                  <DSlider
                    max={100}
                    min={40}
                    onChange={(value) =>
                      updateGridConfig({ iconSizeRatio: toNumber(value) / 100 })
                    }
                    step={1}
                    title="图标大小"
                    unit="%"
                    value={Math.round(profile.grid.iconSizeRatio * 100)}
                  />
                  <DSlider
                    max={100}
                    min={0}
                    onChange={(value) =>
                      updateGridConfig({
                        iconVerticalAlign: toNumber(value) / 100,
                      })
                    }
                    step={1}
                    title="垂直位置"
                    unit="%"
                    value={Math.round(profile.grid.iconVerticalAlign * 100)}
                  />
                  <DSlider
                    max={50}
                    min={0}
                    onChange={(value) =>
                      updateIconStyleConfig({
                        radiusRatio: toNumber(value) / 100,
                      })
                    }
                    step={1}
                    title="圆角"
                    unit="%"
                    value={Math.round(profile.iconStyle.radiusRatio * 100)}
                  />
                  <DSlider
                    max={100}
                    min={20}
                    onChange={(value) =>
                      updateIconStyleConfig({ opacity: toNumber(value) })
                    }
                    step={1}
                    title="透明度"
                    unit="%"
                    value={profile.iconStyle.opacity}
                  />
                  <DSlider
                    max={32}
                    min={10}
                    onChange={(value) =>
                      updateGridConfig({ labelHeight: toNumber(value) })
                    }
                    step={1}
                    title="标签高度"
                    unit="px"
                    value={profile.grid.labelHeight}
                  />
                  <DSlider
                    max={24}
                    min={0}
                    onChange={(value) =>
                      updateGridConfig({ labelGap: toNumber(value) })
                    }
                    step={1}
                    title="标签间距"
                    unit="px"
                    value={profile.grid.labelGap}
                  />
                  <DSwitch
                    inline
                    onChange={(value) =>
                      updateGridConfig({ showLabel: !value })
                    }
                    title="隐藏标签"
                    value={!profile.grid.showLabel}
                  />
                  <DSwitch
                    inline
                    onChange={(value) =>
                      updateIconStyleConfig({ invertLabelColor: value })
                    }
                    title="标签颜色反转"
                    value={profile.iconStyle.invertLabelColor ?? false}
                  />
                </SettingCard>
              </ScrollTabs.Item>

              <ScrollTabs.Item tabkey="layout" title="布局">
                <SettingCard
                  onRestore={() =>
                    updateGridConfig({
                      row: DEFAULT_GRID_CONFIG.row,
                      column: DEFAULT_GRID_CONFIG.column,
                      pageWidth: DEFAULT_GRID_CONFIG.pageWidth,
                    })
                  }
                  title="布局"
                >
                  <Target.group
                    inline
                    mini
                    onChange={(value) => {
                      const [row = '4', column = '8'] = String(value).split('x')
                      updateGridConfig({
                        row: Number.parseInt(row, 10),
                        column: Number.parseInt(column, 10),
                      })
                    }}
                    title="布局"
                    value={matchedLayoutPreset}
                  >
                    {LAYOUT_PRESETS.map((preset) => (
                      <Target key={preset} tagkey={preset} title={preset} />
                    ))}
                  </Target.group>
                  <DSlider
                    max={20}
                    min={3}
                    onChange={(value) =>
                      updateGridConfig({ row: toNumber(value) })
                    }
                    step={1}
                    title="行数"
                    value={profile.grid.row}
                  />
                  <DSlider
                    max={20}
                    min={3}
                    onChange={(value) =>
                      updateGridConfig({ column: toNumber(value) })
                    }
                    step={1}
                    title="列数"
                    value={profile.grid.column}
                  />
                  <DSlider
                    max={3000}
                    min={640}
                    onChange={(value) =>
                      updateGridConfig({ pageWidth: toNumber(value) })
                    }
                    step={10}
                    title="页面宽度"
                    unit="px"
                    value={profile.grid.pageWidth}
                  />
                  {hiddenItemCount > 0 ? (
                    <div className="bg-muted text-muted-foreground rounded-md px-3 py-2 text-sm">
                      当前有 {hiddenItemCount}{' '}
                      个项目暂时隐藏，增大行列后会按原位置恢复。
                    </div>
                  ) : null}
                </SettingCard>
              </ScrollTabs.Item>
            </ScrollTabs>
          ) : drawerSection === 'service' ? (
            <div className="h-full overflow-y-auto bg-zinc-100 px-3 dark:bg-zinc-900">
              <BackendServiceSettingsPanel />
            </div>
          ) : (
            <div className="h-full overflow-hidden bg-zinc-100 px-3 dark:bg-zinc-900">
              <div className="overflow-y-auto h-full">
                <BackupSyncPanel
                cleanupUnusedAssets={cleanupUnusedAssets}
                clearAllPersistedData={clearAllPersistedData}
                onProfileImported={onProfileImported}
                profile={profile}
              />
              </div>
            </div>
          )}
        </div>
      </div>
    </AppDrawer>
  )
}
