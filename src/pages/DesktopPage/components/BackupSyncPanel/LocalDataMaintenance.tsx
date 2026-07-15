import { useState } from 'react'

import { AppModal } from '@/components/common/AppModal'

import type { CleanupUnusedAssetsResult } from './types'

type LocalDataMaintenanceProps = {
  /** 清空桌面 Profile 和本地资源，保留 WebDAV 连接配置。 */
  clearAllPersistedData: () => Promise<boolean>
  /** 清理没有被当前配置引用的本地资源。 */
  cleanupUnusedAssets: () => Promise<CleanupUnusedAssetsResult>
}

/** 本机数据维护，与备份恢复共同归属于数据管理。 */
export const LocalDataMaintenance = ({
  clearAllPersistedData,
  cleanupUnusedAssets,
}: LocalDataMaintenanceProps) => {
  const [notice, setNotice] = useState('')
  const [isCleaningAssets, setIsCleaningAssets] = useState(false)

  const openClearDataConfirm = () => {
    let clearing = false
    const modal = AppModal.show({
      title: '清空桌面数据',
      className: 'w-[min(90vw,420px)]',
      content: (
        <div className="grid gap-4">
          <div className="text-foreground/80 text-sm leading-6">
            这会删除桌面配置和 IndexedDB 中的本地资源，当前桌面会恢复为默认状态。
            WebDAV 连接配置会保留，但同步将关闭并清除旧版本基线。
          </div>
          <div className="flex justify-end gap-2">
            <button
              className="bg-muted text-foreground hover:bg-muted/80 rounded-md px-4 py-2 text-sm transition-colors"
              onClick={() => modal.close()}
              type="button"
            >
              取消
            </button>
            <button
              className="bg-destructive hover:bg-destructive/90 rounded-md px-4 py-2 text-sm text-white transition-colors"
              onClick={() => {
                if (clearing) return
                clearing = true
                void clearAllPersistedData().finally(() => modal.close())
              }}
              type="button"
            >
              确认清空
            </button>
          </div>
        </div>
      ),
      origin: 'center',
    })
  }

  const handleCleanupUnusedAssets = async () => {
    if (isCleaningAssets) return
    setIsCleaningAssets(true)
    setNotice('')
    const result = await cleanupUnusedAssets()
    setIsCleaningAssets(false)

    if (!result.success) {
      setNotice(result.error)
      return
    }
    setNotice(
      result.removedCount > 0
        ? `已清理 ${result.removedCount} 个无用资源。`
        : '没有发现无用资源。',
    )
  }

  return (
    <section className="bg-background text-foreground rounded-lg p-4 shadow-sm">
      <div className="mb-4">
        <div className="text-base font-semibold">本机数据维护</div>
        <div className="text-muted-foreground mt-1 text-sm">
          清理无引用的上传资源，或将本机桌面数据完全恢复为默认状态。
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button
          className="bg-muted text-foreground hover:bg-muted/80 rounded-md px-4 py-2 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isCleaningAssets}
          onClick={() => void handleCleanupUnusedAssets()}
          type="button"
        >
          {isCleaningAssets ? '清理中...' : '清理无用资源'}
        </button>
        <button
          className="bg-destructive hover:bg-destructive/90 rounded-md px-4 py-2 text-sm text-white transition-colors"
          onClick={openClearDataConfirm}
          type="button"
        >
          清空桌面数据
        </button>
      </div>
      {notice ? (
        <div className="text-muted-foreground mt-3 text-sm">{notice}</div>
      ) : null}
    </section>
  )
}
