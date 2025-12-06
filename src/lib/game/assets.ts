import type { Seed, Ripeness } from './grid'

export const SEED_ASSETS_MAP: Record<Seed, Record<Ripeness, string>> = {
  carrot: {
    seed: 'k1',
    sprout: 'k2',
    grown: 'K3',
    rotten: 'K4',
  },
  strawberry: {
    seed: 'j1',
    sprout: 'j2',
    grown: 'j3',
    rotten: 'j4',
  },
  pumpkin: {
    seed: 'b1',
    sprout: 'b2',
    grown: 'b3',
    rotten: 'b4',
  },
  lettuce: {
    seed: 's1',
    sprout: 's2',
    grown: 's3',
    rotten: 's4',
  },
  flower: {
    seed: 'r1',
    sprout: 'r2',
    grown: 'r3',
    rotten: 'R4.003',
  },
  pepper: {
    seed: 'p1',
    sprout: 'p2',
    grown: 'P3',
    rotten: 'P4',
  },
}
