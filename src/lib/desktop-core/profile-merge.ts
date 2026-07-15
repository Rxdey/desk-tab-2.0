import type { DesktopProfile } from '@/types/desktop'

type JsonRecord = Record<string, unknown>

const isRecord = (value: unknown): value is JsonRecord =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const isIdentifiedRecord = (value: unknown): value is JsonRecord & { id: string } =>
  isRecord(value) && typeof value.id === 'string'

const isDeepEqual = (left: unknown, right: unknown): boolean => {
  if (Object.is(left, right)) return true
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((item, index) =>
      isDeepEqual(item, right[index]),
    )
  }
  if (!isRecord(left) || !isRecord(right)) return false

  const leftKeys = Object.keys(left)
  const rightKeys = Object.keys(right)
  return leftKeys.length === rightKeys.length && leftKeys.every((key) =>
    Object.hasOwn(right, key) && isDeepEqual(left[key], right[key]),
  )
}

/** 合并带稳定 ID 的业务数组，保留远端顺序并追加本地新增项。 */
const mergeIdentifiedArray = (
  base: unknown[],
  local: unknown[],
  remote: unknown[],
) => {
  const baseMap = new Map(base.filter(isIdentifiedRecord).map((item) => [item.id, item]))
  const localMap = new Map(local.filter(isIdentifiedRecord).map((item) => [item.id, item]))
  const remoteMap = new Map(remote.filter(isIdentifiedRecord).map((item) => [item.id, item]))
  const orderedIds = [
    ...remoteMap.keys(),
    ...[...localMap.keys()].filter((id) => !remoteMap.has(id)),
  ]

  return orderedIds.flatMap((id) => {
    const baseValue = baseMap.get(id)
    const localValue = localMap.get(id)
    const remoteValue = remoteMap.get(id)

    if (!localValue) {
      // 本地相对基线删除时保留删除；仅远端新增时保留远端。
      return baseValue ? [] : remoteValue ? [remoteValue] : []
    }
    if (!remoteValue) {
      // 远端删除且本地未修改时保留删除；本地有新修改时避免静默丢失。
      return baseValue && isDeepEqual(localValue, baseValue) ? [] : [localValue]
    }
    return [mergeValue(baseValue, localValue, remoteValue)]
  })
}

const mergeValue = (base: unknown, local: unknown, remote: unknown): unknown => {
  if (isDeepEqual(local, base)) return remote
  if (isDeepEqual(remote, base) || isDeepEqual(local, remote)) return local

  if (Array.isArray(local) && Array.isArray(remote)) {
    const baseArray = Array.isArray(base) ? base : []
    const identified = [...baseArray, ...local, ...remote].every(isIdentifiedRecord)
    return identified
      ? mergeIdentifiedArray(baseArray, local, remote)
      : local
  }

  if (isRecord(local) && isRecord(remote)) {
    const baseRecord = isRecord(base) ? base : {}
    const keys = new Set([
      ...Object.keys(baseRecord),
      ...Object.keys(remote),
      ...Object.keys(local),
    ])
    return Object.fromEntries([...keys].flatMap((key) => {
      const localHasKey = Object.hasOwn(local, key)
      const remoteHasKey = Object.hasOwn(remote, key)
      const baseHasKey = Object.hasOwn(baseRecord, key)

      if (!localHasKey) {
        return baseHasKey ? [] : remoteHasKey ? [[key, remote[key]]] : []
      }
      if (!remoteHasKey) {
        return baseHasKey ? [] : [[key, local[key]]]
      }
      return [[key, mergeValue(baseRecord[key], local[key], remote[key])]]
    }))
  }

  // 同一标量被两端同时修改时，以当前设备的显式操作为准。
  return local
}

/** 将当前标签页相对基线的修改合并进数据库中的最新 Profile。 */
export const mergeDesktopProfiles = (
  base: DesktopProfile,
  local: DesktopProfile,
  remote: DesktopProfile,
): DesktopProfile => mergeValue(base, local, remote) as DesktopProfile
