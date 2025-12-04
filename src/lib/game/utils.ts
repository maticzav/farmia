import type { Vec3Like } from 'gl-matrix'
import { ForceMap } from '../collections/forcemap'
import type { Entity } from '../core/entity'
import type { GLTF } from '../loaders/gltf'
import { ExhaustiveSwitchCheck } from '../types'
import type { Grid, Tile } from './types'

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

export function getTileHash(tile: Tile): string {
  switch (tile.kind) {
    case 'house':
      return 'H'

    case 'grass':
      if (tile.fence) {
        return 'F'
      }
      return 'G'

    case 'water':
      return 'W'

    case 'soil':
      if (!tile.plant) {
        return '_'
      }
      return `${tile.plant.state.seed}_${tile.plant.state.ripeness}`

    default:
      throw new ExhaustiveSwitchCheck(tile)
  }
}

/**
 * Returns a hash of the grid.
 */
export function getGridHash(grid: Grid): string {
  return grid
    .map((row) => row.map((tile) => getTileHash(tile)))
    .flat()
    .join('')
}

/**
 * By default, Blender uses positive z as up and negative Y as forward.
 * This function converts the translation from Blender's coordinate system to the world coordinate system.
 */
export function blenderToWorldTranslation(translation: Vec3Like): Vec3Like {
  // NOTE: World coordinate system is right-handed y-up.
  return [translation[0], translation[2], -translation[1]]
}
