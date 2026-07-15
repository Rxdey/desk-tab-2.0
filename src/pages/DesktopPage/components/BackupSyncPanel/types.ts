export type CleanupUnusedAssetsResult =
  | {
      /** 是否清理成功。 */
      success: true
      /** 删除的无引用资源数量。 */
      removedCount: number
      /** 删除的无引用资源 ID。 */
      removedIds: string[]
    }
  | {
      /** 是否清理成功。 */
      success: false
      /** 失败原因。 */
      error: string
    }
