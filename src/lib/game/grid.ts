import type { Vec3Like } from 'gl-matrix'

export type Seed = 'flower' | 'pepper' | 'carrot' | 'lettuce' | 'strawberry' | 'pumpkin'

export type Ripeness = 'seed' | 'sprout' | 'grown' | 'rotten'

export interface Plant {
  seed: Seed
  ripeness: Ripeness
}

export type Tile =
  | { kind: 'house' }
  | {
      kind: 'grass'
      fence: boolean
    }
  | {
      kind: 'water'
    }
  | {
      kind: 'soil'
      plant: {
        state: Plant

        /**
         * EPOCH game time when the plants growth changed.
         */
        remainingGrowthUnits: number
      } | null
    }

const GRASS: Tile = { kind: 'grass', fence: false }
const FENCE: Tile = { kind: 'grass', fence: true }
const WATER: Tile = { kind: 'water' }

/**
 * Parses a grid from a string.
 */
export function parseGrid(raw: string, opts: { tileSize: number }): { grid: _Grid; player: Vec3Like | null } {
  const lines = raw.trim().split('\n')

  const tiles: Tile[][] = []
  let player: [number, number] | null = null

  for (let z = 0; z < lines.length; z++) {
    const line = lines[z]
    const row: Tile[] = []

    for (let x = 0; x < line.length; x++) {
      const char = line[x]
      switch (char) {
        case 'F':
          row.push(FENCE)
          break
        case 'W':
          row.push(WATER)
          break
        case 'X':
          row.push(GRASS)
          player = [x, z]
          break
        case '_':
          row.push(GRASS)
          break
        case 'S':
          row.push({ kind: 'soil', plant: null })
          break
        case 'H':
          row.push({ kind: 'house' })
          break
        default:
          throw new Error(`Unknown character: ${char}`)
      }
    }
    tiles.push(row)
  }

  const grid = new _Grid({ tiles, tileSize: opts.tileSize })

  return {
    grid,
    player: player ? grid.getPositionForTile(player) : null,
  }
}

// Grid ----------------------------------------------------------------------

class _Grid {
  private _tiles: Tile[][]
  private _tileSize: number

  constructor(opts: { tiles: Tile[][]; tileSize: number }) {
    this._tileSize = opts.tileSize
    this._tiles = opts.tiles
  }

  public get(xidx: number, zidx: number): Tile | undefined {
    if (xidx < 0 || xidx >= this._tiles[0].length || zidx < 0 || zidx >= this._tiles.length) {
      return undefined
    }
    return this._tiles[zidx][xidx]
  }

  public toArray(): Tile[][] {
    return this._tiles
  }

  public getDimensions(): [number, number] {
    /**
     * Returns the dimensions of the grid in the x and z directions.
     */
    const height = this._tiles.length
    const width = this._tiles[0].length

    return [width * this._tileSize, height * this._tileSize]
  }

  /**
   * Returns the coordinates of the tiles in the grid that satisfy the predicate.
   */
  public argwhere(where: (tile: Tile) => boolean) {
    const indexes: [number, number][] = []
    for (let z = 0; z < this._tiles.length; z++) {
      for (let x = 0; x < this._tiles[z].length; x++) {
        if (where(this._tiles[z][x])) {
          indexes.push([x, z])
        }
      }
    }
    return indexes
  }

  /**
   * Walks the grid and calls the callback for each tile.
   */
  public walk(callback: (tile: Tile, x: number, z: number) => void) {
    for (let z = 0; z < this._tiles.length; z++) {
      for (let x = 0; x < this._tiles[z].length; x++) {
        callback(this._tiles[z][x], x, z)
      }
    }
  }

  public getPositionForRelative(x: number, z: number): Vec3Like {
    const [width, height] = this.getDimensions()

    return [x * width, 0, z * height]
  }

  /**
   * Returns the position of the tile with a given index in the world coordinates.
   * @param xidx
   * @param zidx
   * @returns
   */
  public getPositionForTile([xidx, zidx]: [number, number]): Vec3Like {
    const transX = xidx * this._tileSize
    const transZ = zidx * this._tileSize

    return [transX, 0, transZ]
  }

  /**
   * Returns the index of the tile with a given position in the grid.
   * @param position
   * @returns
   */
  public getTileIndexForPosition(position: Vec3Like): [number, number] {
    // NOTEL W
    const xidx = Math.floor((position[0] + 0.5 * this._tileSize) / this._tileSize)
    const zidx = Math.floor((position[2] + 0.5 * this._tileSize) / this._tileSize)

    return [xidx, zidx]
  }
}

export type Grid = _Grid
