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
        grownAt: number
      } | null
    }

export type Grid = Tile[][]
