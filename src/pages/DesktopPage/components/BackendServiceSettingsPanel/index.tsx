import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { testIconMarketConnection } from '@/services/icon-market'
import {
  DEFAULT_BACKEND_SERVICE_ORIGIN,
  normalizeBackendServiceOrigin,
  useBackendServiceStore,
} from '@/store/modules/backend-service.store'

/** 当前设备的后端服务连接设置。 */
export const BackendServiceSettingsPanel = () => {
  const origin = useBackendServiceStore((state) => state.origin)
  const iconMarketSource = useBackendServiceStore(
    (state) => state.iconMarketSource,
  )
  const setOrigin = useBackendServiceStore((state) => state.setOrigin)
  const resetOrigin = useBackendServiceStore((state) => state.resetOrigin)
  const [draftOrigin, setDraftOrigin] = useState(origin)
  const [testing, setTesting] = useState(false)
  const [notice, setNotice] = useState('')
  const [isError, setIsError] = useState(false)

  useEffect(() => setDraftOrigin(origin), [origin])

  const validateDraft = () => {
    const normalizedOrigin = normalizeBackendServiceOrigin(draftOrigin)
    if (!normalizedOrigin) {
      setIsError(true)
      setNotice('请输入以 http:// 或 https:// 开头的完整服务地址。')
      return ''
    }
    return normalizedOrigin
  }

  const handleSave = () => {
    const normalizedOrigin = validateDraft()
    if (!normalizedOrigin) return
    if (!setOrigin(normalizedOrigin)) {
      setIsError(true)
      setNotice('服务地址保存失败。')
      return
    }
    setDraftOrigin(normalizedOrigin)
    setIsError(false)
    setNotice('服务地址已保存，仅在当前设备生效。')
  }

  const handleTest = async () => {
    const normalizedOrigin = validateDraft()
    if (!normalizedOrigin || testing) return

    setTesting(true)
    setNotice('')
    const result = await testIconMarketConnection(
      normalizedOrigin,
      iconMarketSource,
    )
    setTesting(false)
    if (!result.success) {
      setIsError(true)
      setNotice(result.error)
      return
    }
    setIsError(false)
    setNotice(`连接成功，图标库中共有 ${result.data.total} 个导航。`)
  }

  const handleReset = () => {
    resetOrigin()
    setDraftOrigin(DEFAULT_BACKEND_SERVICE_ORIGIN)
    setIsError(false)
    setNotice('已恢复默认本地服务地址。')
  }

  return (
    <div className="bg-background text-foreground my-4 rounded-lg p-4 shadow-sm">
      <div className="mb-4">
        <div className="text-base font-semibold">后端服务</div>
        <div className="text-muted-foreground mt-1 text-sm leading-6">
          用于图标市场，后续也会用于壁纸库与 WebDAV
          中转。该地址属于本机配置，不进入桌面备份。
        </div>
      </div>

      <div className="space-y-3">
        <Input
          aria-label="后端服务地址"
          onChange={(event) => {
            setDraftOrigin(event.target.value)
            setNotice('')
          }}
          placeholder="http://192.168.1.20:3000"
          value={draftOrigin}
        />
        <div className="text-muted-foreground text-xs">
          本机使用 localhost；其他设备请填写运行后端机器的局域网 IP 和端口。
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={handleSave} type="button">
            保存地址
          </Button>
          <Button
            disabled={testing}
            onClick={() => void handleTest()}
            type="button"
            variant="outline"
          >
            {testing ? '连接中...' : '测试连接'}
          </Button>
          <Button onClick={handleReset} type="button" variant="ghost">
            恢复默认
          </Button>
        </div>
        {notice ? (
          <div
            className={
              isError
                ? 'text-destructive text-sm'
                : 'text-muted-foreground text-sm'
            }
          >
            {notice}
          </div>
        ) : null}
      </div>
    </div>
  )
}
