import { mat4, vec3, type Vec3Like } from 'gl-matrix'

import { getCameraProjectionMatrix, type Camera, type Light, type Material, type Mesh } from '../core/component.js'
import type { Entity } from '../core/entity.js'
import { getGlobalModelMatrix, getGlobalViewMatrix } from '../core/scene.js'
import type { Vertex } from '../core/types.js'
import { Accessor, parseFormat } from '../loaders/accessor.js'

import COLOR_PASS_SHADER from './colorPass.wgsl?raw'
import SHADOW_PASS_SHADER from './shadowPass.wgsl?raw'

import type { CustomGPUVertexBufferLayout } from './types.js'

export const UP: Vec3Like = [0, 1, 0]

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
export async function createRendererEngine({
  canvas,
  gpu,
}: {
  canvas: HTMLCanvasElement
  gpu: GPU
}): Promise<Renderer> {
  const format = gpu.getPreferredCanvasFormat()

  const adapter = await gpu.requestAdapter()
  const device = await adapter?.requestDevice()

  if (device == null) {
    throw new Error('Could not get GPU device!')
  }

  const context = canvas.getContext('webgpu')

  if (context == null) {
    throw new Error('Could not get WebGPU context!')
  }

  context.configure({ device, format })

  // Bind Groups

  const cameraBindGroupLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: { type: 'uniform' },
      },
    ],
  })

  const modelBindGroupLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: { type: 'uniform' },
      },
    ],
  })

  // Material bind group layout (Group 2)
  // Used only by color pipeline
  const materialBindGroupLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.FRAGMENT,
        buffer: { type: 'uniform' },
      },
      {
        binding: 1,
        visibility: GPUShaderStage.FRAGMENT,
        texture: { sampleType: 'float', viewDimension: '2d' },
      },
      {
        binding: 2,
        visibility: GPUShaderStage.FRAGMENT,
        sampler: { type: 'filtering' },
      },
    ],
  })

  // Light bind group layout (Group 3)
  // Used only by color pipeline
  const lightBindGroupLayout = device.createBindGroupLayout({
    entries: [
      {
        binding: 0,
        visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
        buffer: { type: 'uniform' },
      },
      {
        binding: 1,
        visibility: GPUShaderStage.FRAGMENT,
        texture: { sampleType: 'depth' },
      },
      {
        binding: 2,
        visibility: GPUShaderStage.FRAGMENT,
        sampler: { type: 'comparison' },
      },
    ],
  })

  // Shaders & Pipelines -----------------------------------------------------

  const colorPipelineLayout = device.createPipelineLayout({
    bindGroupLayouts: [
      //
      cameraBindGroupLayout,
      modelBindGroupLayout,
      materialBindGroupLayout,
      lightBindGroupLayout,
    ],
  })

  const colorPassModule = device.createShaderModule({ code: COLOR_PASS_SHADER })

  const colorPipeline = await device.createRenderPipelineAsync({
    layout: colorPipelineLayout,
    vertex: {
      module: colorPassModule,
      buffers: [VERTEX_BUFFER_LAYOUT],
    },
    fragment: {
      module: colorPassModule,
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

  const shadowPipelineLayout = device.createPipelineLayout({
    bindGroupLayouts: [
      //
      cameraBindGroupLayout,
      modelBindGroupLayout,
    ],
  })

  const shadowPassModule = device.createShaderModule({ code: SHADOW_PASS_SHADER })

  const shadowPipeline = await device.createRenderPipelineAsync({
    layout: shadowPipelineLayout,
    vertex: {
      module: shadowPassModule,
      buffers: [VERTEX_BUFFER_LAYOUT],
    },
    depthStencil: {
      format: 'depth24plus',
      depthWriteEnabled: true,
      depthCompare: 'less',
    },
  })

  return new Renderer({
    canvas,
    device,
    context,
    //
    colorPipeline,
    shadowPipeline,
    //
    cameraBindGroupLayout,
    modelBindGroupLayout,
    materialBindGroupLayout,
    lightBindGroupLayout,
  })
}

// Renderer ------------------------------------------------------------------

interface CameraGPUObject {
  uniform: GPUBuffer
  bindGroup: GPUBindGroup
}

interface LightGPUObject {
  uniform: GPUBuffer
  bindGroup: GPUBindGroup
  depthTexture: GPUTexture
  depthSampler: GPUSampler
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

  private _context: GPUCanvasContext
  private _device: GPUDevice

  private _colorPipeline: GPURenderPipeline
  private _shadowPipeline: GPURenderPipeline

  private _cameraBindGroupLayout: GPUBindGroupLayout
  private _modelBindGroupLayout: GPUBindGroupLayout
  private _materialBindGroupLayout: GPUBindGroupLayout
  private _lightBindGroupLayout: GPUBindGroupLayout

  // Cache

  // NOTE: We preserve GPU bindings between renders and store their references here.

  private _entities: WeakMap<Entity, EntityGPUObject>
  private _meshes: WeakMap<Mesh, MeshGPUObject>
  private _materials: WeakMap<Material, MaterialGPUObject>

  private _samplers: WeakMap<GPUSamplerDescriptor, GPUSampler>
  private _images: WeakMap<ImageBitmap, GPUTexture>

  private _cameras: WeakMap<Camera, CameraGPUObject>
  private _lights: WeakMap<Light, LightGPUObject>

  private _depthTexture: GPUTexture

  //

  constructor({
    canvas,
    device,
    context,
    //
    colorPipeline,
    shadowPipeline,
    //
    cameraBindGroupLayout,
    modelBindGroupLayout,
    materialBindGroupLayout,
    lightBindGroupLayout,
  }: {
    canvas: HTMLCanvasElement
    device: GPUDevice
    context: GPUCanvasContext
    //
    colorPipeline: GPURenderPipeline
    shadowPipeline: GPURenderPipeline
    //
    cameraBindGroupLayout: GPUBindGroupLayout
    modelBindGroupLayout: GPUBindGroupLayout
    materialBindGroupLayout: GPUBindGroupLayout
    lightBindGroupLayout: GPUBindGroupLayout
  }) {
    this._canvas = canvas

    this._device = device
    this._context = context

    this._colorPipeline = colorPipeline
    this._shadowPipeline = shadowPipeline

    this._cameraBindGroupLayout = cameraBindGroupLayout
    this._modelBindGroupLayout = modelBindGroupLayout
    this._materialBindGroupLayout = materialBindGroupLayout
    this._lightBindGroupLayout = lightBindGroupLayout

    //

    this._entities = new WeakMap()
    this._meshes = new WeakMap()
    this._materials = new WeakMap()

    this._images = new WeakMap()
    this._samplers = new WeakMap()

    this._cameras = new WeakMap()
    this._lights = new WeakMap()

    this._depthTexture = device.createTexture({
      format: 'depth24plus',
      size: [this._canvas.width, this._canvas.height],
      usage: GPUTextureUsage.RENDER_ATTACHMENT,
    })

    //
  }

  // Preparations
  // NOTE: Prepare method prepare values on the GPU.

  private prepareCamera(camera: Camera): CameraGPUObject {
    const cache = this._cameras.get(camera)
    if (cache) {
      return cache
    }

    const uniform = this._device.createBuffer({
      size: (4 * 4 + 4 * 4 + 4) * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })

    const bindGroup = this._device.createBindGroup({
      layout: this._cameraBindGroupLayout,
      entries: [{ binding: 0, resource: uniform }],
    })

    const object: CameraGPUObject = { uniform, bindGroup }
    this._cameras.set(camera, object)

    return object
  }

  private prepareLight(light: Light): LightGPUObject {
    const cache = this._lights.get(light)
    if (cache) {
      return cache
    }

    const uniform = this._device.createBuffer({
      size: (4 * 4 + 4 * 4 + 4 + 4) * 4,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    })

    const depthTexture = this._device.createTexture({
      format: 'depth24plus',
      size: light.resolution,
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING,
    })

    const depthSampler = this._device.createSampler({
      magFilter: 'linear',
      minFilter: 'linear',
      compare: 'less',
    })

    const bindGroup = this._device.createBindGroup({
      layout: this._lightBindGroupLayout,
      entries: [
        { binding: 0, resource: uniform },
        { binding: 1, resource: depthTexture.createView() },
        { binding: 2, resource: depthSampler },
      ],
    })

    const object: LightGPUObject = { uniform, bindGroup, depthTexture, depthSampler }
    this._lights.set(light, object)

    return object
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
      layout: this._modelBindGroupLayout,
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
      layout: this._materialBindGroupLayout,
      entries: [
        { binding: 0, resource: uniform },
        { binding: 1, resource: gpuTexture.createView() },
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
    // Shadows

    const cLight = light.getComponentOfTypeOrThrow('light')
    const pLight = this.prepareLight(cLight)
    const cLightCamera = light.getComponentOfTypeOrThrow('camera')
    const pLightCamera = this.prepareCamera(cLightCamera)

    const shadowSize = 100.0
    const shadowNear = 1
    const shadowFar = 1000

    const lightViewMatrix = getGlobalViewMatrix(light)
    const lightProjectionMatrix = mat4.orthoZO(
      mat4.create(),
      -shadowSize,
      shadowSize, // left, right
      -shadowSize,
      shadowSize,
      shadowNear,
      shadowFar,
    )

    {
      const encoder = this._device.createCommandEncoder()
      const pass = encoder.beginRenderPass({
        colorAttachments: [],
        depthStencilAttachment: {
          view: pLight.depthTexture.createView(),
          depthClearValue: 1,
          depthLoadOp: 'clear',
          depthStoreOp: 'store',
        },
      })
      pass.setPipeline(this._shadowPipeline)

      this._device.queue.writeBuffer(pLightCamera.uniform, 0, new Float32Array(lightViewMatrix))
      const projectionMatrixArray = new Float32Array(lightProjectionMatrix)
      this._device.queue.writeBuffer(pLightCamera.uniform, 64, projectionMatrixArray)
      pass.setBindGroup(0, pLightCamera.bindGroup)

      for (const entity of entities) {
        this.renderEntity(pass, entity)
      }

      pass.end()
      this._device.queue.submit([encoder.finish()])
    }

    // Color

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
        view: this._depthTexture.createView(),
        depthClearValue: 1,
        depthLoadOp: 'clear',
        depthStoreOp: 'discard',
      },
    })

    pass.setPipeline(this._colorPipeline)

    // Camera

    const cCamera = camera.getComponentOfTypeOrThrow('camera')

    const cameraViewMatrix = getGlobalViewMatrix(camera)
    const cameraProjectionMatrix = getCameraProjectionMatrix(cCamera)
    const cameraPosition = mat4.getTranslation(vec3.create(), getGlobalModelMatrix(camera))

    const pCamera = this.prepareCamera(cCamera)

    this._device.queue.writeBuffer(pCamera.uniform, 0, new Float32Array(cameraViewMatrix))
    this._device.queue.writeBuffer(pCamera.uniform, 64, new Float32Array(cameraProjectionMatrix))
    this._device.queue.writeBuffer(pCamera.uniform, 128, new Float32Array(cameraPosition))
    pass.setBindGroup(0, pCamera.bindGroup)

    // Light

    const lightColor = vec3.scale(vec3.create(), cLight.color, 1 / 255)
    const lightColorArray = new Float32Array([lightColor[0], lightColor[1], lightColor[2], 0])
    const lightPosition = mat4.getTranslation(vec3.create(), getGlobalModelMatrix(light))
    const lightPositionArray = new Float32Array([lightPosition[0], lightPosition[1], lightPosition[2], 0])

    this._device.queue.writeBuffer(pLight.uniform, 0, new Float32Array(lightViewMatrix))
    this._device.queue.writeBuffer(pLight.uniform, 4 * 4 * 4, new Float32Array(lightProjectionMatrix))
    this._device.queue.writeBuffer(pLight.uniform, 128, lightPositionArray)
    this._device.queue.writeBuffer(pLight.uniform, 144, lightColorArray)

    pass.setBindGroup(3, pLight.bindGroup)

    //

    for (const entity of entities) {
      this.renderEntity(pass, entity)
    }

    pass.end()
    this._device.queue.submit([encoder.finish()])
  }

  renderEntity(pass: GPURenderPassEncoder, entity: Entity) {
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
