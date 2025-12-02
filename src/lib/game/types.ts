export type Seed = 'flower' | 'pepper' | 'carrot' | 'lettuce' | 'strawberry' | 'pumpkin'
export type Ripeness = 'seed' | 'sprout' | 'grown' | 'rotten'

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
        seed: Seed
        ripeness: Ripeness
      } | null
    }

export type Grid = Tile[][]
