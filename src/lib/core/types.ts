export interface Vertex {
  position: [number, number, number]
  texcoords: [number, number]
  normal: [number, number, number]
  // tangent: [number, number, number]

  [key: string]: number[]
}
