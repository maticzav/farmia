import type { Camera, Material, Mesh, Model, ModelPrimitive, Texture, Transform } from '../core/component'
import { Entity } from '../core/entity'
import type { Vertex } from '../core/types'
import { Accessor, type ComponentSize, type ComponentType } from './accessor'

type GLTFIndex = number

interface GLTFFile {
  asset: {
    generator: string
    version: string
  }

  scene: GLTFIndex
  scenes: GLTFScene[]

  nodes?: GLTFNode[]
  cameras?: GLTFCamera[]
  materials?: GLTFMaterial[]
  meshes?: GLTFMesh[]
  textures?: GLTFTexture[]
  images?: GLTFImage[]
  accessors: GLTFAccessor[]
  bufferViews: GLTFBufferView[]
  samplers: GLTFSampler[]
  buffers?: GLTFBuffer[]
}
interface GLTFScene {
  name: string
  nodes?: number[]
}

interface GLTFNode {
  camera?: GLTFIndex
  mesh?: GLTFIndex

  name: string
  rotation: [number, number, number, number]
  translation: [number, number, number]

  children?: GLTFIndex[]
}

type GLTFCamera =
  | {
      type: 'perspective'
      name: string
      perspective: {
        aspectRatio: number
        yfov: number
        zfar: number
        znear: number
        type: 'perspective'
      }
    }
  | {
      type: 'orthographic'
      name: string
    }

interface GLTFTextureRef {
  index: GLTFIndex
}

interface GLTFMaterial {
  doubleSided: boolean
  name: string

  emissiveFactor: [number, number, number]

  normalTexture?: {
    index: GLTFIndex
    scale: number
  }

  emissiveTexture?: {
    index: GLTFIndex
    emissiveFactor: [number, number, number, number]
  }

  pbrMetallicRoughness: {
    baseColorTexture?: GLTFTextureRef
    baseColorFactor?: [number, number, number, number]
    metallicFactor: number
    roughnessFactor: number

    metallicRoughnessTexture?: {
      index: GLTFIndex
    }
  }

  occlusionTexture?: {
    index: GLTFIndex
    strength: number
  }
}

interface GLTFMeshPrimitive {
  mode?: number
  attributes: Record<string, GLTFIndex>
  indices?: GLTFIndex
  material: GLTFIndex
}

interface GLTFMesh {
  name: string
  primitives: GLTFMeshPrimitive[]
}

interface GLTFTexture {
  sampler: GLTFIndex
  source: GLTFIndex
}

type GLTFImage =
  | {
      mimeType: string
      name: string
      uri: string
    }
  | {
      bufferView: GLTFIndex
      mimeType: string
    }

interface GLTFAccessor {
  type: string
  bufferView?: GLTFIndex
  componentType: number
  count: number
  max?: [number, number, number]
  min?: [number, number, number]
  normalized?: boolean
  byteOffset?: number
}

interface GLTFBufferView {
  name?: string
  buffer: GLTFIndex
  byteLength: number
  byteStride?: number
  byteOffset?: number
  target: number
}

interface GLTFSampler {
  magFilter?: number
  minFilter?: number
  wrapS?: number
  wrapT?: number
}

interface GLTFBuffer {
  name?: string
  byteLength: number
  uri: string
}

//

/**
 * Fetches the GLTF file and preloads all associated buffers and images.
 */
export async function fetchGLTF(gltfUrl: URL): Promise<GLTF> {
  const gltf = await fetch(gltfUrl).then((res) => res.json() as unknown as GLTFFile)

  const pBuffers = gltf.buffers?.map(async (bSpec): Promise<[GLTFBuffer, ArrayBuffer]> => {
    // preload buffer
    const url = new URL(bSpec.uri, gltfUrl)
    const buffer = await fetch(url).then((r) => r.arrayBuffer())

    return [bSpec, buffer]
  })

  const buffers: Map<GLTFBuffer, ArrayBuffer> = await Promise.all(pBuffers ?? []).then((es) => new Map(es))

  const pImages = gltf.images?.map(async (imgSpec): Promise<[GLTFImage, ImageBitmap]> => {
    // preload image
    if ('uri' in imgSpec) {
      const url = new URL(imgSpec.uri, gltfUrl)
      const image = await fetch(url)
        .then((r) => r.blob())
        .then((b) => createImageBitmap(b))

      return [imgSpec, image]
    } else {
      const bufferView = gltf.bufferViews[imgSpec.bufferView]
      const bufferSpec = findByNameOrIndex(gltf.buffers, bufferView.buffer)
      const buffer = buffers.get(bufferSpec)

      if (!buffer) {
        throw new Error(`Could not find buffer for bufferView ${String(imgSpec.bufferView)}`)
      }

      const dataView = new DataView(buffer, bufferView.byteOffset ?? 0, bufferView.byteLength)
      const blob = new Blob([dataView], { type: imgSpec.mimeType })
      const url = URL.createObjectURL(blob)
      const image = await fetch(url)
        .then((r) => r.blob())
        .then((b) => createImageBitmap(b))

      URL.revokeObjectURL(url)

      return [imgSpec, image]
    }
  })

  const images: Map<GLTFImage, ImageBitmap> = await Promise.all(pImages ?? []).then((es) => new Map(es))

  return new GLTF({
    gltf,
    images,
    buffers,
  })
}

// Maps ----------------------------------------------------------------------

const MIN_FILTER: Record<number, GPUFilterMode> = {
  9728: 'nearest',
  9729: 'linear',
  9984: 'nearest',
  9985: 'linear',
  9986: 'nearest',
  9987: 'linear',
}

const MAG_FILTER: Record<number, GPUFilterMode> = {
  9728: 'nearest',
  9729: 'linear',
}

const MIPMAP_FILTER: Record<number, GPUMipmapFilterMode> = {
  9728: 'nearest',
  9729: 'linear',
  9984: 'nearest',
  9985: 'nearest',
  9986: 'linear',
  9987: 'linear',
}

const ADDRESS_MODE: Record<number, GPUAddressMode> = {
  33071: 'clamp-to-edge',
  33648: 'mirror-repeat',
  10497: 'repeat',
}

const COMPONENT_TYPE: Record<number, ComponentType> = {
  5120: 'int',
  5121: 'int',
  5122: 'int',
  5123: 'int',
  5124: 'int',
  5125: 'int',
  5126: 'float',
}

const COMPONENT_SIZE: Record<number, ComponentSize> = {
  5120: 1,
  5121: 1,
  5122: 2,
  5123: 2,
  5124: 4,
  5125: 4,
  5126: 4,
}

const COMPONENT_SIGNED: Record<number, boolean> = {
  5120: true,
  5121: false,
  5122: true,
  5123: false,
  5124: true,
  5125: false,
  5126: false,
}

const COMPONENT_COUNT: Record<string, number> = {
  SCALAR: 1,
  VEC2: 2,
  VEC3: 3,
  VEC4: 4,
  MAT2: 4,
  MAT3: 9,
  MAT4: 16,
}

// Defaults

const DEFAULT_SAMPLER: GPUSamplerDescriptor = {
  minFilter: 'linear',
  magFilter: 'linear',
  mipmapFilter: 'linear',
  addressModeU: 'clamp-to-edge',
  addressModeV: 'clamp-to-edge',
  addressModeW: 'clamp-to-edge',
  maxAnisotropy: 1,
}

const DEFAULT_MATERIAL: Omit<Material, 'baseTexture'> = {
  baseFactor: [1, 1, 1, 1],
  emissionFactor: [0, 0, 0],
  normalFactor: 1,
  occlusionFactor: 1,
  roughnessFactor: 1,
  metalnessFactor: 1,
}

const DEFAULT_TRANSFORM: Transform = {
  kind: 'transform',
  rotation: [0, 0, 0, 1],
  translation: [0, 0, 0],
  scale: [1, 1, 1],
}

/**
 * https://registry.khronos.org/glTF/specs/2.0/glTF-2.0.html
 */
export class GLTF {
  private _gltf: GLTFFile

  // Preloaded

  private _images: Map<GLTFImage, ImageBitmap>
  private _buffers: Map<GLTFBuffer, ArrayBuffer>

  // Cached

  private _textures: Map<GLTFTexture, Texture>
  private _samplers: Map<GLTFSampler, GPUSamplerDescriptor>
  private _materials: Map<GLTFMaterial, Material>
  private _accessors: Map<GLTFAccessor, Accessor>
  private _meshes: Map<GLTFMesh, Model>
  private _cameras: Map<GLTFCamera, Camera>
  private _nodes: Map<GLTFNode, Entity>
  private _scenes: Map<GLTFScene, Entity[]>

  constructor({
    gltf,
    images,
    buffers,
  }: {
    gltf: GLTFFile
    images: Map<GLTFImage, ImageBitmap>
    buffers: Map<GLTFBuffer, ArrayBuffer>
  }) {
    this._gltf = gltf
    this._images = images
    this._buffers = buffers

    this._samplers = new Map()
    this._textures = new Map()
    this._materials = new Map()
    this._accessors = new Map()
    this._meshes = new Map()
    this._cameras = new Map()
    this._nodes = new Map()
    this._scenes = new Map()
  }

  public loadScene(nameOrIndex?: NameOrIndex): Entity[] {
    const gltfSpec = findByNameOrIndex(this._gltf.scenes, nameOrIndex ?? this._gltf.scene)

    const cache = this._scenes.get(gltfSpec)
    if (cache) {
      return cache
    }

    const scene: Entity[] = []
    if (gltfSpec.nodes) {
      for (const nodeIndex of gltfSpec.nodes) {
        const node = this.loadNode(nodeIndex)
        scene.push(node)
      }
    }

    this._scenes.set(gltfSpec, scene)

    return scene
  }

  private loadNode(nameOrIndex: NameOrIndex): Entity {
    const nodeSpec = findByNameOrIndex(this._gltf.nodes, nameOrIndex)

    const cache = this._nodes.get(nodeSpec)
    if (cache) {
      return cache
    }

    const entity = new Entity({
      name: nodeSpec.name,
      components: [{ ...DEFAULT_TRANSFORM, ...nodeSpec }],
    })

    if (nodeSpec.children) {
      for (const childIndex of nodeSpec.children) {
        const childNode = this.loadNode(childIndex)
        childNode.addComponent({ kind: 'parent', entity })
        entity.addComponent({ kind: 'child', entity: childNode })
      }
    }

    if (nodeSpec.camera !== undefined) {
      entity.addComponent(this.loadCamera(nodeSpec.camera))
    }

    if (nodeSpec.mesh !== undefined) {
      entity.addComponent(this.loadMesh(nodeSpec.mesh))
    }

    this._nodes.set(nodeSpec, entity)
    return entity
  }

  loadCamera(nameOrIndex: NameOrIndex): Camera {
    const gltfSpec = findByNameOrIndex(this._gltf.cameras, nameOrIndex)

    const cache = this._cameras.get(gltfSpec)
    if (cache) {
      return cache
    }

    switch (gltfSpec.type) {
      case 'perspective': {
        const { aspectRatio, yfov, znear, zfar } = gltfSpec.perspective
        const camera: Camera = {
          kind: 'camera',
          aspect: aspectRatio,
          fovy: yfov,
          near: znear,
          far: zfar,
        }

        this._cameras.set(gltfSpec, camera)
        return camera
      }

      default:
        throw new Error(`Unsupported camera type ${gltfSpec.type}!`)
    }
  }

  private loadMesh(nameOrIndex: NameOrIndex): Model {
    const gltfSpec = findByNameOrIndex(this._gltf.meshes, nameOrIndex)

    const cache = this._meshes.get(gltfSpec)
    if (cache) {
      return cache
    }

    const primitives: ModelPrimitive[] = []
    for (const primitiveSpec of gltfSpec.primitives) {
      if (primitiveSpec.mode !== 4 && primitiveSpec.mode !== undefined) {
        console.warn(`GLTFLoader: skipping primitive with mode ${String(primitiveSpec.mode)}!`)
        continue
      }

      const primitive: ModelPrimitive = {
        mesh: this.createMeshFromPrimitive(primitiveSpec),
        material: this.loadMaterial(primitiveSpec.material),
      }

      primitives.push(primitive)
    }

    const model: Model = { kind: 'model', primitives }

    this._meshes.set(gltfSpec, model)

    return model
  }

  private createMeshFromPrimitive(spec: GLTFMeshPrimitive): Mesh {
    if (spec.indices === undefined) {
      return { indices: [], vertices: [] }
    }

    const accessors: Record<string, Accessor> = {}
    for (const attribute in spec.attributes) {
      accessors[attribute] = this.loadAccessor(spec.attributes[attribute])
    }

    const position = accessors.POSITION
    const texcoords = accessors.TEXCOORD_0
    const normal = accessors.NORMAL
    // const tangent = accessors.TANGENT

    const vertexCount = position.count
    const vertices: Vertex[] = []

    for (let i = 0; i < vertexCount; i++) {
      vertices.push({
        position: position.get(i) as [number, number, number],
        texcoords: texcoords.get(i) as [number, number],
        normal: normal.get(i) as [number, number, number],
        // tangent: tangent.get(i) as [number, number, number],
      })
    }

    const indices: number[] = []
    const indicesAccessor = this.loadAccessor(spec.indices)
    const indexCount = indicesAccessor.count

    for (let i = 0; i < indexCount; i++) {
      indices.push(...indicesAccessor.get(i))
    }

    return { vertices, indices }
  }

  private loadAccessor(nameOrIndex: NameOrIndex): Accessor {
    const gltfSpec = findByNameOrIndex(this._gltf.accessors, nameOrIndex)

    const cache = this._accessors.get(gltfSpec)
    if (cache) {
      return cache
    }

    if (gltfSpec.bufferView === undefined) {
      throw new Error('Accessor does not reference a buffer view')
    }

    const bufferView = this._gltf.bufferViews[gltfSpec.bufferView]
    const buffer = this.loadBuffer(bufferView.buffer)

    const componentType = COMPONENT_TYPE[gltfSpec.componentType]
    const componentSize = COMPONENT_SIZE[gltfSpec.componentType]
    const componentSigned = COMPONENT_SIGNED[gltfSpec.componentType]
    const componentCount = COMPONENT_COUNT[gltfSpec.type]
    const componentNormalized = gltfSpec.normalized ?? false

    const stride = bufferView.byteStride ?? componentSize * componentCount
    const offset = gltfSpec.byteOffset ?? 0
    const viewOffset = bufferView.byteOffset ?? 0
    const viewLength = bufferView.byteLength

    const accessor = new Accessor({
      buffer,
      viewLength,
      viewOffset,
      offset,
      stride,

      componentType,
      componentCount,
      componentSize,
      componentSigned,
      componentNormalized,
    })

    this._accessors.set(gltfSpec, accessor)
    return accessor
  }

  private loadMaterial(nameOrIndex: NameOrIndex): Material {
    const materialSpec = findByNameOrIndex(this._gltf.materials, nameOrIndex)

    const cache = this._materials.get(materialSpec)
    if (cache) {
      return cache
    }

    const options: Partial<Material> = {}
    const pbr = materialSpec.pbrMetallicRoughness

    const baseTexture = pbr.baseColorTexture ? this.loadTexture(pbr.baseColorTexture.index) : this.loadTexture(0)

    if (pbr.metallicRoughnessTexture) {
      options.metalnessTexture = this.loadTexture(pbr.metallicRoughnessTexture.index)
      options.roughnessTexture = this.loadTexture(pbr.metallicRoughnessTexture.index)
    }
    if (pbr.baseColorFactor) {
      options.baseFactor = pbr.baseColorFactor
    }

    options.metalnessFactor = pbr.metallicFactor
    options.roughnessFactor = pbr.roughnessFactor

    if (materialSpec.normalTexture) {
      options.normalTexture = this.loadTexture(materialSpec.normalTexture.index)
      options.normalFactor = materialSpec.normalTexture.scale
    }

    if (materialSpec.emissiveTexture) {
      options.emissionTexture = this.loadTexture(materialSpec.emissiveTexture.index)
      options.emissionFactor = materialSpec.emissiveFactor
    }

    if (materialSpec.occlusionTexture) {
      options.occlusionTexture = this.loadTexture(materialSpec.occlusionTexture.index)
      options.occlusionFactor = materialSpec.occlusionTexture.strength
    }

    const material: Material = { baseTexture, ...DEFAULT_MATERIAL, ...options }

    this._materials.set(materialSpec, material)

    return material
  }

  private loadTexture(nameOrIndex: NameOrIndex): Texture {
    const textureSpec = findByNameOrIndex(this._gltf.textures, nameOrIndex)

    const cache = this._textures.get(textureSpec)
    if (cache) {
      return cache
    }

    const image = this.loadImage(textureSpec.source)
    const sampler: GPUSamplerDescriptor | undefined = textureSpec.sampler
      ? this.loadSampler(textureSpec.sampler)
      : DEFAULT_SAMPLER

    const texture: Texture = { image, sampler }

    this._textures.set(textureSpec, texture)
    return texture
  }

  private loadSampler(nameOrIndex: NameOrIndex): GPUSamplerDescriptor {
    const samplerSpec = findByNameOrIndex(this._gltf.samplers, nameOrIndex)

    const cache = this._samplers.get(samplerSpec)
    if (cache) {
      return cache
    }

    const sampler: GPUSamplerDescriptor = {
      ...DEFAULT_SAMPLER,
      minFilter: MIN_FILTER[samplerSpec.minFilter ?? 9729],
      magFilter: MAG_FILTER[samplerSpec.magFilter ?? 9729],
      mipmapFilter: MIPMAP_FILTER[samplerSpec.minFilter ?? 9729],
      addressModeU: ADDRESS_MODE[samplerSpec.wrapS ?? 10497],
      addressModeV: ADDRESS_MODE[samplerSpec.wrapT ?? 10497],
    }

    this._samplers.set(samplerSpec, sampler)

    return sampler
  }

  private loadBuffer(nameOrIndex: NameOrIndex): ArrayBuffer {
    const bufferSpec = findByNameOrIndex(this._gltf.buffers, nameOrIndex)

    const buffer = this._buffers.get(bufferSpec)
    if (!buffer) {
      throw new Error(`Could not find preloaded buffer ${String(nameOrIndex)}!`)
    }

    return buffer
  }

  private loadImage(nameOrIndex: NameOrIndex): ImageBitmap {
    const imgSpec = findByNameOrIndex(this._gltf.images, nameOrIndex)

    // NOTE: We preload all images!
    const img = this._images.get(imgSpec)
    if (!img) {
      throw new Error(`Could not find preloaded image ${String(nameOrIndex)}!`)
    }

    return img
  }
}

// Utils ---------------------------------------------------------------------

type NameOrIndex = string | number

function findByNameOrIndex<T extends object>(list: T[] | undefined, nameOrIndex: NameOrIndex): T {
  if (list === undefined) {
    throw new Error(`Undefined list!`)
  }

  if (typeof nameOrIndex === 'number') {
    return list[nameOrIndex]
  }

  const item = list.find((e) => 'name' in e && e.name === nameOrIndex)
  if (!item) {
    throw new Error(`Could not find item ${nameOrIndex} by name!`)
  }

  return item
}

export function getEntityByName(scene: Entity[], name: string): Entity | null {
  for (const entity of scene) {
    if (entity._name === name) {
      return entity
    }
  }

  return null
}

export function getEntityByNameOrThrow(scene: Entity[], name: string): Entity {
  const entity = getEntityByName(scene, name)
  if (!entity) {
    throw new Error(`Could not find entity ${name}!`)
  }
  return entity
}
