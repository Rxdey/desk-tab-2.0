/** 按同步清单恢复资源 MIME，避免 WebDAV 的通用响应类型破坏 SVG 等严格类型资源。 */
export const restoreSyncAssetMimeType = (
  blob: Blob,
  declaredMimeType: string,
) => {
  const mimeType =
    declaredMimeType.trim() || blob.type || 'application/octet-stream'
  return blob.type === mimeType
    ? blob
    : blob.slice(0, blob.size, mimeType)
}
