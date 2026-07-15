import { useRef, useState } from 'react'

import { Download, Upload } from 'lucide-react'

import { AppModal } from '@/components/common/AppModal'
import type {
  BackupInspection,
  BackupScope,
  ImportSummary,
} from '@/lib/backup-core'
import { backupService } from '@/services/backup'
import type { DesktopProfile } from '@/types/desktop'

import { WebDavSyncPanel } from '../WebDavSyncPanel'
import { ImportBackupConfirm } from './ImportBackupConfirm'
import { LocalDataMaintenance } from './LocalDataMaintenance'
import type { CleanupUnusedAssetsResult } from './types'

type BackupSyncPanelProps = {
  /** 当前内存中的桌面档案。 */
  profile: DesktopProfile
  /** 导入完成后切换应用档案。 */
  onProfileImported: (profile: DesktopProfile) => void
  /** 清空 IndexedDB 和全部持久化配置。 */
  clearAllPersistedData: () => Promise<boolean>
  /** 清理没有被当前配置引用的本地资源。 */
  cleanupUnusedAssets: () => Promise<CleanupUnusedAssetsResult>
}

const getScopeLabel = (scope: BackupScope) =>
  scope === 'desktop'
    ? '桌面数据包'
    : scope === 'wallpaper'
      ? '壁纸包'
      : '完整备份'

const getSummaryText = (summary: ImportSummary) => {
  const details = [
    summary.addedPanelCount > 0 ? `${summary.addedPanelCount} 个桌面` : '',
    summary.addedWallpaperCount > 0
      ? `${summary.addedWallpaperCount} 张壁纸`
      : '',
    summary.addedSearchEngineCount > 0
      ? `${summary.addedSearchEngineCount} 个搜索引擎`
      : '',
  ].filter(Boolean)
  const action = summary.mode === 'replace' ? '覆盖恢复完成' : '追加合并完成'
  return details.length > 0 ? `${action}：${details.join('、')}` : action
}

const EXPORT_OPTIONS: Array<{
  scope: BackupScope
  title: string
  description: string
}> = [
  {
    scope: 'desktop',
    title: '导出桌面数据',
    description: '桌面、文件夹、设置、搜索引擎和上传图标，不包含壁纸。',
  },
  {
    scope: 'wallpaper',
    title: '导出壁纸包',
    description: '自定义壁纸、显示参数、播放策略及上传媒体。',
  },
  {
    scope: 'full',
    title: '导出完整备份',
    description: '包含全部桌面数据、上传图标和壁纸资源。',
  },
]

/** 本地备份入口，并为未来 WebDAV 同步保留同级展示区域。 */
export const BackupSyncPanel = ({
  profile,
  onProfileImported,
  clearAllPersistedData,
  cleanupUnusedAssets,
}: BackupSyncPanelProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const exportLockRef = useRef(false)
  const [exportingScope, setExportingScope] = useState<BackupScope | null>(null)
  const [isInspecting, setIsInspecting] = useState(false)
  const [notice, setNotice] = useState('')
  const [section, setSection] = useState<'backup' | 'webdav'>('backup')

  const handleExport = async (scope: BackupScope) => {
    if (exportLockRef.current || exportingScope || isInspecting) return
    exportLockRef.current = true
    setNotice('')
    try {
      const preparedResult = await backupService.prepareExportBackup(scope)
      if (!preparedResult.success) {
        if (!preparedResult.canceled) setNotice(preparedResult.error)
        return
      }

      setExportingScope(scope)
      const result = await backupService.exportBackup(
        scope,
        profile,
        preparedResult.data,
      )
      if (!result.success) {
        if (!result.canceled) setNotice(result.error)
        return
      }
      setNotice(
        `已导出${getScopeLabel(scope)}，包含 ${result.data.assetCount} 个本地资源。`,
      )
    } catch (error) {
      console.error('执行本地备份导出失败', error)
      setNotice('导出本地备份失败')
    } finally {
      setExportingScope(null)
      exportLockRef.current = false
    }
  }

  const openImportConfirm = (file: File, inspection: BackupInspection) => {
    const modal = AppModal.show({
      title: '导入本地备份',
      className: 'w-[min(92vw,560px)]',
      content: (
        <ImportBackupConfirm
          currentProfile={profile}
          file={file}
          inspection={inspection}
          onCancel={() => modal.close()}
          onImported={(summary) => {
            onProfileImported(summary.profile)
            setNotice(getSummaryText(summary))
            modal.close()
          }}
        />
      ),
      origin: 'center',
    })
  }

  const handleImportFile = async (file?: File) => {
    if (!file || isInspecting || exportingScope) return
    setIsInspecting(true)
    setNotice('正在检查备份文件...')
    const result = await backupService.inspectBackup(file)
    setIsInspecting(false)
    if (!result.success) {
      setNotice(result.error)
      return
    }
    setNotice('')
    openImportConfirm(file, result.data)
  }

  return (
    <div className="grid gap-4 py-4">
      <div className="bg-muted/55 grid grid-cols-2 rounded-lg p-1">
        {(
          [
            ['backup', '本地备份'],
            ['webdav', 'WebDAV 同步'],
          ] as const
        ).map(([value, label]) => (
          <button
            className={`rounded-md px-3 py-2 text-sm transition-colors ${section === value ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
            key={value}
            onClick={() => setSection(value)}
            type="button"
          >
            {label}
          </button>
        ))}
      </div>

      {section === 'backup' ? (
        <>
          <section className="bg-background text-foreground rounded-lg p-4 shadow-sm">
            <div className="mb-4">
              <div className="text-base font-semibold">本地备份</div>
              <div className="text-muted-foreground mt-1 text-sm">
                桌面数据和壁纸可以分开保存，也可以导出完整备份。
              </div>
            </div>
            <div className="grid gap-3">
              {EXPORT_OPTIONS.map((option) => (
                <button
                  className="border-border hover:bg-muted flex items-center gap-3 rounded-lg border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60"
                  disabled={!!exportingScope || isInspecting}
                  key={option.scope}
                  onClick={() => void handleExport(option.scope)}
                  type="button"
                >
                  <Download className="text-muted-foreground size-5 shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">
                      {exportingScope === option.scope
                        ? '正在导出...'
                        : option.title}
                    </span>
                    <span className="text-muted-foreground mt-0.5 block text-sm">
                      {option.description}
                    </span>
                  </span>
                </button>
              ))}
              <button
                className="border-primary/40 bg-primary/5 hover:bg-primary/10 flex items-center gap-3 rounded-lg border p-3 text-left transition-colors disabled:opacity-60"
                disabled={!!exportingScope || isInspecting}
                onClick={() => inputRef.current?.click()}
                type="button"
              >
                <Upload className="text-primary size-5 shrink-0" />
                <span>
                  <span className="block font-medium">
                    {isInspecting ? '正在检查...' : '导入备份'}
                  </span>
                  <span className="text-muted-foreground mt-0.5 block text-sm">
                    支持全覆盖或追加合并，默认推荐全覆盖。
                  </span>
                </span>
              </button>
              <input
                accept=".zip,application/zip"
                className="hidden"
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  event.target.value = ''
                  void handleImportFile(file)
                }}
                ref={inputRef}
                type="file"
              />
            </div>
            {notice ? (
              <div className="text-muted-foreground mt-3 text-sm">{notice}</div>
            ) : null}
          </section>
          <LocalDataMaintenance
            cleanupUnusedAssets={cleanupUnusedAssets}
            clearAllPersistedData={clearAllPersistedData}
          />
        </>
      ) : null}

      {section === 'webdav' ? <WebDavSyncPanel /> : null}
    </div>
  )
}
