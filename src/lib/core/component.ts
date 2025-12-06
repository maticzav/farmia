import { mat4, type QuatLike, type Vec3Like } from 'gl-matrix'

import type { Entity } from './entity'
import type { Vertex } from './types'

export type Component = Light | Camera | Parent | Child | Transform | Model

// Parent

export interface Parent {
  kind: 'parent'
  entity: Entity
}

export interface Child {
  kind: 'child'
  entity: Entity
}

// Texture

export interface Texture {
  image: ImageBitmap
  sampler: GPUSamplerDescriptor
}

// Material

export interface Material {
  baseTexture: Texture
  baseFactor: [number, number, number, number]

  emissionTexture?: Texture
  emissionFactor: [number, number, number]

  normalTexture?: Texture
  normalFactor: number

  occlusionTexture?: Texture
  occlusionFactor: number

  roughnessTexture?: Texture
  roughnessFactor: number

  metalnessTexture?: Texture
  metalnessFactor: number
}

// Mesh

export interface Mesh {
  indices: number[]
  vertices: Vertex[]
}

// Model
export interface Model {
  kind: 'model'
  primitives: ModelPrimitive[]
}

export interface ModelPrimitive {
  material: Material
  mesh: Mesh
}

// Transform

export interface Transform {
  kind: 'transform'
  rotation: QuatLike
  translation: Vec3Like
  scale: Vec3Like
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

  color: Vec3Like
  direction: Vec3Like
  resolution: [number, number]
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
