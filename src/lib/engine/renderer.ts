import { mat4, vec3 } from 'gl-matrix'

import { getCameraProjectionMatrix, type Material, type Mesh } from '../core/component.js'
import type { Entity } from '../core/entity.js'
import { getGlobalModelMatrix } from '../core/scene.js'
import type { Vertex } from '../core/types.js'
import { Accessor, parseFormat } from '../loaders/accessor.js'

import SHADER from './shader.wgsl?raw'

import type { CustomGPUVertexBufferLayout } from './types.js'

// Layout --------------------------------------------------------------------

const VERTEX_BUFFER_LAYOUT: CustomGPUVertexBufferLayout = {
  arrayStride: (3 + 2 + 3) * 4,
  attributes: [
    {
      name: 'position',
      shaderLocation: 0,
      offset: 0,
      format: 'float32x3',
    },
    {
      name: 'texcoords',
      shaderLocation: 1,
      offset: 3 * 4,
      format: 'float32x2',
    },
    {
      name: 'normal',
      shaderLocation: 2,
      offset: (3 + 2) * 4,
      format: 'float32x3',
    },
  ],
}

// API -----------------------------------------------------------------------

/**
 * Sets up device, adapter and initializes a renderer.
 */
export async function createRendererEngine({ canvas }: { canvas: HTMLCanvasElement }): Promise<Renderer> {
  const format = navigator.gpu.getPreferredCanvasFormat()

  const adapter = await navigator.gpu.requestAdapter()
  const device = await adapter?.requestDevice()

  if (device == null) {
    throw new Error('Could not get GPU device!')
  }

  const context = canvas.getContext('webgpu')

  if (context == null) {
    throw new Error('Could not get WebGPU context!')
  }

  context.configure({ device, format })

  const module = device.createShaderModule({ code: SHADER })

  const pipeline = await device.createRenderPipelineAsync({
    layout: 'auto',
    vertex: {
      module,
      buffers: [VERTEX_BUFFER_LAYOUT],
    },
    fragment: {
      module,
      targets: [{ format }],
    },
    depthStencil: {
      format: 'depth24plus',
      depthWriteEnabled: true,
      depthCompare: 'less',
    },
    multisample: {
      // count: 4,
    },
  })

  return new Renderer({ canvas, device, context, format, pipeline })
}

// Renderer ------------------------------------------------------------------

interface CameraGPUObject {
  uniform: GPUBuffer
  bindGroup: GPUBindGroup
}

interface LightGPUObject {
  uniform: GPUBuffer
  bindGroup: GPUBindGroup
}

interface EntityGPUObject {
  uniform: GPUBuffer
  bindGroup: GPUBindGroup
}

interface MaterialGPUObject {
  uniform: GPUBuffer
  bindGroup: GPUBindGroup
}

interface MeshGPUObject {
  vertexBuffer: GPUBuffer
  indexBuffer: GPUBuffer
}

export class Renderer {
  private _canvas: HTMLCanvasElement

  private _format: GPUTextureFormat
  private _context: GPUCanvasContext
  private _device: GPUDevice

  private _pipeline: GPURenderPipeline

  // Cache

  // NOTE: We preserve GPU bindings between renders and store their references here.

  private _entities: WeakMap<Entity, EntityGPUObject>
  private _meshes: WeakMap<Mesh, MeshGPUObject>
  private _materials: WeakMap<Material, MaterialGPUObject>

  private _samplers: WeakMap<GPUSamplerDescriptor, GPUSampler>
  private _images: WeakMap<ImageBitmap, GPUTexture>

  private _camera: CameraGPUObject | null
  private _light: LightGPUObject | null

  private _depthTexture: GPUTexture

  //

  constructor({
    canvas,
    device,
    context,
    format,
    pipeline,
  }: {
    canvas: HTMLCanvasElement
    device: GPUDevice
    context: GPUCanvasContext
    format: GPUTextureFormat
    pipeline: GPURenderPipeline
  }) {
    this._canvas = canvas

    this._device = device
    this._context = context
    this._format = format

    this._pipeline = pipeline

    //

    this._entities = new WeakMap()
    this._meshes = new WeakMap()
    this._materials = new WeakMap()

    this._images = new WeakMap()
    this._samplers = new WeakMap()

    this._camera = null
    this._light = null

    this._depthTexture = device.createTexture({
      format: 'depth24plus',
      size: [this._canvas.width, this._canvas.height],
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    })

    //
  }

  // Preparations
  // NOTE: Prepare method prepare values on the GPU.

  private prepareCamera(): CameraGPUObject {
    if (this._camera) {
      return this._camera
    }

    const uniform = this._device.createBuffer({
      size: 128,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })

    const bindGroup = this._device.createBindGroup({
      layout: this._pipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: uniform }],
    })

    this._camera = { uniform, bindGroup }
    return { uniform, bindGroup }
  }

  private prepareLight(): LightGPUObject {
    if (this._light) {
      return this._light
    }

    const uniform = this._device.createBuffer({
      size: (4 + 4) * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })

    const bindGroup = this._device.createBindGroup({
      layout: this._pipeline.getBindGroupLayout(3),
      entries: [{ binding: 0, resource: uniform }],
    })

    this._light = { uniform, bindGroup }
    return { uniform, bindGroup }
  }

  private prepareEntity(entity: Entity): EntityGPUObject {
    const cache = this._entities.get(entity)
    if (cache) {
      return cache
    }

    const uniform = this._device.createBuffer({
      size: 128,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })

    const bindGroup = this._device.createBindGroup({
      layout: this._pipeline.getBindGroupLayout(1),
      entries: [{ binding: 0, resource: uniform }],
    })

    const object: EntityGPUObject = { uniform, bindGroup }
    this._entities.set(entity, object)

    return object
  }

  private prepareImage(image: ImageBitmap): GPUTexture {
    const cache = this._images.get(image)
    if (cache) {
      return cache
    }

    const texture = this._device.createTexture({
      format: 'rgba8unorm',
      size: [image.width, image.height],
      mipLevelCount: 1,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
    })

    this._device.queue.copyExternalImageToTexture(
      //
      { source: image, flipY: false },
      { texture, origin: [0, 0] },
      [image.width, image.height],
    )

    this._images.set(image, texture)

    return texture
  }

  private prepareSampler(sampler: GPUSamplerDescriptor): GPUSampler {
    const cache = this._samplers.get(sampler)
    if (cache) {
      return cache
    }

    const gpuSampler = this._device.createSampler(sampler)

    this._samplers.set(sampler, gpuSampler)
    return gpuSampler
  }

  private prepareMaterial(material: Material): MaterialGPUObject {
    const cache = this._materials.get(material)
    if (cache) {
      return cache
    }

    const gpuTexture = this.prepareImage(material.baseTexture.image)
    const gpuSampler = this.prepareSampler(material.baseTexture.sampler)

    const uniform = this._device.createBuffer({
      size: 4 * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })

    const bindGroup = this._device.createBindGroup({
      layout: this._pipeline.getBindGroupLayout(2),
      entries: [
        { binding: 0, resource: uniform },
        { binding: 1, resource: gpuTexture },
        { binding: 2, resource: gpuSampler },
      ],
    })

    this._materials.set(material, { bindGroup, uniform })
    return { bindGroup, uniform }
  }

  /**
   * Initializes a new buffer for a given data on the GPU.
   */
  private createBuffer({ data, usage }: { data: ArrayBuffer; usage: GPUFlagsConstant }) {
    const buffer = this._device.createBuffer({
      size: Math.ceil(data.byteLength / 4) * 4,
      mappedAtCreation: true,
      usage,
    })

    if (ArrayBuffer.isView(data)) {
      // TODO: Check this line again!
      // eslint-disable-next-line @typescript-eslint/ban-ts-comment
      // @ts-expect-error
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access
      new data.constructor(buffer.getMappedRange()).set(data)
    } else {
      new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data))
    }

    buffer.unmap()

    return buffer
  }

  private prepareMesh(mesh: Mesh): MeshGPUObject {
    const cache = this._meshes.get(mesh)
    if (cache) {
      return cache
    }

    const vertexBufferArrayBuffer = createVertexBuffer(mesh.vertices, VERTEX_BUFFER_LAYOUT)
    const vertexBuffer = this.createBuffer({
      data: vertexBufferArrayBuffer,
      usage: GPUBufferUsage.VERTEX,
    })

    const indexBufferArrayBuffer = new Uint32Array(mesh.indices).buffer
    const indexBuffer = this.createBuffer({
      data: indexBufferArrayBuffer,
      usage: GPUBufferUsage.INDEX,
    })

    this._meshes.set(mesh, { indexBuffer, vertexBuffer })
    return { vertexBuffer, indexBuffer }
  }

  // Renderers

  public render(entities: readonly Entity[], camera: Entity, light: Entity) {
    console.log(
      'RENDERING',
      this._canvas.width,
      this._canvas.height,
      this._depthTexture.width,
      this._depthTexture.height,
    )
    // NOTE: If dimensions change, we recreate the depth texture on the GPU!
    if (this._depthTexture.width !== this._canvas.width || this._depthTexture.height !== this._canvas.height) {
      this._depthTexture.destroy()

      this._depthTexture = this._device.createTexture({
        format: 'depth24plus',
        size: [this._canvas.width, this._canvas.height],
        usage: GPUTextureUsage.RENDER_ATTACHMENT,
      })
    }

    const encoder = this._device.createCommandEncoder()

    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this._context.getCurrentTexture(),
          clearValue: [0, 0, 0, 1],
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
      depthStencilAttachment: {
        view: this._depthTexture,
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
      },
    })

    pass.setPipeline(this._pipeline)

    // Camera

    const cameraComponent = camera.getComponentOfType('camera')
    if (!cameraComponent) {
      throw new Error(`Camera entity requires a Camera component!`)
    }

    // NOTE: We know that the movel matrix is invertible!
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    const viewMatrix = mat4.invert(mat4.create(), getGlobalModelMatrix(camera))!
    const projectionMatrix = getCameraProjectionMatrix(cameraComponent)

    const pCamera = this.prepareCamera()

    this._device.queue.writeBuffer(pCamera.uniform, 0, new Float32Array(viewMatrix))
    this._device.queue.writeBuffer(pCamera.uniform, 64, new Float32Array(projectionMatrix))
    pass.setBindGroup(0, pCamera.bindGroup)

    // Light

    const lightComponent = light.getComponentOfType('light')
    if (!lightComponent) {
      throw new Error(`Light entity requires a Light component!`)
    }

    const lightColor = vec3.scale(vec3.create(), lightComponent.color, 1 / 255)
    const lightDirection = vec3.normalize(vec3.create(), lightComponent.direction)

    const pLight = this.prepareLight()
    const lightColorArray = new Float32Array([lightColor[0], lightColor[1], lightColor[2], 0])
    const lightDirectionArray = new Float32Array([lightDirection[0], lightDirection[1], lightDirection[2], 0])
    this._device.queue.writeBuffer(pLight.uniform, 0, lightColorArray)
    this._device.queue.writeBuffer(pLight.uniform, 4 * 4, lightDirectionArray)
    pass.setBindGroup(3, pLight.bindGroup)

    for (const entity of entities) {
      const entityModelMatrix = getGlobalModelMatrix(entity)
      // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
      const entityNormalMatrix = mat4.normalFromMat4(mat4.create(), entityModelMatrix)!

      const pEntity = this.prepareEntity(entity)
      this._device.queue.writeBuffer(pEntity.uniform, 0, new Float32Array(entityModelMatrix))
      this._device.queue.writeBuffer(pEntity.uniform, 64, new Float32Array(entityNormalMatrix))
      pass.setBindGroup(1, pEntity.bindGroup)

      for (const model of entity.getComponentsOfType('model')) {
        for (const primitive of model.primitives) {
          // Material
          const pMaterial = this.prepareMaterial(primitive.material)
          const baseFactorArray = new Float32Array(primitive.material.baseFactor)
          this._device.queue.writeBuffer(pMaterial.uniform, 0, baseFactorArray)
          pass.setBindGroup(2, pMaterial.bindGroup)

          // Mesh
          const pMesh = this.prepareMesh(primitive.mesh)
          pass.setVertexBuffer(0, pMesh.vertexBuffer)
          pass.setIndexBuffer(pMesh.indexBuffer, 'uint32')

          pass.drawIndexed(primitive.mesh.indices.length)
        }
      }
    }

    pass.end()
    this._device.queue.submit([encoder.finish()])
  }
}

// Utils ---------------------------------------------------------------------

function createVertexBuffer(vertices: Vertex[], layout: CustomGPUVertexBufferLayout): ArrayBuffer {
  const buffer = new ArrayBuffer(layout.arrayStride * vertices.length)

  // NOTE: We create an accessor object for each item in the layout!
  const accessors = layout.attributes.map((a) => {
    const component = parseFormat(a.format)
    const accessor = new Accessor({
      buffer,
      stride: layout.arrayStride,
      viewOffset: 0,
      offset: a.offset,
      viewLength: undefined,
      ...component,
    })

    return accessor
  })

  for (let i = 0; i < vertices.length; i++) {
    const vertex = vertices[i]

    for (let j = 0; j < layout.attributes.length; j++) {
      const accessor = accessors[j]
      const attribute = layout.attributes[j].name

      // NOTE: This method updates the buffer instance we passed into accessor above!
      accessor.set(i, vertex[attribute])
    }
  }

  return buffer
}
