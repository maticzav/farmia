import { mat4, quat, vec3, type QuatLike } from 'gl-matrix'

/**
 * Converts Euler angles (in degrees) to a quaternion.
 * @param pitch - Rotation around X axis (degrees)
 * @param yaw - Rotation around Y axis (degrees)
 * @param roll - Rotation around Z axis (degrees)
 * @returns Quaternion representation [qx, qy, qz, qw]
 */
export function eulerToQuat(pitch: number, yaw: number, roll: number): QuatLike {
  const toRadians = Math.PI / 180
  const result = quat.create()
  quat.rotateZ(result, result, yaw * toRadians)
  quat.rotateY(result, result, pitch * toRadians)
  quat.rotateX(result, result, roll * toRadians)
  return result
}

export function lookAtRotation(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  up: [number, number, number] = [0, 1, 0],
): QuatLike {
  // Get transform components from both entities

  const direction = vec3.subtract(vec3.create(), b, a)

  if (vec3.magnitude(direction) < 0.0001) {
    return quat.identity(quat.create())
  }

  vec3.normalize(direction, direction)

  const target = vec3.add(vec3.create(), a, direction)
  const lookAtMatrix = mat4.targetTo(mat4.create(), a, target, up)

  return mat4.getRotation(quat.create(), lookAtMatrix)
}
