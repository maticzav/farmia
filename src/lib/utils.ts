import { mat4, quat, vec3, type QuatLike } from 'gl-matrix'

export function lookAtRotation(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  up: [number, number, number] = [0, 1, 0],
): QuatLike {
  // Get transform components from both entities

  const direction = vec3.subtract(vec3.create(), b, a)

  vec3.normalize(direction, direction)

  const target = vec3.add(vec3.create(), a, direction)
  const lookAtMatrix = mat4.targetTo(mat4.create(), a, target, up)

  return mat4.getRotation(quat.create(), lookAtMatrix)
}
