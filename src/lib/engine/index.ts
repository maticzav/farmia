import { mat4 } from 'gl-matrix'

import SHADER_CODE from './shader.wgsl?raw'

/**
 * Sets up a new rendering engine.
 */
export async function createEngine({ canvas }: { canvas: HTMLCanvasElement }) {
  const adapter = await navigator.gpu.requestAdapter()
  const device = await adapter?.requestDevice()

  const format = navigator.gpu.getPreferredCanvasFormat()

  if (!device) {
    throw new Error('Could not find CANVAS element in HTML!')
  }

  const context = canvas.getContext('webgpu')
  if (!context) {
    throw new Error('Could not get WebGPU context!')
  }

  context.configure({ device: device, format: format })

  const module = device.createShaderModule({ code: SHADER_CODE })

  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: {
      module,
      buffers: [vertexBufferLayout],
    },
    fragment: {
      module,
      targets: [{ format: format }],
    },
    depthStencil: {
      format: 'depth24plus',
      depthWriteEnabled: true,
      depthCompare: 'less',
    },
  })

  return new Engine({
    canvas,
    device,
    context,
  })
}

export class Engine {
  private _canvas: HTMLCanvasElement

  private _device: GPUDevice
  private _context: GPUCanvasContext

  constructor({
    canvas,
    device,
    context,
  }: {
    canvas: HTMLCanvasElement
    device: GPUDevice
    context: GPUCanvasContext

    objects: TObject[]
  }) {
    this._canvas = canvas
    this._context = context
    this._device = device
  }
}
