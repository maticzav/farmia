import type { Seed, Ripeness } from './types'

export const GTU_TO_SECONDS = 1 / (1 * 1000)

export const PLANT_COIN_VALUES: Record<Seed, number> = {
  carrot: 1,
  lettuce: 2,
  pepper: 4,
  pumpkin: 8,
  strawberry: 12,
  flower: 24,
}

export const SEED_PRICE: Record<Seed, number> = {
  carrot: 1,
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
    sprout: 50,
    grown: 40,
    rotten: TIME_TO_SOIL,
  },

  flower: {
    seed: 30,
    sprout: 120,
    grown: 30,
    rotten: TIME_TO_SOIL,
  },
}
