import type { ExtractKind } from '../types.js'

import type { Component } from './component.js'

/**
 * All possible components of an entity.
 */

export class Entity {
  private _components: Component[]

  constructor({ components }: { components: Component[] }) {
    this._components = components
  }

  public addComponent(c: Component) {
    this._components.push(c)
  }

  public removeComponent(c: Component) {
    this._components = this._components.filter((cmp) => c !== cmp)
  }

  /**
   * Returns the first component instance of a given type assigned to this entity.
   */
  getComponentOfType<T extends Component['kind']>(type: T): ExtractKind<Component, T> | undefined {
    return this._components.find((c): c is ExtractKind<Component, T> => c.kind === type)
  }

  /**
   * Returns all component instances of a given type assigned to this entity.
   */
  getComponentsOfType<T extends Component['kind']>(type: T): ExtractKind<Component, T>[] {
    return this._components.filter((c): c is ExtractKind<Component, T> => c.kind === type)
  }
}
