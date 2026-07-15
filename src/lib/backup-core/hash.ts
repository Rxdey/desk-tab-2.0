const toHex = (bytes: Uint8Array) =>
  Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')

/** 计算 Blob 的 SHA-256，小于当前单个壁纸上限时逐个处理。 */
export const hashBlob = async (blob: Blob) => {
  const digest = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return toHex(new Uint8Array(digest))
}

/** 计算 UTF-8 文本的 SHA-256。 */
export const hashText = async (value: string) =>
  hashBlob(new Blob([value], { type: 'application/json' }))

/** 获取 UTF-8 文本字节长度。 */
export const getTextByteLength = (value: string) => new TextEncoder().encode(value).byteLength

