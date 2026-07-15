import type { SyncVersionDecision, SyncVersionInput } from './types'

/** 基于共同基线判断上传、拉取或分叉，不比较设备时间。 */
export const resolveSyncVersion = ({
  localPayloadHash,
  baseSnapshotId,
  basePayloadHash,
  remoteHead,
  preferRemoteWithoutBaseline = false,
}: SyncVersionInput): SyncVersionDecision => {
  if (!remoteHead) return 'upload'
  if (remoteHead.payloadHash === localPayloadHash) return 'none'
  if (
    preferRemoteWithoutBaseline &&
    !baseSnapshotId &&
    !basePayloadHash
  ) {
    return 'pull'
  }
  if (!baseSnapshotId || !basePayloadHash) return 'conflict'

  const localChanged = localPayloadHash !== basePayloadHash
  const remoteChanged =
    remoteHead.snapshotId !== baseSnapshotId ||
    remoteHead.payloadHash !== basePayloadHash

  if (!localChanged && !remoteChanged) return 'none'
  if (localChanged && !remoteChanged) return 'upload'
  if (!localChanged && remoteChanged) return 'pull'
  return 'conflict'
}
