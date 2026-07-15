import { useEffect, useRef, useState, type FormEvent } from 'react'

import { Pencil } from 'lucide-react'

import { AppModal } from '@/components/common/AppModal'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Slider } from '@/components/ui/slider'
import { Switch } from '@/components/ui/switch'
import { resolveItemRadiusRatio } from '@/lib/desktop-core'
import type { FolderItem } from '@/types/desktop'

type RenameFolder = (title: string) => boolean

type FolderEditorFormProps = {
  /** 当前文件夹。 */
  folder: FolderItem
  /** 全局图标圆角比例。 */
  globalRadiusRatio: number
  /** 提交文件夹设置。 */
  onSave: (settings: { title: string; radiusRatio: number | null }) => boolean
  /** 取消或完成后关闭弹窗。 */
  onClose: () => void
}

const FolderEditorForm = ({
  folder,
  globalRadiusRatio,
  onSave,
  onClose,
}: FolderEditorFormProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [title, setTitle] = useState(folder.title)
  const [followGlobalRadius, setFollowGlobalRadius] = useState(
    folder.appearance?.radiusRatio === undefined,
  )
  const [radiusRatio, setRadiusRatio] = useState(() =>
    resolveItemRadiusRatio(folder.appearance, globalRadiusRatio),
  )
  const [error, setError] = useState('')

  useEffect(() => {
    inputRef.current?.select()
  }, [])

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const nextTitle = title.trim()
    if (!nextTitle) {
      setError('文件夹名称不能为空')
      return
    }
    if (!onSave({
      title: nextTitle,
      radiusRatio: followGlobalRadius ? null : radiusRatio,
    })) {
      setError('保存失败，请稍后重试')
      return
    }
    onClose()
  }

  return (
    <form className="grid gap-5" onSubmit={handleSubmit}>
      <div className="grid gap-2">
        <Label htmlFor="folder-editor-title">名称</Label>
        <Input
          aria-label="文件夹名称"
          autoFocus
          id="folder-editor-title"
          onChange={(event) => {
            setTitle(event.target.value)
            if (error) setError('')
          }}
          ref={inputRef}
          value={title}
        />
        {error ? <div className="text-destructive text-xs">{error}</div> : null}
      </div>
      <div className="grid gap-3 rounded-xl border border-border bg-muted/30 p-4">
        <div className="flex items-center justify-between gap-4">
          <div>
            <Label>外圆角</Label>
            <div className="mt-1 text-xs text-muted-foreground">
              {followGlobalRadius ? '跟随桌面全局设置' : '仅影响当前文件夹'}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm text-muted-foreground">
            <span>跟随全局</span>
            <Switch
              checked={followGlobalRadius}
              onCheckedChange={(checked) => {
                setFollowGlobalRadius(checked)
                if (checked) setRadiusRatio(globalRadiusRatio)
              }}
              size="sm"
            />
          </label>
        </div>
        <div className="grid grid-cols-[1fr_48px] items-center gap-3">
          <Slider
            disabled={followGlobalRadius}
            max={50}
            min={0}
            onValueChange={([value = 0]) => setRadiusRatio(value / 100)}
            step={1}
            value={[Math.round(radiusRatio * 100)]}
          />
          <div className="text-right text-sm tabular-nums text-muted-foreground">
            {Math.round(radiusRatio * 100)}%
          </div>
        </div>
      </div>
      <div className="flex justify-end gap-2">
        <Button onClick={onClose} type="button" variant="ghost">取消</Button>
        <Button type="submit">保存</Button>
      </div>
    </form>
  )
}

type EditableFolderTitleProps = {
  /** 当前文件夹名称。 */
  title: string
  /** 提交重命名。 */
  onRename: RenameFolder
}

/** 展开文件夹中的可点击标题，失焦或回车保存，Esc 取消。 */
export const EditableFolderTitle = ({ title, onRename }: EditableFolderTitleProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null)
  const cancelOnBlurRef = useRef(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(title)

  useEffect(() => {
    if (!editing) setDraft(title)
  }, [editing, title])

  useEffect(() => {
    if (editing) inputRef.current?.select()
  }, [editing])

  const finishEditing = () => {
    if (cancelOnBlurRef.current) {
      cancelOnBlurRef.current = false
      setDraft(title)
      setEditing(false)
      return
    }

    const nextTitle = draft.trim()
    if (!nextTitle || nextTitle === title) {
      setDraft(title)
      setEditing(false)
      return
    }
    if (!onRename(nextTitle)) setDraft(title)
    else setDraft(nextTitle)
    setEditing(false)
  }

  if (editing) {
    return (
      <input
        aria-label="文件夹名称"
        className="h-9 min-w-0 max-w-[360px] flex-1 rounded-md border border-primary/55 bg-background px-2 text-lg font-semibold text-foreground shadow-sm outline-none transition-colors focus:border-primary"
        onBlur={finishEditing}
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            event.currentTarget.blur()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            cancelOnBlurRef.current = true
            event.currentTarget.blur()
          }
        }}
        ref={inputRef}
        value={draft}
      />
    )
  }

  return (
    <button
      className="group flex min-w-0 max-w-full items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-accent"
      onClick={() => setEditing(true)}
      title="点击重命名"
      type="button"
    >
      <span className="truncate">{title}</span>
      <Pencil className="text-muted-foreground size-3.5 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
    </button>
  )
}

type OpenFolderEditorDialogOptions = {
  /** 当前文件夹。 */
  folder: FolderItem
  /** 全局图标圆角比例。 */
  globalRadiusRatio: number
  /** 提交文件夹设置。 */
  onSave: FolderEditorFormProps['onSave']
}

/** 打开桌面右键菜单使用的文件夹编辑弹窗。 */
export const openFolderEditorDialog = ({
  folder,
  globalRadiusRatio,
  onSave,
}: OpenFolderEditorDialogOptions) => {
  let modal: ReturnType<typeof AppModal.show>
  modal = AppModal.show({
    title: '编辑文件夹',
    className: 'w-[min(90vw,420px)]',
    content: (
      <FolderEditorForm
        folder={folder}
        globalRadiusRatio={globalRadiusRatio}
        onClose={() => modal.close()}
        onSave={onSave}
      />
    ),
    origin: 'center',
  })
}
