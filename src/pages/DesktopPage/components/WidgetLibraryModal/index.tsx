import { useState } from 'react'

import { AppModal } from '@/components/common/AppModal'
import { Button } from '@/components/ui/button'
import type { WidgetItem } from '@/types/desktop'
import { getWidgetManifests } from '@/widgets/registry'
import { createWidgetInstance, WidgetRenderer, type WidgetManifest } from '@/widgets/runtime'

type WidgetLibraryModalProps = {
  /** 是否打开。 */
  open: boolean
  /** 关闭面板。 */
  onClose: () => void
  /** 添加组件实例。 */
  onAdd: (item: WidgetItem, manifest: WidgetManifest) => boolean
}

/** 居中的内置组件库，内容完全由组件清单驱动。 */
export const WidgetLibraryModal = ({
  open,
  onClose,
  onAdd,
}: WidgetLibraryModalProps) => {
  const [error, setError] = useState('')
  const manifests = getWidgetManifests()

  const handleAdd = (manifest: WidgetManifest) => {
    const item = createWidgetInstance(manifest)
    if (!onAdd(item, manifest)) {
      setError('添加失败，当前网格可能无法容纳该组件')
      return
    }
    setError('')
    onClose()
  }

  return (
    <AppModal
      childrenClassName="max-h-[min(680px,calc(100vh-64px))] overflow-y-auto p-0"
      className="w-[min(94vw,920px)] rounded-none sm:rounded-2xl"
      footer={false}
      onClose={onClose}
      open={open}
      title={false}
    >
      <div className="bg-popover text-popover-foreground">
        <header className="border-b border-border px-6 py-5 pr-14">
          <h2 className="text-lg font-semibold">添加组件</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            选择一个内置组件添加到当前桌面
          </p>
        </header>

        <div className="grid gap-4 p-6 sm:grid-cols-2">
          {manifests.map((manifest) => {
            const previewItem = createWidgetInstance(manifest)
            const size = manifest.defaultSize
            return (
              <article
                className="group overflow-hidden rounded-2xl border border-border bg-muted/20 transition-colors hover:bg-muted/35"
                key={manifest.id}
              >
                <div className="flex h-44 items-center justify-center overflow-hidden bg-black/15 p-3">
                  <div
                    className="overflow-hidden rounded-[22px]"
                    style={{
                      width: size.spanX * 140,
                      height: size.spanY * 140,
                      maxWidth: '100%',
                    }}
                  >
                    <WidgetRenderer
                      height={size.spanY * 140}
                      isActive
                      item={previewItem}
                      spanX={size.spanX}
                      spanY={size.spanY}
                      width={size.spanX * 140}
                    />
                  </div>
                </div>
                <div className="flex items-end justify-between gap-4 p-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className={`${manifest.icon} size-4 text-muted-foreground`} />
                      <h3 className="font-semibold">{manifest.name}</h3>
                    </div>
                    <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                      {manifest.description}
                    </p>
                    <div className="mt-2 text-xs text-muted-foreground">
                      {manifest.supportedSizes.map((item) => item.id.replace('x', '×')).join(' · ')}
                    </div>
                  </div>
                  <Button className="shrink-0" onClick={() => handleAdd(manifest)}>
                    添加
                  </Button>
                </div>
              </article>
            )
          })}
        </div>
        {error ? <div className="px-6 pb-5 text-sm text-destructive">{error}</div> : null}
      </div>
    </AppModal>
  )
}
