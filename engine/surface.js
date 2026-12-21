import { local } from '../locale/language.js'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { evaluate, variables } from './vm.js'
let renderer, camera, scene, mesh, orbit
export async function render({ root, dark, spec, state, view, changed, viewport }) {
  const n = 64
  const heights = JSON.parse(
    await evaluate(
      variables(state) +
        'JSON.stringify(Array.from({length:4225},(_,i)=>{const x=i%65/6.4-5,y=5-Math.floor(i/65)/6.4;return (' +
        spec.content +
        ')}))',
      { expression: true },
    ),
  )
  if (
    !Array.isArray(heights) ||
    heights.length !== 4225 ||
    !heights.every((z) => Number.isFinite(z) && Math.abs(z) < 1e9)
  )
    throw Error(
      local('曲面在采样区域内必须为有限数值。', 'The surface must be finite in the sampled region.'),
    )
  if (!renderer) {
    renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true })
    root.append(renderer.domElement)
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    scene = new THREE.Scene()
    camera = new THREE.PerspectiveCamera(38, 1, 0.1, 200)
    camera.up.set(0, 0, 1)
    camera.position.set(11, -14, 11)
    orbit = new OrbitControls(camera, renderer.domElement)
    orbit.minDistance = 3
    orbit.maxDistance = 55
    if (view.camera) {
      camera.position.fromArray(view.camera)
      orbit.target.fromArray(view.camera, 3)
      orbit.update()
    }
    const draw = () => renderer.render(scene, camera)
    orbit.addEventListener('end', () => {
      view.camera = [...camera.position.toArray(), ...orbit.target.toArray()]
      changed()
    })
    orbit.addEventListener('change', draw)
    const resize = () => {
      camera.aspect = root.clientWidth / root.clientHeight
      camera.updateProjectionMatrix()
      renderer.setSize(root.clientWidth, root.clientHeight)
      draw()
    }
    new ResizeObserver(resize).observe(root)
    scene.background = new THREE.Color(dark ? 0x161b22 : 0xffffff)
    mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10, n, n),
      new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, shininess: 12 }),
    )
    const sun = new THREE.DirectionalLight(0xffffff, 2.1)
    sun.position.set(-4, -3, 10)
    scene.add(mesh, new THREE.AxesHelper(6), sun, new THREE.AmbientLight(0xffffff, 1.4))
    resize()
  }
  const max = Math.max(1, ...heights.map(Math.abs)),
    colors = []
  heights.forEach((z, i) => {
    mesh.geometry.attributes.position.setZ(i, z * Math.min(1, 4 / max))
    colors.push(...new THREE.Color().setHSL(0.64 - 0.25 * (z / max + 1), 0.65, 0.49).toArray())
  })
  mesh.geometry.attributes.position.needsUpdate = true
  mesh.geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  mesh.geometry.computeVertexNormals()
  renderer.render(scene, camera)
  const syncControls = (full) => {
    orbit.enableZoom = orbit.enablePan = !full
    document.querySelector('#note').textContent =
      local('拖动旋转 · ', 'Drag to rotate · ') +
      (full ? local('捏合缩放 · ', 'Pinch to zoom · ') : local('滚轮缩放 · ', 'Scroll to zoom · ')) +
      'x, y ∈ [−5, 5]' +
      (max > 4 ? local(' · z 轴显示比例 ×', ' · z scale × ') + (4 / max).toPrecision(3) : '')
  }
  if (viewport) viewport.onChange = syncControls
  syncControls(!!viewport?.active)
}
export function png() {
  return renderer.domElement.toDataURL()
}
