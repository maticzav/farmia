import { mat4 } from 'gl-matrix'
import type { Entity } from './entity'
import type { Vertex } from './types'

export type Component = Light | Camera | Parent | Transform | Model

// Parent

export interface Parent {
  kind: 'parent'
  entity: Entity
}

export interface Texture {
  image: ImageBitmap
  sampler: GPUSamplerDescriptor
}

export interface ModelPrimitiveMaterial {
  baseFactor: ArrayBuffer
  baseTexture: Texture
}

export interface ModelPrimitiveMesh {
  indices: ArrayBuffer
  vertices: Vertex[]
}

export interface ModelPrimitive {
  material: ModelPrimitiveMaterial
  mesh: ModelPrimitiveMesh
}

export interface Model {
  kind: 'model'
  primitives: ModelPrimitive[]
}

// Transform

export interface Transform {
  kind: 'transform'
  rotation: [number, number, number, number]
  translation: [number, number, number]
  scale: [number, number, number]
}

export function getTransformMatrix(transform: Transform) {
  return mat4.fromRotationTranslationScale(
    //
    mat4.create(),
    transform.rotation,
    transform.translation,
    transform.scale,
  )
}

// Light

export interface Light {
  kind: 'light'

  color: [number, number, number]
  direction: [number, number, number]
}

// Camera

export interface Camera {
  kind: 'camera'

  aspect: number
  fovy: number
  near: number
  far: number
}

/**
 * Returns the projection matrix of a given camera.
 */
export function getCameraProjectionMatrix(camera: Camera) {
  return mat4.perspectiveZO(
    //
    mat4.create(),
    camera.fovy,
    camera.aspect,
    camera.near,
    camera.far,
  )
}
