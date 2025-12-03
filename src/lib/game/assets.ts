import type { Seed, Ripeness } from './types'
import type { Vec3Like } from 'gl-matrix'

interface SeedAsset {
  name: string
  translation: Vec3Like
}

export const SEED_ASSETS_MAP: Record<Seed, Record<Ripeness, SeedAsset>> = {
  carrot: {
    seed: { name: 'k1', translation: [0, 0.4, 0] },
    sprout: { name: 'k2', translation: [0, 0.2, 0] },
    grown: { name: 'K3', translation: [0, 0.2, 0] },
    rotten: { name: 'K4', translation: [0, 0.2, 0] },
  },
  strawberry: {
    seed: { name: 'j1', translation: [0, 0.4, 0] },
    sprout: { name: 'j2', translation: [0, 0.2, 0] },
    grown: { name: 'j3', translation: [0, 0.2, 0] },
    rotten: { name: 'j4', translation: [0, 0.2, 0] },
  },
  pumpkin: {
    seed: { name: 'b1', translation: [0, 0.4, 0] },
    sprout: { name: 'b2', translation: [0, 0.2, 0] },
    grown: { name: 'b3', translation: [0, 0, 0] },
    rotten: { name: 'b4', translation: [0, 0, 0] },
  },
  lettuce: {
    seed: { name: 's1', translation: [0, 0.4, 0] },
    sprout: { name: 's2', translation: [0, 0.2, 0] },
    grown: { name: 's3', translation: [0, 0.2, 0] },
    rotten: { name: 's4', translation: [0, 0.2, 0] },
  },
  flower: {
    seed: { name: 'r1', translation: [0, 0.4, 0] },
    sprout: { name: 'r2', translation: [0, 0.2, 0] },
    grown: { name: 'r3', translation: [0, 0, 0] },
    rotten: { name: 'R4.003', translation: [0, 0, 0] },
  },
  pepper: {
    seed: { name: 'p1', translation: [0, 0.4, 0] },
    sprout: { name: 'p2', translation: [0, 0.2, 0] },
    grown: { name: 'P3', translation: [0, 0.2, 0] },
    rotten: { name: 'P4', translation: [0, 0.2, 0] },
  },
}
