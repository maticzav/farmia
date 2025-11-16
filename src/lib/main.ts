import './style.css'

import CODE from './shader.wgsl?raw'
import { vec4, vec3, mat4 } from 'gl-matrix'

// SETUP ---------------------------------------------------------------------

// import { Camera, Entity, Model, Transform } from 'engine/core/core.js'
import { Entity } from './core/entity.js'

import { GLTFLoader } from 'engine/loaders/GLTFLoader.js'

import { ResizeSystem } from 'engine/systems/ResizeSystem.js'
import { UpdateSystem } from 'engine/systems/UpdateSystem.js'

import { createRendererEngine } from './engine/renderer.js'

// -------------------------------------------------------------

const CANVAS = document.querySelector('canvas')
if (!CANVAS) {
  throw new Error('Could not find canvas!')
}
const renderer = await createRendererEngine({ canvas: CANVAS })

// const loader = new GLTFLoader()
// await loader.load(new URL('../../../models/monkey/monkey.gltf', import.meta.url))

// const scene = loader.loadScene()
// const camera = scene.find((entity) => entity.getComponentOfType(Camera))

// const light = new Entity()
// light.addComponent(
//   new Light({
//     color: [100, 150, 200],
//   }),
// )
// scene.push(light)

// function update(t, dt) {
//   for (const entity of scene) {
//     for (const component of entity.components) {
//       component.update?.(t, dt)
//     }
//   }
// }

// function render() {
//   renderer.render(scene, camera)
// }

// function resize({ displaySize: { width, height } }) {
//   camera.getComponentOfType(Camera).aspect = width / height
// }

// new ResizeSystem({ canvas, resize }).start()
// new UpdateSystem({ update, render }).start()
