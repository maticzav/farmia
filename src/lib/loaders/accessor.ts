import { ExhaustiveSwitchCheck } from '../types'

export type ComponentType = 'float' | 'int'
export type ComponentSize = 1 | 2 | 4

/**
 * An object describing the number and the format of data elements stored in a binary buffer.
 */
export class Accessor {
  private _offsetInElements: number
  private _strideInElements: number
  private _componentCount: number

  private _view:
    | Float32Array<ArrayBuffer>
    | Uint32Array<ArrayBuffer>
    | Int8Array<ArrayBuffer>
    | Int16Array<ArrayBuffer>
    | Int32Array<ArrayBuffer>
    | Uint8Array<ArrayBuffer>
    | Uint16Array<ArrayBuffer>

  private _normalize: (x: number) => number
  private _denormalize: (x: number) => number

  readonly count: number

  constructor({
    buffer,
    offset,
    stride,
    //
    viewLength,
    viewOffset,
    //
    componentType,
    componentSize,
    componentSigned,
    componentNormalized,
    componentCount,
  }: {
    buffer: ArrayBuffer
    offset: number
    stride: number
    //
    viewLength: number | undefined
    viewOffset: number
    //
    componentCount: number
    componentType: ComponentType
    componentSize: ComponentSize
    componentSigned: boolean
    componentNormalized: boolean
  }) {
    const viewType = getViewType({
      componentSigned,
      componentSize,
      componentType,
    })

    this._offsetInElements = offset / viewType.BYTES_PER_ELEMENT
    this._strideInElements = stride / viewType.BYTES_PER_ELEMENT
    this._componentCount = componentCount

    if (viewLength !== undefined) {
      this._view = new viewType(buffer, viewOffset, viewLength / viewType.BYTES_PER_ELEMENT)
    } else {
      this._view = new viewType(buffer, viewOffset)
    }

    this._normalize = getNormalizer({
      componentType,
      componentSize,
      componentSigned,
      componentNormalized,
    })

    this._denormalize = getDenormalizer({
      componentType,
      componentSize,
      componentSigned,
      componentNormalized,
    })

    this.count = Math.floor((this._view.length - this._offsetInElements) / this._strideInElements)
  }

  get(index: number) {
    const start = index * this._strideInElements + this._offsetInElements
    const end = start + this._componentCount

    return [...this._view.slice(start, end)].map(this._normalize)
  }

  set(index: number, value: number[]) {
    const start = index * this._strideInElements + this._offsetInElements

    this._view.set(value.map(this._denormalize), start)
  }
}

// Utils ---------------------------------------------------------------------

function getViewType({
  componentType,
  componentSize,
  componentSigned,
}: {
  componentType: ComponentType
  componentSize: ComponentSize
  componentSigned: boolean
}) {
  switch (componentType) {
    case 'float':
      if (componentSize === 4) {
        return Float32Array
      }

      throw new Error(`Unsupported float size ${String(componentSize)}!`)
    case 'int':
      if (componentSigned) {
        switch (componentSize) {
          case 1:
            return Int8Array
          case 2:
            return Int16Array
          case 4:
            return Int32Array
          default:
            throw new ExhaustiveSwitchCheck(componentSize)
        }
      } else {
        switch (componentSize) {
          case 1:
            return Uint8Array
          case 2:
            return Uint16Array
          case 4:
            return Uint32Array
          default:
            throw new ExhaustiveSwitchCheck(componentSize)
        }
      }

    default:
      throw new ExhaustiveSwitchCheck(componentType)
  }
}

function getNormalizer({
  componentType,
  componentSize,
  componentSigned,
  componentNormalized,
}: {
  componentType: ComponentType
  componentSize: ComponentSize
  componentSigned: boolean
  componentNormalized: boolean
}) {
  if (!componentNormalized || componentType === 'float') {
    return (x: number) => x
  }

  const multiplier = componentSigned ? 2 ** (componentSize * 8 - 1) - 1 : 2 ** (componentSize * 8) - 1

  return (x: number) => Math.max(x / multiplier, -1)
}

function getDenormalizer({
  componentType,
  componentSize,
  componentSigned,
  componentNormalized,
}: {
  componentType: ComponentType
  componentSize: ComponentSize
  componentSigned: boolean
  componentNormalized: boolean
}) {
  if (!componentNormalized || componentType === 'float') {
    return (x: number) => x
  }

  const multiplier = componentSigned ? 2 ** (componentSize * 8 - 1) - 1 : 2 ** (componentSize * 8) - 1

  const min = componentSigned ? -1 : 0
  const max = 1

  return (x: number) => Math.floor(0.5 + multiplier * Math.min(Math.max(x, min), max))
}

/**
 * Parses the data format in buffer layout spec.
 */
export function parseFormat(format: GPUVertexFormat): {
  componentCount: number
  componentType: ComponentType
  componentSize: ComponentSize
  componentSigned: boolean
  componentNormalized: boolean
} {
  const regex = /(?<type>float|((?<sign>u|s)(?<norm>int|norm)))(?<bits>\d+)x(?<count>\d+)/
  const groups = regex.exec(format)?.groups

  if (!groups) {
    throw new Error(`Invalid type format provided "${format}"!`)
  }

  return {
    componentType: groups.type === 'float' ? 'float' : 'int',
    componentNormalized: groups.norm === 'norm',
    componentSigned: groups.sign === 's',
    componentSize: (Number(groups.bits) / 8) as ComponentSize,
    componentCount: Number(groups.count),
  }
}
