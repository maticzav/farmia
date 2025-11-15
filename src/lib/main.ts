import './style.css'

import CODE from './shader.wgsl?raw'
import { vec4, vec3, mat4 } from 'gl-matrix'

// SETUP ---------------------------------------------------------------------

const FORMAT: GPUTextureFormat = 'bgra8unorm'

/**
 * Sets up GPU adapter, device and returns an initialized canvas and context instance.
 */
async function setup() {
  const CANVAS = document.querySelector('#app')

  const ADAPTER = await navigator.gpu.requestAdapter()
  const DEVICE = await ADAPTER?.requestDevice()

  if (!CANVAS || !(CANVAS instanceof HTMLCanvasElement) || !DEVICE) {
    throw new Error('Could not find CANVAS element in HTML!')
  }

  const CONTEXT = CANVAS.getContext('webgpu')
  if (!CONTEXT) {
    throw new Error('Could not get WebGPU context!')
  }

  CONTEXT.configure({
    device: DEVICE,
    format: FORMAT,
  })

  //

  const wood = await fetch(`/wood.png`)
    .then((res) => res.blob())
    .then((blob) => createImageBitmap(blob))

  const cloth = await fetch(`/fabric.png`)
    .then((res) => res.blob())
    .then((blob) => createImageBitmap(blob))

  const TEXTURES = {
    wood: wood,
    cloth: cloth,
  }

  //

  return { CANVAS, ADAPTER, DEVICE, CONTEXT, TEXTURES }
}

// CODE ----------------------------------------------------------------------

const { CANVAS, TEXTURES, DEVICE, CONTEXT } = await setup()

// NOTE: This is a here for debugging purposes!
CANVAS.style.backgroundColor = 'black'

// Render Pipeline -----------------------------------------------------------

const shader = DEVICE.createShaderModule({
  code: CODE,
})

// const BASE_BINDGROUP_LAYOUT = DEVICE.createBindGroupLayout({
//   entries: [],
// })

// const PIPELINE_LAYOUT = DEVICE.createPipelineLayout({
//   bindGroupLayouts: [BASE_BINDGROUP_LAYOUT],
// })

const pipeline = DEVICE.createRenderPipeline({
  vertex: {
    module: shader,
    buffers: [
      // Vertex Buffer
      {
        attributes: [
          {
            // POSITION
            shaderLocation: 0,
            format: 'float32x4',
            offset: 0,
          },
          {
            // TEX COORD
            shaderLocation: 1,
            format: 'float32x2',
            offset: 16,
          },
        ],
        arrayStride: (4 + 2) * 4,
      },
    ],
  },
  fragment: {
    module: shader,
    targets: [
      // NOTE: We have one target - canvas!
      { format: FORMAT },
    ],
  },
  depthStencil: {
    format: 'depth24plus',
    depthCompare: 'less',
    depthWriteEnabled: true,
  },
  layout: 'auto',
})

// Vertices

// prettier-ignore
const vertices = new Float32Array([
  -1, -1, -1, 1,   1, 0, //
  1, -1, -1, 1,    0, 1, //
  -1, 1, -1, 1,    1, 1,  //
  1, 1, -1, 1,     0, 0, //
  // 
  -1, -1, 1, 1,   1, 0, //
  1, -1, 1, 1,    0, 1, //
  -1, 1, 1, 1,    1, 1,  //
  1, 1, 1, 1,     0, 0, //
])

const vertexBuffer = DEVICE.createBuffer({
  size: vertices.byteLength,
  usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
})

DEVICE.queue.writeBuffer(vertexBuffer, 0, vertices)

// prettier-ignore
const indices = new Uint32Array([
  0, 1, 5,    5, 4, 0,
  1, 3, 7,    7, 5, 1,
  0, 2, 6,    6, 4, 0,
  2, 3, 7,    7, 6, 2,
  0, 1, 3,    3, 2, 0,
  4, 5, 7,    7, 6, 4
])

const indexBuffer = DEVICE.createBuffer({
  size: indices.byteLength,
  usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
})

DEVICE.queue.writeBuffer(indexBuffer, 0, indices)

// Depth Texture
// NOTE: If you don't add depth to the pipeline, the triangles just load in the
//       standard order, ignoring their overlay over each other.
const depthTexture = DEVICE.createTexture({
  size: [CANVAS.width, CANVAS.height],
  format: 'depth24plus',
  usage: GPUTextureUsage.RENDER_ATTACHMENT,
})

// Materials -----------------------------------------------------------------

const WOOD_TEXTURE = DEVICE.createTexture({
  size: [TEXTURES.wood.width, TEXTURES.wood.height],
  format: FORMAT,
  usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
})

DEVICE.queue.copyExternalImageToTexture(
  { source: TEXTURES.wood },
  { texture: WOOD_TEXTURE },
  {
    width: TEXTURES.wood.width,
    height: TEXTURES.wood.height,
  },
)

const CLOTH_TEXTURE = DEVICE.createTexture({
  size: [TEXTURES.cloth.width, TEXTURES.cloth.height],
  format: FORMAT,
  usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST | GPUTextureUsage.RENDER_ATTACHMENT,
})

DEVICE.queue.copyExternalImageToTexture(
  { source: TEXTURES.cloth },
  { texture: CLOTH_TEXTURE },
  {
    width: TEXTURES.cloth.width,
    height: TEXTURES.cloth.height,
  },
)

const SAMPLER = DEVICE.createSampler()

// Uniform -------------------------------------------------------------------

const UNIFORM_BUFFER = DEVICE.createBuffer({
  size: 4 * 4 * 4,
  usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
})

const bindGroup = DEVICE.createBindGroup({
  label: 'BIND GROUP',
  layout: pipeline.getBindGroupLayout(0),
  entries: [
    { binding: 0, resource: UNIFORM_BUFFER },
    { binding: 1, resource: WOOD_TEXTURE },
    { binding: 2, resource: CLOTH_TEXTURE },
    { binding: 3, resource: SAMPLER },
  ],
})

console.log(pipeline.getBindGroupLayout(0))

// Render Pass ---------------------------------------------------------------

const angle = { current: 0 }

function frame() {
  // Update

  angle.current += 0.01

  const cos = Math.cos(angle.current)
  const sin = Math.sin(angle.current)

  const scale = 0.5

  const modelMatrix = mat4.create()
  mat4.rotateX(modelMatrix, modelMatrix, cos)
  mat4.rotateY(modelMatrix, modelMatrix, sin)

  const viewMatrix = mat4.fromTranslation(mat4.create(), [0, 0, -5])
  const projectionMatrix = mat4.perspectiveZO(mat4.create(), 1.0, 1.0, 0.01, 1000.0)

  // prettier-ignore
  const transformMatrix = mat4.create()
  mat4.multiply(transformMatrix, modelMatrix, transformMatrix)
  mat4.multiply(transformMatrix, viewMatrix, transformMatrix)
  mat4.multiply(transformMatrix, projectionMatrix, transformMatrix)

  // @ts-expect-error the underlying type is correct but the type is out of sync!
  DEVICE.queue.writeBuffer(UNIFORM_BUFFER, 0, transformMatrix as SharedArrayBuffer)

  // Render

  const commandEncoder = DEVICE.createCommandEncoder()

  const renderPass = commandEncoder.beginRenderPass({
    colorAttachments: [
      {
        view: CONTEXT.getCurrentTexture(),
        // NOTE: `clear` means clear canvas to a color!
        loadOp: 'clear',
        // NOTE: `store` saves data to the GPU card memory!
        storeOp: 'store',
        clearValue: [0.8, 1, 0.5, 1],
      },
    ],
    depthStencilAttachment: {
      view: depthTexture.createView(),
      depthLoadOp: 'clear',
      depthClearValue: 1.0,
      depthStoreOp: 'discard',
    },
  })

  renderPass.setPipeline(pipeline)

  // NOTE: The indexes below are positions in buffers spec defined in `pipeline`!
  renderPass.setVertexBuffer(0, vertexBuffer)
  renderPass.setIndexBuffer(indexBuffer, 'uint32')
  renderPass.setBindGroup(0, bindGroup)
  renderPass.drawIndexed(indices.length)
  renderPass.end()

  DEVICE.queue.submit([commandEncoder.finish()])

  requestAnimationFrame(frame)
}

requestAnimationFrame(frame)
//
