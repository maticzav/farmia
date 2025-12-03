import { DefaultMap } from '../collections/defaultmap'

export type Point = [number, number]

export interface AStarOptions<T> {
  /**
   * The 2D grid to search on.
   */
  grid: T[][]

  /**
   * Starting point [x, z] (column, row).
   */
  start: Point

  /**
   * Goal point [x, z] (column, row).
   */
  goal: Point

  /**
   * Returns true if the tile at this position is walkable.
   */
  isWalkable: (tile: T, x: number, z: number) => boolean
}

export interface AStarResult {
  /**
   * The path from start to goal, including both endpoints.
   * Empty array if no path exists.
   */
  path: Point[]

  /**
   * Whether a path was found.
   */
  found: boolean
}

const DIRECTIONS: Point[] = [
  [1, 0],
  [0, 1],
  [-1, 0],
  [0, -1],
]

/**
 * A* pathfinding algorithm for 2D grids.
 * Uses Manhattan distance heuristic and 4-directional movement.
 */
export function astar<T>({ grid, start, goal, isWalkable }: AStarOptions<T>): AStarResult {
  const height = grid.length
  const width = grid[0].length

  const inBounds = ([x, z]: Point): boolean => x >= 0 && x < width && z >= 0 && z < height
  const manhattan = (a: Point, b: Point): number => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])
  const key = ([x, z]: Point): string => `${x},${z}`

  const openSet: Point[] = [start]
  const cameFrom = new Map<string, Point>()
  const gScore = new DefaultMap<string, number>(() => Infinity)
  const fScore = new DefaultMap<string, number>(() => Infinity)
  const closedSet = new Set<string>()

  gScore.set(key(start), 0)
  fScore.set(key(start), manhattan(start, goal))

  while (openSet.length > 0) {
    openSet.sort((a, b) => fScore.get(key(a)) - fScore.get(key(b)))
    const current = openSet.shift()
    if (!current) {
      break
    }

    const currentKey = key(current)

    if (current[0] === goal[0] && current[1] === goal[1]) {
      const path: Point[] = [current]
      let node = current

      while (cameFrom.has(key(node))) {
        const prev = cameFrom.get(key(node))
        if (!prev) {
          break
        }
        node = prev
        path.unshift(node)
      }

      return { path, found: true }
    }

    closedSet.add(currentKey)

    for (const [dx, dz] of DIRECTIONS) {
      const neighbor: Point = [current[0] + dx, current[1] + dz]

      if (!inBounds(neighbor)) {
        continue
      }

      const neighborKey = key(neighbor)
      if (closedSet.has(neighborKey)) {
        continue
      }
      if (!isWalkable(grid[neighbor[1]][neighbor[0]], neighbor[0], neighbor[1])) {
        continue
      }

      const tentativeG = gScore.get(currentKey) + 1

      if (tentativeG < gScore.get(neighborKey)) {
        cameFrom.set(neighborKey, current)
        gScore.set(neighborKey, tentativeG)
        fScore.set(neighborKey, tentativeG + manhattan(neighbor, goal))

        if (!openSet.some(([x, z]) => x === neighbor[0] && z === neighbor[1])) {
          openSet.push(neighbor)
        }
      }
    }
  }

  return { path: [], found: false }
}
