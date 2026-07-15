import { useEffect, useMemo, useState } from 'react'

import { AppModal } from '@/components/common/AppModal'
import { Button } from '@/components/ui/button'
import { assetsRepository } from '@/data/repositories/assets.repository'
import { useAssetObjectUrl } from '@/hooks/useAssetObjectUrl'
import type {
  DesktopGridConfig,
  DesktopIconStyleConfig,
  DesktopItemAppearance,
  JsonValue,
  WidgetItem,
} from '@/types/desktop'
import { cn } from '@/utils'
import { getWidgetManifest, loadWidgetModule } from '@/widgets/registry'
import { WidgetAppearanceSettings } from '@/widgets/runtime'
import type { WidgetModule } from '@/widgets/runtime'

type WidgetSettingsModalProps = {
  /** 是否打开。 */
  open: boolean
  /** 当前实例。 */
  item: WidgetItem | null
  /** 当前尺寸 ID。 */
  sizeId: string | null
  /** 当前网格。 */
  grid: DesktopGridConfig
  /** 当前全局图标外观。 */
  iconStyle: DesktopIconStyleConfig
  /** 关闭弹窗。 */
  onClose: () => void
  /** 原子保存设置、资源引用与尺寸。 */
  onSave: (
    itemId: string,
    settings: Record<string, JsonValue>,
    assets: Record<string, string>,
    sizeId: string,
    appearance: DesktopItemAppearance,
  ) => boolean
}

type PendingAsset = { file: File; previewUrl: string }

/** 通用组件设置弹窗，具体表单由组件模块提供。 */
export const WidgetSettingsModal = ({
  open,
  item,
  sizeId,
  grid,
  iconStyle,
  onClose,
  onSave,
}: WidgetSettingsModalProps) => {
  const manifest = item ? getWidgetManifest(item.widgetId) : null
  const [module, setModule] = useState<WidgetModule | null>(null)
  const [settings, setSettings] = useState<Record<string, JsonValue>>({})
  const [assets, setAssets] = useState<Record<string, string>>({})
  const [selectedSizeId, setSelectedSizeId] = useState('')
  const [appearance, setAppearance] = useState<DesktopItemAppearance>({})
  const [pendingBackground, setPendingBackground] = useState<PendingAsset | null>(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const storedBackgroundUrl = useAssetObjectUrl(
    pendingBackground ? undefined : assets.background,
  )

  useEffect(() => {
    if (!open || !item || !manifest) return
    setSettings(manifest.normalizeSettings(item.settings))
    setAssets({ ...item.assets })
    setSelectedSizeId(sizeId ?? manifest.defaultSize.id)
    setAppearance({ ...(item.appearance ?? {}) })
    setError('')
    setModule(null)
    void loadWidgetModule(item.widgetId)
      .then(setModule)
      .catch((loadError: unknown) => {
        console.error('加载组件设置模块失败', loadError)
        setError('组件设置加载失败')
      })
  }, [item, manifest, open, sizeId])

  useEffect(() => () => {
    if (pendingBackground) URL.revokeObjectURL(pendingBackground.previewUrl)
  }, [pendingBackground])

  const assetUrls = useMemo(
    () => ({
      background: pendingBackground?.previewUrl || storedBackgroundUrl || '',
    }),
    [pendingBackground?.previewUrl, storedBackgroundUrl],
  )

  const handleAssetSelect = (slot: string, file: File) => {
    if (slot !== 'background') {
      console.error('组件设置暂不支持该资源槽位', slot)
      return
    }
    setPendingBackground((current) => {
      if (current) URL.revokeObjectURL(current.previewUrl)
      return { file, previewUrl: URL.createObjectURL(file) }
    })
    setError('')
  }

  const handleAssetRemove = (slot: string) => {
    setAssets((current) => {
      const next = { ...current }
      delete next[slot]
      return next
    })
    if (slot === 'background') {
      setPendingBackground((current) => {
        if (current) URL.revokeObjectURL(current.previewUrl)
        return null
      })
    }
  }

  const handleSave = async () => {
    if (!item || !manifest || !selectedSizeId || saving) return
    setSaving(true)
    setError('')
    let stagedAssetId: string | null = null
    let nextAssets = { ...assets }

    if (pendingBackground) {
      const saveResult = await assetsRepository.saveAsset({
        type: 'widget',
        name: pendingBackground.file.name,
        blob: pendingBackground.file,
      })
      if (!saveResult.success) {
        setSaving(false)
        setError(saveResult.error)
        return
      }
      stagedAssetId = saveResult.data
      nextAssets = { ...nextAssets, background: stagedAssetId }
    }

    const success = onSave(
      item.id,
      manifest.normalizeSettings(settings),
      nextAssets,
      selectedSizeId,
      appearance,
    )
    if (!success) {
      if (stagedAssetId) await assetsRepository.removeAsset(stagedAssetId)
      setSaving(false)
      setError('保存失败，当前桌面可能无法调整到所选尺寸')
      return
    }

    setSaving(false)
    onClose()
  }

  const SettingsView = module?.WidgetSettingsView

  return (
    <AppModal
      childrenClassName="min-h-0 flex-1 overflow-y-auto"
      className="flex max-h-[calc(100vh-64px)] w-[min(94vw,860px)] flex-col"
      footer={(
        <>
          <Button onClick={onClose} type="button" variant="ghost">取消</Button>
          <Button disabled={!SettingsView || saving} onClick={() => void handleSave()}>
            {saving ? '保存中…' : '保存'}
          </Button>
        </>
      )}
      onClose={onClose}
      open={open}
      title={`编辑${manifest?.name ?? '组件'}`}
    >
      <div className="grid gap-5">
        <div className="grid gap-2">
          <div className="text-sm font-medium">尺寸</div>
          <div className="grid grid-cols-4 gap-2 max-sm:grid-cols-2">
            {manifest?.supportedSizes.map((size) => {
              const fitsGrid = size.spanX <= grid.column && size.spanY <= grid.row
              return (
                <Button
                  className={cn(
                    'h-auto min-h-14 flex-col gap-0.5',
                    selectedSizeId === size.id && 'border-primary bg-primary/10',
                  )}
                  disabled={!fitsGrid}
                  key={size.id}
                  onClick={() => setSelectedSizeId(size.id)}
                  type="button"
                  variant="outline"
                >
                  <span>{size.id.replace('x', '×')}</span>
                  <span className="text-[11px] font-normal text-muted-foreground">
                    {size.label.replace(/^\d×\d\s*/, '')}
                  </span>
                </Button>
              )
            })}
          </div>
        </div>

        <div className="grid gap-2">
          <div className="text-sm font-medium">外观</div>
          <WidgetAppearanceSettings
            appearance={appearance}
            grid={grid}
            iconStyle={iconStyle}
            onChange={setAppearance}
          />
        </div>

        {SettingsView ? (
          <SettingsView
            assetUrls={assetUrls}
            assets={assets}
            onAssetRemove={handleAssetRemove}
            onAssetSelect={handleAssetSelect}
            onSettingsChange={setSettings}
            settings={settings}
          />
        ) : error ? null : (
          <div className="py-10 text-center text-sm text-muted-foreground">加载设置中…</div>
        )}

        {error ? <div className="text-sm text-destructive">{error}</div> : null}
      </div>
    </AppModal>
  )
}
