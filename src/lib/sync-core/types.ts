export type SyncChannel = 'desktop' | 'wallpaper'

export type SyncStatus =
  | 'disabled'
  | 'clean'
  | 'dirty'
  | 'checking'
  | 'syncing'
  | 'would-upload'
  | 'would-pull'
  | 'conflict'
  | 'error'

export type SyncTrigger = 'startup' | 'enable' | 'manual'
export type SyncDirection = 'pull' | 'upload'
export type WebDavAccessMode = 'direct' | 'proxy'
export type SyncLogAction =
  | 'check-clean'
  | 'upload'
  | 'pull'
  | 'force-pull'
  | 'force-upload'
  | 'restore-history'
  | 'delete-history'
  | 'conflict'
  | 'error'

export type WebDavConnectionConfig = {
  id: 'default'
  server: string
  basePath: string
  username: string
  password: string
  verifiedAt: number | null
  /** strict 使用 ETag 条件写入；compatible 使用写前复查与临时文件替换。 */
  writeMode: 'strict' | 'compatible' | null
  /** 上次完成读写验证时使用的访问方式。 */
  verifiedAccessMode: WebDavAccessMode | null
  updatedAt: number
}

export type SyncAssetEntry = {
  sha256: string
  type: 'icon' | 'wallpaper' | 'widget'
  name: string
  mimeType: string
  size: number
}

export type SyncSnapshot = {
  protocolVersion: 2
  channel: SyncChannel
  payloadHash: string
  payload: unknown
  assets: SyncAssetEntry[]
}

export type SyncHead = {
  /** 同步协议版本，独立于 Profile 与本地备份版本。 */
  protocolVersion: 2
  /** 独立版本通道。 */
  channel: SyncChannel
  /** 当前快照 ID。 */
  snapshotId: string
  /** 父快照 ID，用于识别分叉。 */
  parentSnapshotId: string | null
  /** 便于展示的通道修订号，不用于跨设备时间排序。 */
  revision: number
  /** 规范化负载 SHA-256。 */
  payloadHash: string
  /** 创建该快照的设备 ID。 */
  deviceId: string
  /** 创建时间，仅用于展示。 */
  createdAt: number
}

export type SyncChannelState = {
  /** 通道主键。 */
  channel: SyncChannel
  /** 本地是否存在尚未真实同步的修改。 */
  dirty: boolean
  /** 没有共同基线时，是否将已有远端版本视为新设备的初始化来源。 */
  preferRemoteOnFirstSync: boolean
  /** 上次真实同步基线快照。 */
  baseSnapshotId: string | null
  /** 上次真实同步基线 Hash。 */
  basePayloadHash: string | null
  /** 干跑阶段上次观察到的本地 Hash。 */
  lastObservedHash: string | null
  /** 未来真实同步使用的远端 ETag。 */
  remoteEtag: string | null
  /** 最近一次同步决策状态。 */
  status: SyncStatus
  /** 最近检查时间。 */
  lastCheckedAt: number | null
  /** 最近计划动作时间。 */
  lastActionAt: number | null
  /** 最近错误。 */
  error: string | null
  /** 本地更新时间。 */
  updatedAt: number
}

export type SyncSettings = {
  id: 'default'
  /** 总同步开关。 */
  enabled: boolean
  /** 当前同步模式。 */
  mode: 'webdav'
  /** 当前设备稳定 ID。 */
  deviceId: string
  /** 本地更新时间。 */
  updatedAt: number
}

export type SyncLog = {
  /** Dexie 自增主键。 */
  id?: number
  /** 日志通道。 */
  channel: SyncChannel
  /** 触发来源。 */
  trigger: SyncTrigger
  /** 计划或检查动作。 */
  action: SyncLogAction
  /** 用户可读说明。 */
  message: string
  /** 本次本地负载 Hash。 */
  payloadHash?: string
  /** 引用的唯一资源数量。 */
  assetCount?: number
  /** 引用资源总字节数。 */
  totalBytes?: number
  /** 日志时间。 */
  createdAt: number
}

export type SyncSnapshotSummary = {
  channel: SyncChannel
  payload: unknown
  payloadText: string
  payloadHash: string
  assetCount: number
  totalBytes: number
  assets: SyncAssetEntry[]
}

export type SyncHistoryEntry = {
  /** 历史所属的独立同步通道。 */
  channel: SyncChannel
  /** 远端不可变快照 ID。 */
  snapshotId: string
  /** 快照负载 Hash。 */
  payloadHash: string
  /** WebDAV 记录的快照创建时间。 */
  createdAt: number
  /** 快照 JSON 文件大小。 */
  snapshotSize: number
  /** 快照引用的资源数量。 */
  assetCount: number
  /** 快照引用资源的原始总大小。 */
  assetBytes: number
  /** 是否为该通道当前生效的远端版本。 */
  isCurrent: boolean
}

export type SyncVersionDecision = 'none' | 'upload' | 'pull' | 'conflict'

export type SyncVersionInput = {
  localPayloadHash: string
  baseSnapshotId: string | null
  basePayloadHash: string | null
  remoteHead: SyncHead | null
  /** 新设备首次接入且远端已有内容时优先拉取。 */
  preferRemoteWithoutBaseline?: boolean
}

export type SyncOperationResult =
  { success: true; message: string } | { success: false; error: string }

export type SyncHistoryResult =
  | { success: true; data: SyncHistoryEntry[] }
  | { success: false; error: string }

export type PutSyncSnapshotParams = {
  channel: SyncChannel
  snapshot: SyncSnapshotSummary
  deviceId: string
  expectedEtag: string | null
  parentHead: SyncHead | null
}

export type RemoteHeadResult = { head: SyncHead; etag: string } | null

/** 后续真实 WebDAV 只需替换 transport，不改变协调器决策。 */
export interface SyncTransport {
  getHead(channel: SyncChannel): Promise<RemoteHeadResult>
  getSnapshot(channel: SyncChannel, snapshotId: string): Promise<SyncSnapshot>
  putSnapshot(params: PutSyncSnapshotParams): Promise<RemoteHeadResult>
  hasObject(sha256: string): Promise<boolean>
  putObject(sha256: string, blob: Blob): Promise<void>
  getObject(sha256: string): Promise<Blob>
  /** 按创建时间倒序读取指定通道的远端历史。 */
  listHistory(channel: SyncChannel): Promise<SyncHistoryEntry[]>
  /** 删除非当前历史快照。 */
  deleteHistory(channel: SyncChannel, snapshotId: string): Promise<void>
  /** 成功上传后执行可选的远端历史维护。 */
  maintainRemote?(): Promise<void>
}
