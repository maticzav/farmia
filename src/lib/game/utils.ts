import { ForceMap } from '../collections/forcemap'
import type { Entity } from '../core/entity'
import type { GLTF } from '../loaders/gltf'
import type { Grid } from './types'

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
 * Returns the dimensions of the grid in the x and z directions.
 */
export function getGridDimensions(grid: Grid, tileSize: number): [number, number] {
  const height = grid.length
  const width = grid[0].length

  return [width * tileSize, height * tileSize]
}
