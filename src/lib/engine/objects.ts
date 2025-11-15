// https://www.donmccurdy.com/2023/08/01/generating-gltf/
// MIT License. Copyright © 2010-2023 three.js authors.

export function createTorus(radius = 1, tube = 0.4, radialSegments = 12, tubularSegments = 48, arc = Math.PI * 2) {
  const indicesArray = []
  const positionArray = []
  const uvArray = []

  const vertex = [0, 0, 0]

  // generate positions and uvs
  for (let j = 0; j <= radialSegments; j++) {
    for (let i = 0; i <= tubularSegments; i++) {
      const u = (i / tubularSegments) * arc
      const v = (j / radialSegments) * Math.PI * 2

      // position
      vertex[0] = (radius + tube * Math.cos(v)) * Math.cos(u)
      vertex[1] = (radius + tube * Math.cos(v)) * Math.sin(u)
      vertex[2] = tube * Math.sin(v)
      positionArray.push(vertex[0], vertex[1], vertex[2])

      // uv
      uvArray.push(i / tubularSegments)
      uvArray.push(j / radialSegments)
    }
  }

  // generate indices
  for (let j = 1; j <= radialSegments; j++) {
    for (let i = 1; i <= tubularSegments; i++) {
      // indices

      const a = (tubularSegments + 1) * j + i - 1
      const b = (tubularSegments + 1) * (j - 1) + i - 1
      const c = (tubularSegments + 1) * (j - 1) + i
      const d = (tubularSegments + 1) * j + i

      // faces

      indicesArray.push(a, b, d)
      indicesArray.push(b, c, d)
    }
  }

  return { indicesArray, positionArray, uvArray }
}
