import { mat4, quat, vec3, type QuatLike, type Vec3Like } from 'gl-matrix'

export function lookAtRotation(a: Vec3Like, b: Vec3Like, up: Vec3Like): QuatLike {
  // Get transform components from both entities

  const direction = vec3.subtract(vec3.create(), b, a)

  vec3.normalize(direction, direction)

  const target = vec3.add(vec3.create(), a, direction)
  const lookAtMatrix = mat4.targetTo(mat4.create(), a, target, up)

  return mat4.getRotation(quat.create(), lookAtMatrix)
}

/**
 * Converts Euler angles in degrees to a quaternion.
 */
export function eulerToQuat(euler: { yaw?: number; pitch?: number; roll?: number }): QuatLike {
  const { yaw = 0, pitch = 0, roll = 0 } = euler

  return quat.fromEuler(
    //
    quat.create(),
    pitch,
    yaw,
    roll,
    'xyz',
  )
}
