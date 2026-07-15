import type {
  DesktopGridConfig,
  DesktopIconStyleConfig,
  DesktopItem,
  DesktopMaskConfig,
  DesktopPanel,
  DesktopFolderSizePreset,
  DesktopDisplayConfig,
  DesktopProfile,
  DesktopShortcutSizePreset,
  DesktopSearchBarConfig,
  DesktopWallpaperConfig,
  SearchEngineItem,
} from '@/types/desktop'

/** 默认时间戳。默认示例数据用 0，方便识别为内置初始数据。 */
export const DEFAULT_TIMESTAMP = 0

/** 桌面档案数据结构版本。后续持久化/导入导出迁移时以它为准。 */
export const DESKTOP_PROFILE_SCHEMA_VERSION = 3

/** 默认桌面档案 ID。 */
export const DEFAULT_PROFILE_ID = 'local-default'

/** 默认桌面档案名称。 */
export const DEFAULT_PROFILE_NAME = '默认桌面'

/** 默认首页面板 ID。运行时交互 store 会用它作为初始 activePanelId。 */
export const DEFAULT_PANEL_ID = 'panel-home'

/** 拖拽时临时空桌面的 ID 前缀。 */
export const DRAG_SCRATCH_PANEL_PREFIX = 'panel-drag-scratch'

/** 新建文件夹的默认名称。 */
export const DEFAULT_FOLDER_TITLE = '新建文件夹'

/** 桌面文件夹默认背景色。 */
export const DEFAULT_FOLDER_ICON_BACKGROUND = 'rgba(255,255,255,0.38)'

/** 图片/上传图标内容区域的默认内圆角。 */
export const DEFAULT_ICON_INNER_RADIUS = 14

/** 桌面导航图标尺寸预设，值为网格 footprint。 */
export const DESKTOP_SHORTCUT_SIZE_PRESETS: Array<{
  /** 预设唯一标识。 */
  id: DesktopShortcutSizePreset
  /** 展示名称。 */
  label: string
  /** 占用列数。 */
  spanX: number
  /** 占用行数。 */
  spanY: number
}> = [
  { id: '1x1', label: '1x1', spanX: 1, spanY: 1 },
  { id: '1x2', label: '1x2', spanX: 1, spanY: 2 },
  { id: '2x1', label: '2x1', spanX: 2, spanY: 1 },
  { id: '2x2', label: '2x2', spanX: 2, spanY: 2 },
  { id: '4x2', label: '4x2', spanX: 4, spanY: 2 },
]

/** 桌面文件夹尺寸预设。第一版不开放 4x2，避免横向半展开交互过重。 */
export const DESKTOP_FOLDER_SIZE_PRESETS: Array<{
  /** 预设唯一标识。 */
  id: DesktopFolderSizePreset
  /** 展示名称。 */
  label: string
  /** 占用列数。 */
  spanX: number
  /** 占用行数。 */
  spanY: number
}> = [
  { id: '1x1', label: '1x1', spanX: 1, spanY: 1 },
  { id: '2x1', label: '2x1', spanX: 2, spanY: 1 },
  { id: '1x2', label: '1x2', spanX: 1, spanY: 2 },
  { id: '2x2', label: '2x2', spanX: 2, spanY: 2 },
]

/** 快捷导航图标尺寸预设，值为单元格可用区域比例。 */
export const DESKTOP_ICON_SIZE_PRESET_RATIO = {
  small: 0.6,
  medium: 0.75,
  large: 0.85,
}

/** 快捷导航默认标签间距，单位 px。 */
export const DEFAULT_ICON_LABEL_GAP = 8

/** 桌面网格默认配置。 */
export const DEFAULT_GRID_CONFIG: DesktopGridConfig = {
  /** 默认 8 列。 */
  column: 8,
  /** 默认 4 行。 */
  row: 4,
  /** 每页桌面内容宽度，单位 px。 */
  pageWidth: 1000,
  /** 搜索框和桌面网格之间的距离，单位 px。 */
  searchGap: 56,
  /** 默认图标视觉尺寸比例。 */
  iconSizeRatio: DESKTOP_ICON_SIZE_PRESET_RATIO.large,
  /** 默认图标在垂直可用区域内居中。 */
  iconVerticalAlign: 0.5,
  /** 默认标签占位高度，单位 px。 */
  labelHeight: 18,
  /** 默认图标与标签间距，单位 px。 */
  labelGap: DEFAULT_ICON_LABEL_GAP,
  /** 默认显示图标标签。 */
  showLabel: true,
}

/** 搜索框默认配置。 */
export const DEFAULT_SEARCH_BAR_CONFIG: DesktopSearchBarConfig = {
  /** 默认显示搜索框。 */
  visible: true,
  /** 搜索框距顶部位置，单位 vh。 */
  topVh: 20,
  /** 搜索框最大宽度，单位 px。 */
  width: 540,
  /** 搜索框高度，单位 px。 */
  height: 48,
  /** 搜索框圆角，单位 px。 */
  radius: 24,
  /** 默认搜索引擎。 */
  engineId: 'bing',
}

/** 默认搜索引擎。内置引擎允许禁用，不允许编辑和删除。 */
export const DEFAULT_SEARCH_ENGINES: SearchEngineItem[] = [
  {
    id: 'bing',
    name: 'Bing',
    url: 'https://www.bing.com/search?q=%s',
    icon: {
      source: 'url',
      value: '/img/engine/bing.ico',
      background: 'transparent',
      radius: 10,
      shadow: false,
    },
    enabled: true,
    readonly: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'google',
    name: 'Google',
    url: 'https://www.google.com/search?q=%s',
    icon: {
      source: 'url',
      value: '/img/engine/google.ico',
      background: 'transparent',
      radius: 10,
      shadow: false,
    },
    enabled: true,
    readonly: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'duckduckgo',
    name: 'DuckDuckGo',
    url: 'https://duckduckgo.com/?q=%s',
    icon: {
      source: 'url',
      value: '/img/engine/duckduckgo.ico',
      background: 'transparent',
      radius: 10,
      shadow: false,
    },
    enabled: true,
    readonly: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
  {
    id: 'baidu',
    name: '百度',
    url: 'https://www.baidu.com/s?wd=%s',
    icon: {
      source: 'url',
      value: '/img/engine/baidu.ico',
      background: 'transparent',
      radius: 10,
      shadow: false,
    },
    enabled: true,
    readonly: true,
    createdAt: DEFAULT_TIMESTAMP,
    updatedAt: DEFAULT_TIMESTAMP,
  },
]

/** 桌面遮罩默认配置。 */
export const DEFAULT_MASK_CONFIG: DesktopMaskConfig = {
  /** 遮罩浓度，0-100。 */
  opacity: 28,
  /** 默认普通纯色遮罩。 */
  type: 'radial-gradient',
  /** 径向遮罩默认尺寸。 */
  radialSize: 'farthest-side',
}

/** 默认壁纸 ID。 */
export const DEFAULT_WALLPAPER_ID = 'wallpaper-default'

/** 壁纸上传限制。 */
export const DEFAULT_WALLPAPER_UPLOAD_LIMITS = {
  /** 本地视频壁纸最大体积，单位 byte。 */
  videoMaxBytes: 100 * 1024 * 1024,
  /** 本地视频壁纸允许的扩展名。 */
  videoExtensions: ['mp4', 'webm'],
  /** 本地视频壁纸允许的 MIME 类型。 */
  videoMimeTypes: ['video/mp4', 'video/webm'],
} as const

/** 桌面壁纸默认配置。图片、视频、网页渲染都会读取这里的全局默认参数。 */
export const DEFAULT_WALLPAPER_CONFIG: DesktopWallpaperConfig = {
  items: {
    [DEFAULT_WALLPAPER_ID]: {
      id: DEFAULT_WALLPAPER_ID,
      name: '默认壁纸',
      kind: 'image',
      source: 'builtin',
      url: '/image/background.png',
      origin: 'builtin',
      readonly: true,
      createdAt: DEFAULT_TIMESTAMP,
      updatedAt: DEFAULT_TIMESTAMP,
    },
  },
  strategy: {
    activeId: DEFAULT_WALLPAPER_ID,
    mode: 'single',
    playlist: {
      ids: [],
      switchMode: 'manual',
      intervalMs: 5 * 60 * 1000,
    },
  },
  defaults: {
    image: {
      fit: 'cover',
      position: 'center',
      repeat: 'no-repeat',
      blur: 0,
      background: '#000000',
    },
    video: {
      fit: 'cover',
      zoom: 1,
      blur: 0,
      muted: true,
      loop: true,
      volume: 1,
      playbackRate: 1,
    },
    web: {
      zoom: 1,
      allowAudio: false,
      allowInteraction: true,
      sandbox: 'restricted',
    },
  },
}

/** 桌面图标全局默认外观。 */
export const DEFAULT_ICON_STYLE_CONFIG: DesktopIconStyleConfig = {
  /** 图标默认圆角比例，0.5 表示基于短边的最大圆角。 */
  radiusRatio: 0.5,
  /** 图标默认透明度，0-100。 */
  opacity: 100,
  /** 默认使用白色标签和深色投影。 */
  invertLabelColor: false,
}

/** 默认桌面显示模式。 */
export const DEFAULT_DISPLAY_CONFIG: DesktopDisplayConfig = {
  immersiveMode: false,
}

/** 默认首页快捷方式。 */
export const createDefaultHomeItems = (): DesktopItem[] => [
  // {
  //   id: 'shortcut-github',
  //   type: 'shortcut',
  //   title: 'GitHub',
  //   href: 'https://github.com',
  //   icon: {
  //     source: 'text',
  //     value: 'G',
  //     color: '#ffffff',
  //     background: '#24292f',
  //     radius: 22,
  //   },
  //   createdAt: DEFAULT_TIMESTAMP,
  //   updatedAt: DEFAULT_TIMESTAMP,
  // },
  // {
  //   id: 'shortcut-bilibili',
  //   type: 'shortcut',
  //   title: 'Bilibili',
  //   href: 'https://www.bilibili.com',
  //   icon: {
  //     source: 'text',
  //     value: 'B',
  //     color: '#ffffff',
  //     background: '#00a1d6',
  //     radius: 22,
  //   },
  //   createdAt: DEFAULT_TIMESTAMP,
  //   updatedAt: DEFAULT_TIMESTAMP,
  // },
  // {
  //   id: 'shortcut-youtube',
  //   type: 'shortcut',
  //   title: 'YouTube',
  //   href: 'https://www.youtube.com',
  //   icon: {
  //     source: 'text',
  //     value: 'Y',
  //     color: '#ffffff',
  //     background: '#ff0033',
  //     radius: 22,
  //   },
  //   createdAt: DEFAULT_TIMESTAMP,
  //   updatedAt: DEFAULT_TIMESTAMP,
  // },
  // {
  //   id: 'shortcut-notion',
  //   type: 'shortcut',
  //   title: 'Notion',
  //   href: 'https://www.notion.so',
  //   icon: {
  //     source: 'text',
  //     value: 'N',
  //     color: '#111111',
  //     background: '#f4f4f5',
  //     radius: 22,
  //   },
  //   createdAt: DEFAULT_TIMESTAMP,
  //   updatedAt: DEFAULT_TIMESTAMP,
  // },
  // {
  //   id: 'shortcut-figma',
  //   type: 'shortcut',
  //   title: 'Figma',
  //   href: 'https://www.figma.com',
  //   icon: {
  //     source: 'text',
  //     value: 'F',
  //     color: '#ffffff',
  //     background: '#a259ff',
  //     radius: 22,
  //   },
  //   createdAt: DEFAULT_TIMESTAMP,
  //   updatedAt: DEFAULT_TIMESTAMP,
  // },
  // {
  //   id: 'shortcut-random',
  //   type: 'shortcut',
  //   title: '任意位置',
  //   href: 'https://example.com',
  //   icon: {
  //     source: 'text',
  //     value: 'R',
  //     color: '#ffffff',
  //     background: '#16a34a',
  //     radius: 22,
  //   },
  //   createdAt: DEFAULT_TIMESTAMP,
  //   updatedAt: DEFAULT_TIMESTAMP,
  // },
  // {
  //   id: 'shortcut-docs',
  //   type: 'shortcut',
  //   title: 'Docs',
  //   href: 'https://developer.chrome.com/docs/extensions',
  //   icon: {
  //     source: 'text',
  //     value: 'D',
  //     color: '#ffffff',
  //     background: '#0f766e',
  //     radius: 22,
  //   },
  //   createdAt: DEFAULT_TIMESTAMP,
  //   updatedAt: DEFAULT_TIMESTAMP,
  // },
]

/** 默认首页面板。 */
export const createDefaultHomePanel = (): DesktopPanel => ({
  id: DEFAULT_PANEL_ID,
  name: '主页',
  items: createDefaultHomeItems(),
  positions: {
    // 'shortcut-github': { id: 'shortcut-github', x: 0, y: 0, spanX: 1, spanY: 1 },
    // 'shortcut-bilibili': { id: 'shortcut-bilibili', x: 1, y: 0, spanX: 1, spanY: 1 },
    // 'shortcut-youtube': { id: 'shortcut-youtube', x: 2, y: 0, spanX: 1, spanY: 1 },
    // 'shortcut-notion': { id: 'shortcut-notion', x: 4, y: 0, spanX: 1, spanY: 1 },
    // 'shortcut-figma': { id: 'shortcut-figma', x: 5, y: 0, spanX: 1, spanY: 1 },
    // 'shortcut-random': { id: 'shortcut-random', x: 3, y: 2, spanX: 1, spanY: 1 },
    // 'shortcut-docs': { id: 'shortcut-docs', x: 6, y: 0, spanX: 1, spanY: 1 },
  },
})

/** 默认工具页。 */
export const createDefaultToolsPanel = (): DesktopPanel => ({
  id: 'panel-tools',
  name: '工具',
  items: [
    {
      id: 'shortcut-chatgpt',
      type: 'shortcut',
      title: 'ChatGPT',
      href: 'https://chatgpt.com',
      icon: {
        source: 'text',
        value: 'AI',
        color: '#ffffff',
        background: '#10a37f',
        radius: 22,
      },
      createdAt: DEFAULT_TIMESTAMP,
      updatedAt: DEFAULT_TIMESTAMP,
    },
    {
      id: 'shortcut-chrome-store',
      type: 'shortcut',
      title: '扩展商店',
      href: 'https://chromewebstore.google.com',
      icon: {
        source: 'text',
        value: 'C',
        color: '#ffffff',
        background: '#fbbc05',
        radius: 22,
      },
      createdAt: DEFAULT_TIMESTAMP,
      updatedAt: DEFAULT_TIMESTAMP,
    },
  ],
  positions: {
    'shortcut-chatgpt': { id: 'shortcut-chatgpt', x: 0, y: 0, spanX: 1, spanY: 1 },
    'shortcut-chrome-store': {
      id: 'shortcut-chrome-store',
      x: 1,
      y: 0,
      spanX: 1,
      spanY: 1,
    },
  },
})

/** 克隆默认搜索引擎，避免运行时误改默认常量。 */
export const cloneDefaultSearchEngines = (): SearchEngineItem[] =>
  DEFAULT_SEARCH_ENGINES.map((engine) => ({
    ...engine,
    icon: { ...engine.icon },
  }))

/** 克隆默认壁纸配置，避免运行时误改默认常量。 */
export const cloneDefaultWallpaperConfig = (): DesktopWallpaperConfig =>
  JSON.parse(JSON.stringify(DEFAULT_WALLPAPER_CONFIG)) as DesktopWallpaperConfig

/** 创建完整默认桌面档案。 */
export const createDefaultProfile = (): DesktopProfile => ({
  id: DEFAULT_PROFILE_ID,
  schemaVersion: DESKTOP_PROFILE_SCHEMA_VERSION,
  name: DEFAULT_PROFILE_NAME,
  grid: { ...DEFAULT_GRID_CONFIG },
  searchBar: { ...DEFAULT_SEARCH_BAR_CONFIG },
  searchEngines: cloneDefaultSearchEngines(),
  mask: { ...DEFAULT_MASK_CONFIG },
  display: { ...DEFAULT_DISPLAY_CONFIG },
  wallpaper: cloneDefaultWallpaperConfig(),
  iconStyle: { ...DEFAULT_ICON_STYLE_CONFIG },
  panels: [createDefaultHomePanel()],
  updatedAt: Date.now(),
})
