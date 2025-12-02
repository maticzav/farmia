import type { IUpdateable } from '../systems/update.js'
import type { ExtractKind } from '../types.js'

import type { Component } from './component.js'

/**
 * All possible components of an entity.
 */

export class Entity {
  private _components: Component[]
  private _updateables: IUpdateable[]

  readonly _name?: string

  constructor({
    components,
    name,
    updateables,
  }: {
    components: Component[]
    name?: string
    updateables?: IUpdateable[]
  }) {
    this._components = components
    this._name = name
    this._updateables = updateables ?? []
  }

  // Components --------------------------------------------------------------

  public addComponent(c: Component): this {
    this._components.push(c)
    return this
  }

  public removeComponent(c: Component): this {
    this._components = this._components.filter((cmp) => c !== cmp)
    return this
  }

  /**
   * Returns the first component instance of a given type assigned to this entity.
   */
  getComponentOfType<T extends Component['kind']>(type: T): ExtractKind<Component, T> | undefined {
    return this._components.find((c): c is ExtractKind<Component, T> => c.kind === type)
  }

  /**
   * Returns the first component instance of a given type assigned to this entity.
   */
  getComponentOfTypeOrThrow<T extends Component['kind']>(type: T): ExtractKind<Component, T> {
    const component = this._components.find((c): c is ExtractKind<Component, T> => c.kind === type)
    if (!component) {
      throw new Error(`Component of type ${type} not found on entity ${this._name ?? 'unknown'}`)
    }
    return component
  }

  /**
   * Returns all component instances of a given type assigned to this entity.
   */
  getComponentsOfType<T extends Component['kind']>(type: T): ExtractKind<Component, T>[] {
    return this._components.filter((c): c is ExtractKind<Component, T> => c.kind === type)
  }

  /**
   * Removes all components of a given type assigned to this entity.
   */
  removeComponentsOfType(type: Component['kind']): this {
    this._components = this._components.filter((c) => c.kind !== type)
    return this
  }

  // Clone -------------------------------------------------------------------

  public clone(): Entity {
    return new Entity({
      components: this._components.map((c) => ({ ...c })),
      updateables: this._updateables.map((u) => ({ ...u })),
      name: this._name,
    })
  }
}
