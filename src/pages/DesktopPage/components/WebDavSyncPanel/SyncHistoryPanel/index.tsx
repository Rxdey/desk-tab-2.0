import { useState } from 'react'

import {
  ChevronDown,
  Image,
  Monitor,
  RefreshCw,
  RotateCcw,
  Trash2,
} from 'lucide-react'

import { AppModal } from '@/components/common/AppModal'
import { Button } from '@/components/ui/button'
import type {
  SyncChannel,
  SyncHistoryEntry,
  SyncOperationResult,
} from '@/lib/sync-core'
import { useDesktopSyncStore } from '@/store/modules/desktop-sync.store'
import { cn } from '@/utils'

type SyncHistoryPanelProps = {
  /** 将历史操作结果交给 WebDAV 主面板统一展示。 */
  onResult: (result: SyncOperationResult) => void
}

const CHANNELS: SyncChannel[] = ['desktop', 'wallpaper']

const createEmptyHistory = (): Record<SyncChannel, SyncHistoryEntry[]> => ({
  desktop: [],
  wallpaper: [],
})

const formatTime = (value: number) =>
  value
    ? new Intl.DateTimeFormat('zh-CN', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(value)
    : '时间未知'

const formatBytes = (value: number) => {
  if (value < 1024) return `${value} B`
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`
  if (value < 1024 * 1024 * 1024)
    return `${(value / 1024 / 1024).toFixed(1)} MB`
  return `${(value / 1024 / 1024 / 1024).toFixed(1)} GB`
}

/** 按通道展示 WebDAV 历史，并承载恢复与删除确认。 */
export const SyncHistoryPanel = ({ onResult }: SyncHistoryPanelProps) => {
  const store = useDesktopSyncStore()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState(createEmptyHistory)

  const loadHistory = async () => {
    if (loading) return
    setLoading(true)
    setError('')
    const results = await Promise.all(
      CHANNELS.map((channel) => store.listHistory(channel)),
    )
    const next = createEmptyHistory()
    const errors: string[] = []
    results.forEach((result, index) => {
      const channel = CHANNELS[index]
      if (result.success) next[channel] = result.data
      else
        errors.push(
          `${channel === 'desktop' ? '桌面' : '壁纸'}：${result.error}`,
        )
    })
    setHistory(next)
    setError(errors.join('；'))
    setLoaded(true)
    setLoading(false)
  }

  const toggleOpen = () => {
    const nextOpen = !open
    setOpen(nextOpen)
    if (nextOpen) void loadHistory()
  }

  const confirmRestore = (entry: SyncHistoryEntry) => {
    let submitting = false
    const modal = AppModal.show({
      title: `恢复${entry.channel === 'desktop' ? '桌面' : '壁纸'}历史版本`,
      className: 'w-[min(90vw,440px)]',
      content: (
        <div className="grid gap-4 text-sm">
          <p className="text-muted-foreground leading-6">
            将使用 {formatTime(entry.createdAt)}{' '}
            的历史内容覆盖本地对应数据，并保存为新的远端当前版本。另一类数据不会受到影响。
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => modal.close()}>
              取消
            </Button>
            <Button
              onClick={() => {
                if (submitting) return
                submitting = true
                void store
                  .restoreHistory(entry.channel, entry.snapshotId)
                  .then((result) => {
                    onResult(result)
                    modal.close()
                    if (result.success) void loadHistory()
                  })
              }}
            >
              确认恢复
            </Button>
          </div>
        </div>
      ),
    })
  }

  const confirmDelete = (entry: SyncHistoryEntry) => {
    let submitting = false
    const modal = AppModal.show({
      title: '删除历史版本',
      className: 'w-[min(90vw,420px)]',
      content: (
        <div className="grid gap-4 text-sm">
          <p className="text-muted-foreground leading-6">
            确认删除 {formatTime(entry.createdAt)}{' '}
            的历史版本？仅被该版本引用的远端资源会进入延迟清理，不会立即删除。
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => modal.close()}>
              取消
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (submitting) return
                submitting = true
                void store
                  .deleteHistory(entry.channel, entry.snapshotId)
                  .then((result) => {
                    onResult(result)
                    modal.close()
                    if (result.success) void loadHistory()
                  })
              }}
            >
              确认删除
            </Button>
          </div>
        </div>
      ),
    })
  }

  return (
    <section className="bg-background rounded-xl p-4 shadow-sm">
      <div className="flex items-center gap-2">
        <button
          aria-expanded={open}
          className="flex min-w-0 flex-1 items-center justify-between text-sm font-medium"
          onClick={toggleOpen}
          type="button"
        >
          <span>
            历史版本
            <span className="text-muted-foreground ml-2 text-xs font-normal">
              桌面、壁纸各保留 3 份
            </span>
          </span>
          <ChevronDown
            className={cn('size-4 transition-transform', open && 'rotate-180')}
          />
        </button>
        {open ? (
          <Button
            aria-label="刷新历史版本"
            disabled={loading || !!store.operatingChannel}
            onClick={() => void loadHistory()}
            size="icon-sm"
            variant="ghost"
          >
            <RefreshCw className={cn('size-3.5', loading && 'animate-spin')} />
          </Button>
        ) : null}
      </div>

      {open ? (
        <div className="mt-4 grid gap-4">
          {CHANNELS.map((channel) => {
            const Icon = channel === 'desktop' ? Monitor : Image
            const entries = history[channel]
            return (
              <div className="grid gap-2" key={channel}>
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Icon className="text-muted-foreground size-4" />
                  {channel === 'desktop' ? '桌面数据' : '壁纸数据'}
                  <span className="text-muted-foreground text-xs font-normal">
                    {entries.length} 份
                  </span>
                </div>
                {loading && !loaded ? (
                  <div className="text-muted-foreground border-border/60 rounded-lg border px-3 py-4 text-center text-xs">
                    正在读取历史版本...
                  </div>
                ) : entries.length === 0 ? (
                  <div className="text-muted-foreground border-border/60 rounded-lg border px-3 py-4 text-center text-xs">
                    暂无历史版本
                  </div>
                ) : (
                  <div className="border-border/60 divide-border/60 divide-y overflow-hidden rounded-lg border">
                    {entries.map((entry) => (
                      <div
                        className="flex items-center gap-3 px-3 py-2.5"
                        key={entry.snapshotId}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 text-sm">
                            <span>{formatTime(entry.createdAt)}</span>
                            {entry.isCurrent ? (
                              <span className="bg-primary/10 text-primary rounded-full px-1.5 py-0.5 text-[10px]">
                                当前
                              </span>
                            ) : null}
                          </div>
                          <div className="text-muted-foreground mt-0.5 text-xs">
                            {entry.assetCount} 个资源 ·{' '}
                            {formatBytes(entry.assetBytes)}
                          </div>
                        </div>
                        <Button
                          disabled={
                            entry.isCurrent ||
                            !store.settings.enabled ||
                            !!store.operatingChannel
                          }
                          onClick={() => confirmRestore(entry)}
                          size="icon-sm"
                          title={
                            entry.isCurrent ? '当前版本无需恢复' : '恢复此版本'
                          }
                          variant="ghost"
                        >
                          <RotateCcw className="size-3.5" />
                        </Button>
                        <Button
                          disabled={entry.isCurrent || !!store.operatingChannel}
                          onClick={() => confirmDelete(entry)}
                          size="icon-sm"
                          title={
                            entry.isCurrent ? '当前版本不能删除' : '删除此版本'
                          }
                          variant="ghost"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
          {error ? (
            <div className="text-destructive text-xs" role="alert">
              {error}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}
