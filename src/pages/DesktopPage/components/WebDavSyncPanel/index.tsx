import { useEffect, useState } from 'react'

import {
  ChevronDown,
  Cloud,
  Eye,
  EyeOff,
  Image,
  LoaderCircle,
  Monitor,
  Trash2,
} from 'lucide-react'

import { AppModal } from '@/components/common/AppModal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import type {
  SyncChannel,
  SyncDirection,
  SyncOperationResult,
} from '@/lib/sync-core'
import { getWebDavAccessMode } from '@/services/sync'
import { useDesktopSyncStore } from '@/store/modules/desktop-sync.store'
import { cn } from '@/utils'

import { SyncHistoryPanel } from './SyncHistoryPanel'

const STATUS_LABELS = {
  disabled: '已关闭',
  clean: '已同步',
  dirty: '有本地修改',
  checking: '检查中',
  syncing: '同步中',
  'would-upload': '等待上传',
  'would-pull': '等待拉取',
  conflict: '版本冲突',
  error: '同步失败',
} as const

const formatTime = (value: number | null) =>
  value
    ? new Intl.DateTimeFormat('zh-CN', {
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      }).format(value)
    : '尚未执行'

type ForceSyncConfirmContentProps = {
  /** 同步通道。 */
  channel: SyncChannel
  /** 强制操作方向。 */
  direction: SyncDirection
  /** 执行同步操作。 */
  onExecute: () => Promise<SyncOperationResult>
  /** 返回操作结果。 */
  onResult: (result: SyncOperationResult) => void
  /** 关闭确认弹窗。 */
  onClose: () => void
}

/** 强制同步确认内容，独立维护执行状态，避免函数式弹窗静态内容无反馈。 */
const ForceSyncConfirmContent = ({
  channel,
  direction,
  onExecute,
  onResult,
  onClose,
}: ForceSyncConfirmContentProps) => {
  const [executing, setExecuting] = useState(false)

  const execute = async () => {
    if (executing) return
    setExecuting(true)
    try {
      const result = await onExecute()
      onResult(result)
      onClose()
    } catch (error) {
      console.error('执行强制同步失败', error)
      onResult({
        success: false,
        error: error instanceof Error ? error.message : '强制同步失败',
      })
      onClose()
    }
  }

  return (
    <div className="grid gap-4 text-sm" aria-busy={executing}>
      <p className="text-muted-foreground leading-6">
        这会用{direction === 'pull' ? '远端覆盖本地' : '本地覆盖远端'}的
        {channel === 'desktop' ? '桌面数据' : '壁纸数据'}
        ，另一通道不会受到影响。
      </p>
      <div className="flex justify-end gap-2">
        <Button disabled={executing} variant="ghost" onClick={onClose}>
          取消
        </Button>
        <Button disabled={executing} onClick={() => void execute()}>
          {executing ? <LoaderCircle className="size-4 animate-spin" /> : null}
          {executing
            ? direction === 'pull'
              ? '正在拉取...'
              : '正在上传...'
            : '确认执行'}
        </Button>
      </div>
    </div>
  )
}

/** WebDAV 真实同步配置、双通道状态与高级日志。 */
export const WebDavSyncPanel = () => {
  const store = useDesktopSyncStore()
  const accessMode = getWebDavAccessMode()
  const [draft, setDraft] = useState({
    server: '',
    basePath: '/DeskTab',
    username: '',
    password: '',
  })
  const [showPassword, setShowPassword] = useState(false)
  const [notice, setNotice] = useState('')
  const [noticeTone, setNoticeTone] = useState<'success' | 'error'>('success')
  const [testing, setTesting] = useState(false)
  const [advancedOpen, setAdvancedOpen] = useState(false)

  useEffect(() => {
    setDraft({
      server: store.connection.server,
      basePath: store.connection.basePath,
      username: store.connection.username,
      password: store.connection.password,
    })
  }, [store.connection])

  const showResult = (result: SyncOperationResult) => {
    setNotice(result.success ? result.message : result.error)
    setNoticeTone(result.success ? 'success' : 'error')
  }

  const save = async () => {
    const result = await store.saveConnection(draft)
    showResult(result)
  }

  const test = async () => {
    setTesting(true)
    const result = await store.testConnection()
    setTesting(false)
    showResult(result)
  }

  const confirmForce = (channel: SyncChannel, direction: SyncDirection) => {
    const modal = AppModal.show({
      title: direction === 'pull' ? '确认强制拉取' : '确认强制上传',
      className: 'w-[min(90vw,440px)]',
      clickMaskToClose: false,
      closeable: false,
      content: (
        <ForceSyncConfirmContent
          channel={channel}
          direction={direction}
          onClose={() => modal.close()}
          onExecute={() => store.force(channel, direction)}
          onResult={showResult}
        />
      ),
    })
  }

  return (
    <div className="grid gap-4">
      <section className="bg-background rounded-xl p-4 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 font-semibold">
            <Cloud className="size-4.5" />
            连接配置
          </div>
          <span className="border-border bg-muted/45 text-muted-foreground rounded-full border px-2.5 py-1 text-xs font-medium">
            {accessMode === 'direct' ? '扩展直连' : '后端代理'}
          </span>
        </div>
        <div className="mt-4 grid gap-3">
          <Input
            placeholder="WebDAV 服务地址"
            value={draft.server}
            onChange={(event) =>
              setDraft({ ...draft, server: event.target.value })
            }
          />
          <div className="grid grid-cols-2 gap-3 max-sm:grid-cols-1">
            <Input
              placeholder="同步目录，如 /DeskTab"
              value={draft.basePath}
              onChange={(event) =>
                setDraft({ ...draft, basePath: event.target.value })
              }
            />
            <Input
              placeholder="用户名"
              value={draft.username}
              onChange={(event) =>
                setDraft({ ...draft, username: event.target.value })
              }
            />
          </div>
          <div className="relative">
            <Input
              className="pr-10"
              placeholder="应用密码"
              type={showPassword ? 'text' : 'password'}
              value={draft.password}
              onChange={(event) =>
                setDraft({ ...draft, password: event.target.value })
              }
            />
            <button
              className="text-muted-foreground absolute top-1/2 right-3 -translate-y-1/2"
              onClick={() => setShowPassword((value) => !value)}
              type="button"
            >
              {showPassword ? (
                <EyeOff className="size-4" />
              ) : (
                <Eye className="size-4" />
              )}
            </button>
          </div>
          <div className="flex items-center justify-between gap-3">
            
            <div className="flex flex-wrap justify-end gap-2">
              <Button variant="outline" onClick={() => void save()}>
                保存
              </Button>
              <Button disabled={testing} onClick={() => void test()}>
                {testing ? '测试中...' : '测试连接'}
              </Button>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-background rounded-xl p-4 shadow-sm">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-semibold">WebDAV 同步</div>
            <div className="text-muted-foreground mt-1 text-xs">
              桌面启动检查一次，壁纸保持手动同步
            </div>
          </div>
          <Switch
            checked={store.settings.enabled}
            disabled={
              !store.connection.verifiedAt ||
              !store.connection.writeMode ||
              store.connection.verifiedAccessMode !== accessMode ||
              !!store.operatingChannel
            }
            onCheckedChange={(checked) =>
              void store.setEnabled(checked).then(showResult)
            }
          />
        </div>
        {store.connection.writeMode === 'compatible' ? (
          <div className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs leading-5 text-amber-700 dark:text-amber-300">
            兼容模式：当前 WebDAV
            不支持严格条件写入。同步前会复查远端版本，并使用临时文件替换；请避免多台设备同时同步。
          </div>
        ) : store.connection.writeMode === 'strict' ? (
          <div className="mt-3 text-xs text-emerald-600 dark:text-emerald-400">
            严格模式 · 已启用 ETag 并发写入保护
          </div>
        ) : null}
        <div className="mt-4 grid gap-2">
          {(['desktop', 'wallpaper'] as const).map((channel) => {
            const state = store.channels[channel]
            const Icon = channel === 'desktop' ? Monitor : Image
            return (
              <div
                className="border-border/70 rounded-lg border px-3 py-3"
                key={channel}
              >
                <div className="flex items-center gap-3">
                  <Icon className="text-muted-foreground size-4" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium">
                      {channel === 'desktop' ? '桌面数据' : '壁纸数据'}
                    </div>
                    <div className="text-muted-foreground text-xs">
                      上次检查 {formatTime(state.lastCheckedAt)}
                    </div>
                  </div>
                  <span
                    className={cn(
                      'text-xs',
                      state.status === 'conflict' || state.status === 'error'
                        ? 'text-destructive'
                        : 'text-muted-foreground',
                    )}
                  >
                    {STATUS_LABELS[state.status]}
                  </span>
                  <Button
                    size="sm"
                    disabled={
                      !store.settings.enabled || !!store.operatingChannel
                    }
                    onClick={() =>
                      void store.synchronize(channel).then(showResult)
                    }
                  >
                    {store.operatingChannel === channel
                      ? '同步中...'
                      : '立即同步'}
                  </Button>
                </div>
                <div className="mt-2 flex justify-end gap-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={
                      !store.settings.enabled || !!store.operatingChannel
                    }
                    onClick={() => confirmForce(channel, 'pull')}
                  >
                    强制拉取
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={
                      !store.settings.enabled || !!store.operatingChannel
                    }
                    onClick={() => confirmForce(channel, 'upload')}
                  >
                    强制上传
                  </Button>
                </div>
                {state.error ? (
                  <div className="text-destructive mt-1 text-xs">
                    {state.error}
                  </div>
                ) : null}
              </div>
            )
          })}
        </div>
        {notice ? (
          <div
            className={cn(
              'mt-3 rounded-lg border px-3 py-2.5 text-sm font-medium',
              noticeTone === 'success'
                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-destructive/25 bg-destructive/10 text-destructive',
            )}
            role={noticeTone === 'error' ? 'alert' : 'status'}
          >
            {noticeTone === 'success' ? '操作成功：' : '操作失败：'}
            {notice}
          </div>
        ) : null}
      </section>

      <SyncHistoryPanel onResult={showResult} />

      <section className="bg-background rounded-xl p-4 shadow-sm">
        <button
          className="flex w-full items-center justify-between text-sm font-medium"
          onClick={() => setAdvancedOpen((value) => !value)}
          type="button"
        >
          日志与高级信息
          <ChevronDown
            className={cn(
              'size-4 transition-transform',
              advancedOpen && 'rotate-180',
            )}
          />
        </button>
        {advancedOpen ? (
          <div className="mt-3 grid gap-3">
            <div className="text-muted-foreground grid gap-1 text-xs">
              <span>设备 ID：{store.settings.deviceId}</span>
              <span>
                桌面基线：{store.channels.desktop.baseSnapshotId || '无'}
              </span>
              <span>
                壁纸基线：{store.channels.wallpaper.baseSnapshotId || '无'}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">
                最近日志（{store.logs.length}）
              </span>
              <Button
                size="icon-sm"
                variant="ghost"
                onClick={() => void store.clearLogs()}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
            <div className="grid max-h-48 gap-1 overflow-y-auto">
              {store.logs.map((log) => (
                <div
                  className="bg-muted/45 rounded-md px-2.5 py-2 text-xs"
                  key={log.id ?? `${log.createdAt}-${log.action}`}
                >
                  <span className="font-medium">
                    {log.channel === 'desktop' ? '桌面' : '壁纸'} · {log.action}
                  </span>
                  <span className="text-muted-foreground ml-2">
                    {log.message}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </section>
    </div>
  )
}
