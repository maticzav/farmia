import { mat4, type Mat4Like } from 'gl-matrix'

import type { Entity } from './entity.js'
import { getTransformMatrix } from './component.js'

/**
 * Returns the local model matrix assuming all transforms assigned to an entity.
 */
export function getLocalModelMatrix(entity: Entity): Mat4Like {
  const matrix = mat4.create()

  for (const transform of entity.getComponentsOfType('transform')) {
    mat4.multiply(matrix, matrix, getTransformMatrix(transform))
  }

  return matrix
}

/**
 * Returns the global entity matrix.
 */
export function getGlobalModelMatrix(entity: Entity): Mat4Like {
  const parent = entity.getComponentOfType('parent')?.entity

  if (parent) {
    const parentMatrix = getGlobalModelMatrix(parent)
    const modelMatrix = getLocalModelMatrix(entity)

    return mat4.multiply(mat4.create(), parentMatrix, modelMatrix)
  }

  return getLocalModelMatrix(entity)
}

/**
 * Returns the global view matrix.
 */
export function getGlobalViewMatrix(entity: Entity): Mat4Like {
  // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
  return mat4.invert(mat4.create(), getGlobalModelMatrix(entity))!
}

/**
 * Returns all descendants of an entity.
 */
export function getEntityDescendants(entity: Entity): Entity[] {
  const descendants: Entity[] = []

  function walk(entity: Entity) {
    for (const child of entity.getComponentsOfType('child')) {
      descendants.push(child.entity)
      walk(child.entity)
    }
  }

  walk(entity)

  return descendants
}
