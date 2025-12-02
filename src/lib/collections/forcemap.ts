/**
 * A map that has a method that throws an error if the value is not found.
 */
export class ForceMap<K extends string, V> extends Map<K, V> {
  /**
   * Gets the value for the given key or throws an error if the value is not found.
   */
  getOrThrow(key: K) {
    const value = this.get(key)
    if (value == null) {
      throw new Error(`Value for key ${key} not found`)
    }
    return value
  }
}
