/**
 * Generic interface that may be updated.
 */
export interface IUpdateable {
  update(t: number, dt: number): void
}
