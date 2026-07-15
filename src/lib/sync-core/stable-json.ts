const normalizeJsonValue = (value: unknown): unknown => {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) {
    return value.map((item) =>
      normalizeJsonValue(item === undefined ? null : item),
    )
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
      .map(([key, item]) => [key, normalizeJsonValue(item)]),
  )
}

/** 按对象键稳定排序，避免属性插入顺序制造无意义版本。 */
export const stableStringify = (value: unknown) =>
  JSON.stringify(normalizeJsonValue(value))
