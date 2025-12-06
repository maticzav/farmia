import type { Vec3Like } from 'gl-matrix'
import { ForceMap } from '../collections/forcemap'
import type { Entity } from '../core/entity'
import type { GLTF } from '../loaders/gltf'

/**
 * Returns a map of named entities in the scene.
 */
export function getNamedEntitiesInGLTF(gltf: GLTF): ForceMap<string, Entity> {
  const entities = new ForceMap<string, Entity>()

  for (const entity of gltf.loadScene()) {
    const name = entity._name

    if (name) {
      entities.set(name, entity)
    }
  }

  return entities
}

/**
 * By default, Blender uses positive z as up and negative Y as forward.
 * This function converts the translation from Blender's coordinate system to the world coordinate system.
 */
export function blenderToWorldTranslation(translation: Vec3Like): Vec3Like {
  // NOTE: World coordinate system is right-handed y-up.
  return [translation[0], translation[2], -translation[1]]
}
