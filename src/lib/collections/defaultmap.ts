/**
 * A map that has a default value for each key.
 */
export class DefaultMap<K, V> extends Map<K, V> {
  private _defaultValue: () => V

  constructor(defaultValue: () => V) {
    super()
    this._defaultValue = defaultValue
  }

  get(key: K) {
    if (!this.has(key)) {
      super.set(key, this._defaultValue())
    }

    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    return super.get(key)!
  }
}
