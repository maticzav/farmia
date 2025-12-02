import type { Grid, Tile } from './types'

const GRASS: Tile = { kind: 'grass', fence: false }
const FENCE: Tile = { kind: 'grass', fence: true }
const WATER: Tile = { kind: 'water' }

/**
 * Parses a grid from a string.
 */
export function parseGrid(strings: TemplateStringsArray): Grid {
  const raw = strings.join('').trim()

  const lines = raw.split('\n')

  const grid: Grid = []

  for (const line of lines) {
    const row: Tile[] = []
    for (const char of line) {
      switch (char) {
        case 'F':
          row.push(FENCE)
          break
        case 'W':
          row.push(WATER)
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
    grid.push(row)
  }

  return grid
}
