import Viewer from 'viewerjs'
import 'viewerjs/dist/viewer.css'

type PreviewImageProps = {
    images: string[]
    index: number
}
const toolbar = {
    play: false,
    prev: true,
    next: true,
    zoomIn: true, // 启用放大按钮
    zoomOut: true, // 启用缩小按钮
    oneToOne: true, // 启用恢复原始比例按钮
    reset: true, // 启用重置按钮
    rotateLeft: true, // 启用向左旋转按钮
    rotateRight: true, // 启用向右旋转按钮
    flipHorizontal: true, // 启用水平翻转按钮
    flipVertical: true, // 启用垂直翻转按钮
}
const PreviewImage = ({ images, index = 0 }: PreviewImageProps) => {
    let wrap: HTMLDivElement | null = document.createElement('div')
    images.forEach((item) => {
        const image = new Image()
        image.src = item
        wrap!.appendChild(image)
    })
    const viewer = new Viewer(wrap, {
        inline: false,
        toolbar,
        zIndex: 9999999,
        initialViewIndex: index,
        navbar: false,
        hidden() {
            viewer.destroy()
            wrap = null
        },
    })
    viewer.show()
}

export default PreviewImage
