import { useMemo, useState } from 'react'

import { getHiddenPositionIds } from '@/lib/desktop-core'
import type {
  BackupImportMode,
  BackupInspection,
  ImportSummary,
} from '@/lib/backup-core'
import { backupService } from '@/services/backup'
import type { DesktopProfile } from '@/types/desktop'
import { cn } from '@/utils'

type ImportBackupConfirmProps = {
  /** 当前桌面档案。 */
  currentProfile: DesktopProfile
  /** 选中的备份文件。 */
  file: File
  /** 已解析备份摘要。 */
  inspection: BackupInspection
  /** 关闭确认弹窗。 */
  onCancel: () => void
  /** 导入成功。 */
  onImported: (summary: ImportSummary) => void
}

const formatFileSize = (bytes: number) => {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${Math.round(bytes / 1024 / 1024)} MB`
}

const getScopeLabel = (scope: BackupInspection['manifest']['scope']) =>
  scope === 'desktop' ? '桌面数据包' : scope === 'wallpaper' ? '壁纸包' : '完整备份'

/** 导入方式确认和执行状态。 */
export const ImportBackupConfirm = ({
  currentProfile,
  file,
  inspection,
  onCancel,
  onImported,
}: ImportBackupConfirmProps) => {
  const [mode, setMode] = useState<BackupImportMode>('replace')
  const [isImporting, setIsImporting] = useState(false)
  const [error, setError] = useState('')
  const hiddenItemCount = useMemo(
    () => inspection.desktopData?.panels.reduce(
      (count, panel) =>
        count + getHiddenPositionIds(
          panel.positions,
          mode === 'replace' ? inspection.desktopData!.grid : currentProfile.grid,
        ).length,
      0,
    ) ?? 0,
    [currentProfile.grid, inspection.desktopData, mode],
  )

  const handleConfirm = async () => {
    if (isImporting) return
    setIsImporting(true)
    setError('')
    const result = await backupService.importBackup(file, inspection, mode, currentProfile)
    setIsImporting(false)
    if (!result.success) {
      setError(result.error)
      return
    }
    onImported(result.data)
  }

  return (
    <div className="grid gap-4">
      <div className="grid grid-cols-2 gap-3 rounded-lg bg-muted/60 p-3 text-sm">
        <div><span className="text-muted-foreground">类型：</span>{getScopeLabel(inspection.manifest.scope)}</div>
        <div><span className="text-muted-foreground">大小：</span>{formatFileSize(inspection.fileSize)}</div>
        <div><span className="text-muted-foreground">桌面：</span>{inspection.panelCount}</div>
        <div><span className="text-muted-foreground">项目：</span>{inspection.itemCount}</div>
        <div><span className="text-muted-foreground">壁纸：</span>{inspection.wallpaperCount}</div>
        <div><span className="text-muted-foreground">资源：</span>{inspection.assetCount}</div>
      </div>

      <div className="grid gap-2">
        <button
          className={cn(
            'rounded-lg border p-3 text-left transition-colors',
            mode === 'replace' ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted',
          )}
          onClick={() => setMode('replace')}
          type="button"
        >
          <div className="font-medium">全覆盖（推荐）</div>
          <div className="mt-1 text-sm text-muted-foreground">
            按备份范围替换现有数据；桌面包不会修改壁纸，壁纸包不会修改桌面。
          </div>
        </button>
        <button
          className={cn(
            'rounded-lg border p-3 text-left transition-colors',
            mode === 'merge' ? 'border-primary bg-primary/10' : 'border-border hover:bg-muted',
          )}
          onClick={() => setMode('merge')}
          type="button"
        >
          <div className="font-medium">追加合并</div>
          <div className="mt-1 text-sm text-muted-foreground">
            保留当前设置和壁纸，将导入桌面追加到末尾，并跳过重复搜索引擎和壁纸。
          </div>
        </button>
      </div>

      {hiddenItemCount > 0 ? (
        <div className="rounded-md bg-muted px-3 py-2 text-sm text-muted-foreground">
          当前网格下预计有 {hiddenItemCount} 个导入项目暂时隐藏，增大行列后恢复。
        </div>
      ) : null}
      {mode === 'replace' ? (
        <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          覆盖完成后无法撤销，建议先导出当前完整备份。
        </div>
      ) : null}
      {error ? <div className="text-sm text-destructive">{error}</div> : null}

      <div className="flex justify-end gap-2">
        <button
          className="rounded-md bg-muted px-4 py-2 text-sm text-foreground hover:bg-muted/80 disabled:opacity-60"
          disabled={isImporting}
          onClick={onCancel}
          type="button"
        >
          取消
        </button>
        <button
          className={cn(
            'rounded-md px-4 py-2 text-sm text-white disabled:opacity-60',
            mode === 'replace' ? 'bg-destructive hover:bg-destructive/90' : 'bg-primary hover:bg-primary/90',
          )}
          disabled={isImporting}
          onClick={() => void handleConfirm()}
          type="button"
        >
          {isImporting ? '正在校验并导入...' : mode === 'replace' ? '确认覆盖' : '确认合并'}
        </button>
      </div>
    </div>
  )
}

