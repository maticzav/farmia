import type { Player } from './engine'
import type { Seed, Ripeness } from './grid'

export const DAY_CYCLE_DURATION = 30_000

// NOTE: 1 growth time unit is about 1 second in game time (i.e. night and day are 15 seconds each in a day).
export const GTU_TO_SECONDS = 1 / DAY_CYCLE_DURATION

export const PLANT_COIN_VALUES: Record<Seed, number> = {
  carrot: 1,
  lettuce: 2,
  pepper: 4,
  pumpkin: 8,
  strawberry: 12,
  flower: 24,
}

export const SEED_PRICE: Record<Seed, number> = {
  carrot: 0,
  lettuce: 1,
  pepper: 2,
  pumpkin: 4,
  strawberry: 6,
  flower: 8,
}

const TIME_TO_SOIL = 120

/**
 * Growth times in Game Time Units to the next ripeness.
 */
export const GROWTH_TIMES: Record<Seed, Record<Ripeness, number>> = {
  carrot: {
    seed: 5,
    sprout: 10,
    grown: 500,
    rotten: TIME_TO_SOIL,
  },

  lettuce: {
    seed: 5,
    sprout: 10,
    grown: 500,
    rotten: TIME_TO_SOIL,
  },

  pepper: {
    seed: 15,
    sprout: 20,
    grown: 120,
    rotten: TIME_TO_SOIL,
  },

  pumpkin: {
    seed: 15,
    sprout: 20,
    grown: 120,
    rotten: TIME_TO_SOIL,
  },

  strawberry: {
    seed: 25,
    sprout: 10,
    grown: 40,
    rotten: TIME_TO_SOIL,
  },

  flower: {
    seed: 30,
    sprout: 10,
    grown: 30,
    rotten: TIME_TO_SOIL,
  },
}

export const SEEDS: { seed: Seed; img: string }[] = [
  { seed: 'carrot', img: 'images/korenje.png' },
  { seed: 'lettuce', img: 'images/buca.png' },
  { seed: 'pepper', img: 'images/paprika.png' },
  { seed: 'pumpkin', img: 'images/buca.png' },
  { seed: 'strawberry', img: 'images/buca.png' },
  { seed: 'flower', img: 'images/buca.png' },
]

export const DEFAULT_PLAYER: Player = {
  coins: 5,
  seeds: {
    carrot: 0,
    lettuce: 0,
    pepper: 0,
    pumpkin: 0,
    strawberry: 0,
    flower: 0,
  },
}
