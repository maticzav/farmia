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

/**
 * A map of seed types to the number of seeds in the inventory.
 *
 * @description This can be used anything indexed by a seed type.
 */
export type Inventory = Record<Seed, number>

export interface Player {
  /**
   * The number of seeds in the inventory.
   */
  seeds: Inventory

  /**
   * The number of produce in the inventory.
   */
  produce: Inventory

  /**
   * The number of coins the player has.
   */
  coins: number
}
