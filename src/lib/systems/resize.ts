interface Size {
  width: number
  height: number
}
interface NullableSize {
  width: number | null
  height: number | null
}

interface ResizeSystemOptions {
  canvas: HTMLCanvasElement
  resize?: (params: { displaySize: Size; canvasSize: Size }) => void
  resolutionFactor?: number
  minWidth?: number
  minHeight?: number
  maxWidth?: number
  maxHeight?: number
}

export class ResizeSystem {
  private canvas: HTMLCanvasElement
  private resize?: (params: { displaySize: Size; canvasSize: Size }) => void
  private resolutionFactor: number
  private minCanvasSize: Size
  private maxCanvasSize: Size
  private lastSize: NullableSize
  private _resizeFrame?: number

  constructor({
    canvas,
    resize,
    resolutionFactor = 1,
    minWidth = 1,
    minHeight = 1,
    maxWidth = Infinity,
    maxHeight = Infinity,
  }: ResizeSystemOptions) {
    this._resize = this._resize.bind(this)

    this.canvas = canvas
    this.resize = resize
    this.resolutionFactor = resolutionFactor
    this.minCanvasSize = {
      width: minWidth,
      height: minHeight,
    }
    this.maxCanvasSize = {
      width: maxWidth,
      height: maxHeight,
    }
    this.lastSize = {
      width: null,
      height: null,
    }
  }

  public start(): void {
    if (this._resizeFrame !== undefined) {
      return
    }
    this._resizeFrame = requestAnimationFrame(this._resize)
  }

  public stop(): void {
    if (this._resizeFrame === undefined) {
      return
    }

    cancelAnimationFrame(this._resizeFrame)
    this._resizeFrame = undefined
  }

  private _resize(): void {
    this._resizeFrame = requestAnimationFrame(this._resize)

    const displayRect = this.canvas.getBoundingClientRect()
    const { width, height } = displayRect

    if (this.lastSize.width === width && this.lastSize.height === height) {
      return
    }

    this.lastSize = {
      width,
      height,
    }

    const displaySize: Size = {
      width: width * window.devicePixelRatio,
      height: height * window.devicePixelRatio,
    }

    const unclampedSize: Size = {
      width: Math.round(displaySize.width * this.resolutionFactor),
      height: Math.round(displaySize.height * this.resolutionFactor),
    }

    const canvasSize: Size = {
      width: Math.min(Math.max(unclampedSize.width, this.minCanvasSize.width), this.maxCanvasSize.width),
      height: Math.min(Math.max(unclampedSize.height, this.minCanvasSize.height), this.maxCanvasSize.height),
    }

    console.log('RESIZING CANVAS', this.canvas.width, this.canvas.height, canvasSize.width, canvasSize.height)

    if (this.canvas.width !== canvasSize.width || this.canvas.height !== canvasSize.height) {
      this.canvas.width = canvasSize.width
      this.canvas.height = canvasSize.height
    }

    if (this.resize) {
      this.resize({ displaySize, canvasSize })
    }
  }
}
