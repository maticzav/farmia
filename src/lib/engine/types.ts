export interface CustomGPUVertexAttribute extends GPUVertexAttribute {
  name: string
}

export interface CustomGPUVertexBufferLayout extends GPUVertexBufferLayout {
  /**
   * An array defining the layout of the vertex attributes within each element.
   */
  attributes: Iterable<CustomGPUVertexAttribute>
}
