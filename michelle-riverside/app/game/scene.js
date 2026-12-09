import * as THREE from 'three'
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import {RoundedBoxGeometry} from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

// A low-poly riverbank under cherry blossoms, looking out at the Toronto skyline,
// with a black cat who fishes. river.js drives it through frame(depth, ripple, splash) and animate().

const canvas = document.getElementById('world')
const stage = canvas.closest('.scene')
const catButton = document.getElementById('cat')
const motion = matchMedia('(prefers-reduced-motion: reduce)')
const state = {depth: 0, ripple: 0, splash: 0, hover: 0, hoverTarget: 0}

let seed = 3542
const random = () => {seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296}
const pick = list => list[Math.floor(random() * list.length)]
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
const lerp = (a, b, t) => a + (b - a) * t
// How fast the world falls away with distance (see "Look" near the end): the ground sinks by CURVE times
// the square of its depth from the camera, so the far shore rolls gently over the horizon
const CURVE = .0006

let renderer = null
try {
  renderer = new THREE.WebGLRenderer({canvas, antialias: true})
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5))
  // No shadow maps: soft painted ovals under things ground them instead (see "Soft round shadows")
} catch {
  renderer = null
}

const world = new THREE.Scene()
world.fog = new THREE.Fog('#b9a3cf', 30, 120)
const camera = new THREE.PerspectiveCamera(38, 16 / 9, .1, 400)

const hemi = new THREE.HemisphereLight('#efe6ff', '#3f8f80', 1.5)
world.add(hemi)
const sun = new THREE.DirectionalLight('#ffeef4', 2)
sun.position.set(-6, 10, 7)
world.add(sun)
// A warm rim light from behind and to the right, opposite the key, to edge shapes against the sky
const rim = new THREE.DirectionalLight('#ffb98f', 1.4)
rim.position.set(6, 4.5, -9)
world.add(rim)

// The diorama palette: ink plum, lavender, sage, blush and cream. Every colour in the scene is drawn
// toward the nearest of these five in hue and saturation, keeping most of its own lightness, so
// objects keep their light and dark shading but read as one family. The cat's eyes and the true
// blacks and whites (used under vertex and instance colours) are left as they are.
const palette = ['#3a3354', '#a89cc8', '#7fb5a3', '#f3b8c2', '#f7ecdc'].map(c => new THREE.Color(c))
const exact = new Set(['#d2f7c2', '#a6d891', '#ffffff', '#101116', '#15161c', '#0d0e13'])
// Colours that define the cat's outfits and the bark only lean gently toward the palette, so the
// raincoat stays yellow, the beanie red and the boots and trunk brown, just softer.
const gentle = new Set(['#f5c22e', '#e4536d', '#cf9645', '#4a3426', '#7a4f2c', '#82684f'])
const ours = {}, theirs = {}
function tone(hex, pull = .45) {
  if (typeof hex !== 'string' || exact.has(hex.toLowerCase())) return hex
  if (gentle.has(hex.toLowerCase())) return soften(hex)
  const c = new THREE.Color(hex)
  let nearest = palette[0], gap = Infinity
  for (const p of palette) {
    const d = (p.r - c.r) ** 2 + (p.g - c.g) ** 2 + (p.b - c.b) ** 2
    if (d < gap) {gap = d; nearest = p}
  }
  c.getHSL(ours); nearest.getHSL(theirs)
  let turn = theirs.h - ours.h
  turn -= Math.round(turn) // the short way round the colour wheel
  c.setHSL((ours.h + turn * pull + 1) % 1, lerp(ours.s, theirs.s, pull), lerp(ours.l, theirs.l, pull * .35))
  return '#' + c.getHexString()
}
function soften(hex) {
  // Lift into pastel: a little less saturation, a little more light, no change of hue
  const c = new THREE.Color(hex)
  c.getHSL(ours)
  c.setHSL(ours.h, ours.s * .78, lerp(ours.l, .8, .15))
  return '#' + c.getHexString()
}
const toned = extra => extra.emissive ? {...extra, emissive: tone(extra.emissive)} : extra
// Matte Lambert surfaces: soft painted shading with no shine, and cheaper per pixel than physically based
// materials. Roughness and metalness, which Lambert lacks, are dropped from the options.
const solid = (color, {roughness, metalness, ...extra} = {}) => new THREE.MeshLambertMaterial({color: tone(color), flatShading: true, ...toned(extra)})
const flat = (color, extra = {}) => new THREE.MeshBasicMaterial({color: tone(color), ...toned(extra)})
function add(parent, geometry, material, position = [0, 0, 0], rotation, scale) {
  const mesh = new THREE.Mesh(geometry, material)
  mesh.position.set(...position)
  if (rotation) mesh.rotation.set(...rotation)
  if (scale) mesh.scale.set(...scale)
  mesh.castShadow = mesh.receiveShadow = !(material instanceof THREE.MeshBasicMaterial)
  parent.add(mesh)
  return mesh
}
// Merges every static mesh under root that looks the same into one mesh, so the
// scenery draws in a few dozen calls instead of a thousand. Materials that change
// with the time of day are matched by identity; the rest by how they look.
const live = new Set()
function looks(m) {
  if (live.has(m) || m.map || m.bumpMap) return m.uuid
  return [m.type, m.color?.getHex(), m.emissive?.getHex(), m.emissiveIntensity, m.roughness, m.metalness,
    m.transparent, m.opacity, m.side, m.vertexColors, m.flatShading, m.fog, m.depthWrite].join()
}
function bake(root) {
  root.updateMatrixWorld(true)
  const inverse = root.matrixWorld.clone().invert()
  const batches = new Map()
  root.traverse(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh || !mesh.visible || Array.isArray(mesh.material)) return
    const relative = new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld)
    if (relative.determinant() < 0) return
    const key = looks(mesh.material) + '|' + mesh.castShadow + mesh.receiveShadow + '|' + mesh.layers.mask
    if (!batches.has(key)) batches.set(key, [])
    batches.get(key).push([mesh, relative])
  })
  for (const batch of batches.values()) {
    if (batch.length < 2) continue
    const [first] = batch[0]
    const parts = batch.map(([mesh, relative]) => {
      const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone()
      for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && !(name === 'uv' && mesh.material.map) && !mesh.material.userData.keep?.includes(name)) g.deleteAttribute(name)
      if (!g.attributes.normal) g.computeVertexNormals()
      return g.applyMatrix4(relative)
    })
    const merged = mergeGeometries(parts)
    if (!merged) continue
    const mesh = new THREE.Mesh(merged, first.material)
    mesh.castShadow = first.castShadow
    mesh.receiveShadow = first.receiveShadow
    mesh.layers.mask = first.layers.mask
    for (const [old] of batch) old.removeFromParent()
    root.add(mesh)
  }
  // Drop groups that were emptied by the merge
  const empty = []
  root.traverse(o => {if (o !== root && !o.isMesh && !o.children.length) empty.push(o)})
  empty.forEach(o => o.removeFromParent())
}

// Normals partway between flat (amount 0, one direction per face) and smooth (amount 1, averaged
// where faces meet), for softened facets
function between(geometry, amount) {
  const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
  const p = g.attributes.position
  const key = i => `${p.getX(i).toFixed(4)},${p.getY(i).toFixed(4)},${p.getZ(i).toFixed(4)}`
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  const faces = [], shared = new Map()
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2)
    const face = new THREE.Vector3().crossVectors(c.clone().sub(b), a.clone().sub(b))
    const normal = face.clone().normalize()
    faces.push(normal)
    for (let k = 0; k < 3; k++) {
      const id = key(i + k)
      shared.set(id, (shared.get(id) || new THREE.Vector3()).add(face)) // weighted by face area
    }
  }
  const normals = new Float32Array(p.count * 3), n = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    n.copy(shared.get(key(i))).normalize().multiplyScalar(amount).addScaledVector(faces[Math.floor(i / 3)], 1 - amount).normalize()
    normals.set([n.x, n.y, n.z], i * 3)
  }
  g.setAttribute('normal', new THREE.BufferAttribute(normals, 3))
  return g
}

function jitter(geometry, amount) {
  const p = geometry.attributes.position
  const moved = new Map()
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`
    if (!moved.has(key)) moved.set(key, [(random() - .5) * amount, (random() - .5) * amount, (random() - .5) * amount])
    const [x, y, z] = moved.get(key)
    p.setXYZ(i, p.getX(i) + x, p.getY(i) + y, p.getZ(i) + z)
  }
  return geometry
}

// Painted textures ------------------------------------------------------
// Small tiles drawn once at start-up. They use their own random sequence, so the seeded layout of
// the trees, rocks and grass is untouched.
let grain = 917
const speck = () => {grain = (Math.imul(grain, 1664525) + 1013904223) >>> 0; return grain / 4294967296}
function canvasTexture(size, draw) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d'), size)
  const texture = new THREE.CanvasTexture(c)
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping
  return texture
}
// Draws a shape at (x, y) and again across each edge it might cross, so the tile repeats without seams
function wrapped(size, x, y, reach, draw) {
  for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
    if (x + dx + reach > 0 && x + dx - reach < size && y + dy + reach > 0 && y + dy - reach < size) draw(x + dx, y + dy)
  }
}
function blot(g, size, x, y, r, rgb, alpha) {
  wrapped(size, x, y, r, (px, py) => {
    const glow = g.createRadialGradient(px, py, 0, px, py, r)
    glow.addColorStop(0, `rgba(${rgb},${alpha})`)
    glow.addColorStop(1, `rgba(${rgb},0)`)
    g.fillStyle = glow
    g.fillRect(px - r, py - r, r * 2, r * 2)
  })
}
// Grass: soft blotches of warm, sunlit yellow-green and cool teal, then a fine painted speckle. It
// multiplies the ground's own colours, so it is drawn in near-white tints.
const grassTexture = canvasTexture(256, (g, size) => {
  g.fillStyle = 'rgb(236,236,232)'
  g.fillRect(0, 0, size, size)
  for (let i = 0; i < 70; i++) {
    const warm = speck() < .5
    blot(g, size, speck() * size, speck() * size, 14 + speck() * 30, warm ? '255,244,170' : '140,186,196', warm ? .75 : .7)
  }
  for (let i = 0; i < 520; i++) {
    const light = speck() < .55
    blot(g, size, speck() * size, speck() * size, 3 + speck() * 5, light ? '255,255,214' : '128,172,176', light ? .6 : .55)
  }
})
// Leaves: overlapping rounded leaves, each lit along its upper edge, in pale greys that the canopy's
// seasonal colour tints
const leafTexture = canvasTexture(128, (g, size) => {
  g.fillStyle = 'rgb(214,214,214)'
  g.fillRect(0, 0, size, size)
  for (let i = 0; i < 150; i++) {
    const x = speck() * size, y = speck() * size, turn = speck() * Math.PI, length = 6 + speck() * 6, shade = Math.round(180 + speck() * 60)
    wrapped(size, x, y, length, (px, py) => {
      g.fillStyle = `rgb(${shade},${shade},${shade})`
      g.beginPath(); g.ellipse(px, py, length, length * .55, turn, 0, Math.PI * 2); g.fill()
      g.fillStyle = 'rgba(255,255,255,.35)'
      g.beginPath(); g.ellipse(px, py - length * .2, length * .7, length * .25, turn, 0, Math.PI * 2); g.fill()
    })
  }
})
leafTexture.repeat.set(3, 2)

// Sky ----------------------------------------------------------------
const skyGeometry = new THREE.SphereGeometry(200, 32, 20)
skyGeometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(skyGeometry.attributes.position.count * 3), 3))
world.add(new THREE.Mesh(skyGeometry, new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false})))
const cloudMaterial = solid('#e6ddf6', {fog: false, transparent: true, opacity: .9, emissive: '#d8cdf2', emissiveIntensity: .7})
const clouds = []
for (let n = 0; n < 14; n++) {
  const cloud = new THREE.Group()
  const material = cloudMaterial
  const puffs = 3 + Math.floor(random() * 3)
  for (let k = 0; k < puffs; k++) {
    const r = 2 + random() * 2.5
    add(cloud, jitter(new THREE.IcosahedronGeometry(r, 0), r * .3), material, [(k - puffs / 2) * 2.6 + random(), random() * 1.2, random() * 2], null, [1.5, .55, 1])
  }
  cloud.traverse(o => {o.castShadow = o.receiveShadow = false})
  bake(cloud) // one draw per cloud rather than one per puff
  cloud.position.set(-110 + n * 16 + random() * 8, 38 + random() * 22, -120 - random() * 40) // high enough to leave the title a clear band of sky
  cloud.userData.speed = .35 + random() * .4
  world.add(cloud)
  clouds.push(cloud)
}

// Riverbanks -----------------------------------------------------------
// The river runs away from the viewer and opens into the lake.
const leftBank = z => -3.6 - Math.max(0, -z - 1) * 1.5 + .45 * Math.sin(z * .7)
const rightBank = z => 2 + Math.max(0, -z - 2) * 1.7 + .35 * Math.sin(z * .9 + 1)
const inWater = (x, z) => Math.min(x - leftBank(z), rightBank(z) - x)
function ground(x, z) {
  const d = inWater(x, z)
  if (d > 0) return Math.max(-.7, -d * .5) - .06
  const hills = Math.max(0, .25 * Math.sin(x * .45 + 1) * Math.cos(z * .4) + .12 * Math.sin(x * 1.1 + z * .9))
  return Math.min(.32, -.06 - d * .45) + hills * Math.min(1, -d / 2)
}

let terrainColor, terrainBase, terrainHeight, terrainX, terrainZ
{
  const geometry = new THREE.PlaneGeometry(48, 32, 120, 80).rotateX(-Math.PI / 2).translate(0, 0, -8)
  const p = geometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) + (random() - .5) * .2, z = p.getZ(i) + (random() - .5) * .2
    p.setXYZ(i, x, ground(x, z), z)
  }
  const loose = geometry.toNonIndexed()
  const q = loose.attributes.position, kept = [], colors = [], kinds = []
  const grass = ['#36a88e', '#2e9a82', '#44b59b', '#2a8f78', '#a6c95e'].map(c => new THREE.Color(tone(c)))
  const sand = ['#dcc391', '#d0b581'].map(c => new THREE.Color(tone(c)))
  const bed = ['#5c9f9b', '#4f9290'].map(c => new THREE.Color(tone(c)))
  for (let i = 0; i < q.count; i += 3) {
    const y = (q.getY(i) + q.getY(i + 1) + q.getY(i + 2)) / 3
    if (y < -.32) continue // deep water shows the sky through it instead
    const x = (q.getX(i) + q.getX(i + 1) + q.getX(i + 2)) / 3
    const z = (q.getZ(i) + q.getZ(i + 1) + q.getZ(i + 2)) / 3
    const patch = Math.sin(x * .9) + Math.cos(z * .8) + Math.sin((x + z) * .6)
    const color = y < -.12 ? pick(bed) : y < .1 ? pick(sand) :
      random() < .05 ? grass[4] : patch > 1.2 ? grass[2] : patch < -1.2 ? grass[3] : grass[random() < .5 ? 0 : 1]
    const kind = y < -.12 ? 0 : y < .1 ? 1 : 2
    for (let k = 0; k < 3; k++) {
      kept.push(q.getX(i + k), q.getY(i + k), q.getZ(i + k))
      colors.push(color.r, color.g, color.b)
      kinds.push(kind)
    }
  }
  // Each corner takes the average colour of the faces of its own kind that meet there, so grass and sand
  // each shade smoothly under the painted texture, while the edge between them stays crisp
  const corner = i => kept[i * 3].toFixed(3) + ',' + kept[i * 3 + 2].toFixed(3) + ',' + kinds[i], sums = new Map()
  for (let i = 0; i < kept.length / 3; i++) {
    const sum = sums.get(corner(i)) || [0, 0, 0, 0]
    sum[0] += colors[i * 3]; sum[1] += colors[i * 3 + 1]; sum[2] += colors[i * 3 + 2]; sum[3]++
    sums.set(corner(i), sum)
  }
  for (let i = 0; i < kept.length / 3; i++) {
    const [r, g, b, n] = sums.get(corner(i))
    colors[i * 3] = r / n; colors[i * 3 + 1] = g / n; colors[i * 3 + 2] = b / n
  }
  const terrain = new THREE.BufferGeometry()
  terrain.setAttribute('position', new THREE.Float32BufferAttribute(kept, 3))
  terrain.setAttribute('uv', new THREE.Float32BufferAttribute(kept.flatMap((v, i) => i % 3 === 1 ? [] : [v * .16]), 2))
  terrainColor = new THREE.Float32BufferAttribute(colors, 3)
  terrainBase = Float32Array.from(colors)
  terrainHeight = kept.filter((_, i) => i % 3 === 1)
  terrainX = kept.filter((_, i) => i % 3 === 0)
  terrainZ = kept.filter((_, i) => i % 3 === 2)
  terrain.setAttribute('color', terrainColor)
  terrain.setAttribute('normal', between(terrain, 1).attributes.normal)
  add(world, terrain, solid('#ffffff', {vertexColors: true, flatShading: false, map: grassTexture}))
}

const waterMaterial = solid('#4f96c6', {transparent: true, opacity: .62, roughness: .25})
const waterGeometry = new THREE.PlaneGeometry(48, 32, 72, 48).rotateX(-Math.PI / 2).translate(0, 0, -8)
const waterBase = Float32Array.from(waterGeometry.attributes.position.array)
add(world, waterGeometry, waterMaterial).castShadow = false
add(world, new THREE.PlaneGeometry(400, 160, 40, 32).rotateX(-Math.PI / 2), waterMaterial, [0, 0, -104]).castShadow = false // divided so it can curve with the world
function waves(t) {
  const p = waterGeometry.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = waterBase[i * 3], z = waterBase[i * 3 + 2]
    p.setY(i, .035 * Math.sin(x * 1.7 + t * 1.3) + .03 * Math.cos(z * 2.1 - t * 1.1))
  }
  p.needsUpdate = true
}

// Toronto skyline on the far shore ----------------------------------------
const skyline = new THREE.Group()
// Every building shares one material: its colour is painted into the geometry and its window glow is picked from
// facadeGlow by a per-vertex facade number, so all the near buildings draw in one call (and the far ones in another)
const facade = solid('#ffffff', {vertexColors: true})
facade.userData.keep = ['color', 'facade'] // the attributes bake must not strip
const buildingMaterials = [facade]
const facades = new Map(), facadeGlow = []
const toneColour = tone // the plans below name their colour "tone" too
const unreflected = new Set() // thin waterfront parts (seawall, sidewalk) the reflection can skip
const towerGlass = solid('#4f4a72', {roughness: .35})
// After dark the CN Tower wears Raptors red the way the real one does: the concrete stays dark, while a thin red
// strip runs up the front of the shaft, the pod's rings glow red under a band of warm white lights, and the mast
// above glows red to the tip. The stadium's dome glows blue. (See setMood.)
const towerLit = [towerGlass], podLights = solid('#eeedea', {roughness: .5})
const dome = solid('#ffffff', {roughness: .5, emissive: '#ffffff', emissiveIntensity: .12})
const landmarks = new Set([dome]) // the CN Tower's and the dome's materials, for the hover picture
{
  const shoreZ = -34
  for (let x = -60; x < 60; x += 1.6 + random() * 2) {
    if (Math.abs(x) < 6.2 || Math.abs(x - 8) < 1.2) continue
    add(skyline, new THREE.IcosahedronGeometry(.45 + random() * .3, 0), solid(pick(['#2f9a82', '#3aa88f', '#e597b2'])), [x, .45, shoreZ + .45])
  }
  const glass = ['#6f78a8', '#8a8fbf', '#5b6496', '#9aa0c9', '#7380ad', '#a7a9d0', '#4f5788', '#8d9bc4']
  const stone = ['#c7a9b6', '#d9cbd3', '#b59eab', '#e3d6dc']
  // Every building is planned first (drawing the same random numbers as ever, so the skyline keeps its shape),
  // then built with less detail the further back its row stands, Breath of the Wild style for a camera that never moves:
  // - the front two rows keep their rooftop blocks;
  // - the back two rows (FAR and beyond) are plain boxes, neighbours of similar height merged into one wider block,
  //   and are painted into a backdrop picture rather than drawn as 3D every frame (see "The painted backdrop");
  // - a building wholly hidden behind a nearer one, from both the widest and the tallest framing, is never built.
  const FAR = 2
  const plans = []
  for (let row = 0; row < 4; row++) {
    for (let x = -55; x < 60; ) {
      const w = 1.1 + random() * 1.8, d = 1.1 + random() * 1.6
      const z = shoreZ - 1.5 - row * 3.4 - random() * 1.2
      const downtown = Math.exp(-(((x - 5) / 15) ** 2))
      const clear = (row < 3 && Math.abs(x + w / 2) < 6.4) || (row === 0 && Math.abs(x + w / 2 - 8) < 1.8)
      if (!clear) {
        const h = 1.2 + random() * 1.8 + downtown * (1.5 + random() * 6) + row * .5
        const tone = random() < .7 ? pick(glass) : pick(stone)
        // Buildings come in a facade per colour, in three window-glow variants
        const key = tone + Math.abs(Math.round(x * 3)) % 3
        if (!facades.has(key)) facades.set(key, [facades.size, new THREE.Color(toneColour(tone))])
        const plan = {row, x0: x, x1: x + w, h, z, d, facade: facades.get(key), top: 0, topWidth: 0}
        if (h > 4.5 && random() < .6) {
          plan.top = .5 + random() * 1.4
          plan.topWidth = w * (.5 + random() * .3)
        }
        plans.push(plan)
      }
      x += w + .15 + random() * .5
    }
  }
  const blocks = []
  for (const plan of plans) {
    const last = blocks[blocks.length - 1]
    if (plan.row >= FAR && last?.row === plan.row && Math.abs(last.h - plan.h) < 1 && plan.x1 - last.x0 < 5) {
      last.x1 = plan.x1; last.h = Math.max(last.h, plan.h); last.d = Math.max(last.d, plan.d)
    } else blocks.push(plan.row >= FAR ? {...plan, top: 0} : plan)
  }
  // Hidden or not, judged from the camera at both ends of its framing (see aim), in the city's own units before
  // it is lifted and shrunk. From the eye, a box spans a range of directions across (x over distance) and its top
  // edge sits at a steepness (height over distance); each is taken at whichever face, front or back, shows the most
  // of a far box and the least of a near one. A building is hidden when nearer buildings (and the stadium dome)
  // whose tops stand higher together cover its whole width, gaps between them included.
  const views = [[.3, 2.5, 8.8], [2.2, 3.1, 12.4]].map(([x, y, z]) => [x / .72, y / .72 - .9, (z + 34 * .28) / .72])
  const stadiumTop = {row: -1, x0: -4, x1: 4, h: 3.2, z: shoreZ - 5.4, d: 0, top: 0}
  const hidden = block => views.every(([cx, cy, cz]) => {
    const reach = ({z, d}) => [cz - z - d / 2, cz - z + d / 2]
    const steep = (box, most) => (most ? Math.max : Math.min)(...reach(box).map(d => (box.h + (most ? box.top : 0) - cy) / d))
    const span = (box, most) => {
      const left = reach(box).map(d => (box.x0 - cx) / d), right = reach(box).map(d => (box.x1 - cx) / d)
      return most ? [Math.min(...left), Math.max(...right)] : [Math.max(...left), Math.min(...right)]
    }
    const height = steep(block, true), [from, to] = span(block, true)
    const covers = [stadiumTop, ...blocks]
      .filter(near => near !== block && (near === stadiumTop ? block.z < near.z : near.row < block.row) && steep(near, false) > height + .002)
      .map(near => span(near, false)).filter(([l, r]) => r > from && l < to).sort((m, n) => m[0] - n[0])
    let reached = from
    for (const [l, r] of covers) {
      if (l > reached + .0005) return false
      reached = Math.max(reached, r)
    }
    return reached >= to
  })
  const shown = blocks.filter(block => !hidden(block))
  for (const block of shown) {
    const mid = (block.x0 + block.x1) / 2
    const painted = geometry => {
      const [id, colour] = block.facade, count = geometry.attributes.position.count
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({length: count}, () => [colour.r, colour.g, colour.b]).flat(), 3))
      geometry.setAttribute('facade', new THREE.Float32BufferAttribute(new Array(count).fill(id), 1))
      return geometry
    }
    const parts = [add(skyline, painted(new THREE.BoxGeometry(block.x1 - block.x0, block.h, block.d)), facade, [mid, block.h / 2, block.z])]
    if (block.top) parts.push(add(skyline, painted(new THREE.BoxGeometry(block.topWidth, block.top, block.d * .6)), facade, [mid, block.h + block.top / 2, block.z]))
    if (block.row >= FAR) parts.forEach(part => part.layers.set(1))
  }

  // The stadium, with its white domed roof
  const stadium = new THREE.Group()
  stadium.position.set(0, 0, shoreZ - 5.4)
  add(stadium, new THREE.CylinderGeometry(5.6, 5.8, 1.7, 22), solid('#d4cbd8'), [0, .85, 0])
  add(stadium, new THREE.CylinderGeometry(5.64, 5.64, .38, 22), solid('#3e4a5a', {roughness: .4}), [0, .55, 0])
  add(stadium, new THREE.CylinderGeometry(5.63, 5.63, .16, 22), flat('#e0303f'), [0, 1.3, 0])
  add(stadium, new THREE.SphereGeometry(5.65, 22, 5, 0, Math.PI * 2, 0, Math.PI / 2), dome, [0, 1.7, 0], null, [1, .38, 1])
  add(stadium, new THREE.TorusGeometry(5.65, .1, 4, 26), solid('#eeeeec'), [0, 1.7, 0], [Math.PI / 2, 0, 0])
  skyline.add(stadium)

  // The tower
  const tower = new THREE.Group()
  tower.position.set(8, 0, shoreZ - 1.4)
  const concrete = solid('#b9acbd', {roughness: .7})
  const white = podLights
  const dark = towerGlass
  const mast = solid('#b9acbd', {roughness: .7}), antenna = solid('#6f7378'), stripe = solid('#b9acbd', {roughness: .7})
  towerLit.push(mast, antenna, stripe)
  ;[concrete, white, dark, mast, antenna, stripe].forEach(m => landmarks.add(m))
  add(tower, new THREE.CylinderGeometry(.34, 1.05, 11.4, 3), concrete, [0, 5.7, 0])
  // The strip: a sliver of a slightly larger shaft, pinched flat so only its front edge stands proud
  add(tower, new THREE.CylinderGeometry(.36, 1.09, 11.3, 3), stripe, [0, 5.65, 0], null, [.08, 1, 1])
  add(tower, new THREE.CylinderGeometry(1.3, 1.3, .3, 14), white, [0, 11.35, 0])
  add(tower, new THREE.CylinderGeometry(1.5, 1.32, .6, 14), dark, [0, 11.8, 0])
  add(tower, new THREE.CylinderGeometry(1.42, 1.5, .4, 14), concrete, [0, 12.3, 0])
  add(tower, new THREE.CylinderGeometry(1.1, 1.3, .3, 14), dark, [0, 12.65, 0])
  add(tower, new THREE.CylinderGeometry(.28, .33, 2.6, 6), mast, [0, 14.1, 0])
  add(tower, new THREE.CylinderGeometry(.48, .42, .45, 10), dark, [0, 15.5, 0])
  add(tower, new THREE.CylinderGeometry(.2, .26, 1.2, 6), mast, [0, 16.3, 0])
  add(tower, new THREE.CylinderGeometry(.05, .17, 3.4, 5), antenna, [0, 18.6, 0])
  skyline.add(tower)

  // Lift the city onto a waterfront: a seawall, a sidewalk and a road behind. (Railings and lamp posts are too
  // thin to read from across the river, so there are none.)
  const lift = .9
  skyline.children.forEach(part => {part.position.y += lift})
  const shore = ['#a49cb3', '#857d98', '#e8e0ea', '#615b77'].map(c => solid(c))
  add(skyline, new THREE.BoxGeometry(220, lift + .4, 26), shore[0], [0, lift / 2 - .2, shoreZ - 10])
  add(skyline, new THREE.BoxGeometry(220, lift + .5, .5), shore[1], [0, lift / 2 - .25, shoreZ + 3])
  add(skyline, new THREE.BoxGeometry(220, .08, 2.5), shore[2], [0, lift + .04, shoreZ + 1.7])
  add(skyline, new THREE.BoxGeometry(220, .05, 1.5), shore[3], [0, lift + .025, shoreZ - .4])
  shore.forEach(m => unreflected.add(m))
}
// The far city is too far away for its shadows to reach the riverbank.
towerLit.forEach(m => live.add(m))
live.add(podLights)
live.add(dome)
buildingMaterials.forEach(m => live.add(m))
skyline.traverse(o => {o.castShadow = false})
bake(skyline)
// Shrink it toward the shoreline so the whole tower fits on screen
skyline.scale.setScalar(.72)
skyline.position.z = -34 * .28
world.add(skyline)
// Its reflection, seen through the water
const reflection = skyline.clone()
reflection.scale.y = -.72
reflection.traverse(o => {o.castShadow = o.receiveShadow = false})
// The seawall and sidewalk are too thin and too close to the waterline to read in the rippled water,
// so the reflection leaves them out; the buildings, tower, stadium and shrubs stay.
reflection.children.filter(o => unreflected.has(o.material)).forEach(o => reflection.remove(o))
world.add(reflection)
// Every material the far city is drawn with, for its painted haze (see "Look")
const cityMaterials = new Set()
const cityDim = {value: 1} // how much of the city's hazy colour is kept, darker at night (see setMood)
skyline.traverse(o => {if (o.material) cityMaterials.add(o.material)})
// The painted backdrop: the far rows (and their reflection) live on render layer 1, which the main view skips.
// They are painted at half size into a picture, only when the light, season or framing changes, and that picture
// is shown on one card standing just behind the near rows, which hide it where they stand in front. The card
// reads the picture by screen position, so it lines up exactly, and adds a little more haze so it sits furthest back.
for (const light of [hemi, sun, rim]) light.layers.enable(1)
const farPicture = new THREE.WebGLRenderTarget(1, 1, {type: THREE.HalfFloatType})
const farScreen = new THREE.Vector2(), farClear = new THREE.Color()
const farCard = new THREE.Mesh(new THREE.PlaneGeometry(400, 120), new THREE.ShaderMaterial({
  uniforms: {picture: {value: farPicture.texture}, screen: {value: farScreen}, hazeColor: {value: world.fog.color}, haze: {value: .3}},
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
  // The picture's edges blend with its clear background, so colour is divided back out of coverage
  fragmentShader: `uniform sampler2D picture; uniform vec2 screen; uniform vec3 hazeColor; uniform float haze;
  void main() {
    vec4 paint = texture2D( picture, gl_FragCoord.xy / screen );
    if ( paint.a < .02 ) discard;
    gl_FragColor = vec4( mix( paint.rgb / paint.a, hazeColor, haze ), smoothstep( .15, .75, paint.a ) );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
  transparent: true, depthWrite: false, fog: false,
}))
farCard.position.z = -41.2 * .72 - 34 * .28 // just behind the second row's buildings
world.add(farCard)
// Glow: soft light that hangs in the damp night air around the lit tower, and a warm haze of city light along the
// skyline. Each is a soft-edged card drawn additively, lined up with the tower in the city's own coordinates; their
// strength follows the time of day (none by day, a trace at sunset, full at night).
const glows = []
const domeGlows = []
{
  const soft = (draw) => {
    const t = canvasTexture(128, draw)
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    return t
  }
  const round = soft((g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2)
    r.addColorStop(0, '#ffffffff'); r.addColorStop(.35, '#ffffff66'); r.addColorStop(1, '#ffffff00')
    g.fillStyle = r; g.fillRect(0, 0, n, n)
  })
  const beam = soft((g, n) => {
    const across = g.createLinearGradient(0, 0, n, 0)
    across.addColorStop(0, '#ffffff00'); across.addColorStop(.5, '#ffffffff'); across.addColorStop(1, '#ffffff00')
    g.fillStyle = across; g.fillRect(0, 0, n, n)
    g.globalCompositeOperation = 'destination-in'
    const along = g.createLinearGradient(0, 0, 0, n)
    along.addColorStop(0, '#ffffff00'); along.addColorStop(.15, '#ffffffff'); along.addColorStop(.85, '#ffffffff'); along.addColorStop(1, '#ffffff00')
    g.fillStyle = along; g.fillRect(0, 0, n, n)
  })
  const rising = soft((g, n) => {
    const up = g.createLinearGradient(0, n, 0, 0)
    up.addColorStop(0, '#ffffffff'); up.addColorStop(.4, '#ffffff70'); up.addColorStop(1, '#ffffff00')
    g.fillStyle = up; g.fillRect(0, 0, n, n)
  })
  const air = new THREE.Group()
  air.scale.setScalar(.72)
  air.position.copy(skyline.position)
  world.add(air)
  const lift = .9, front = -35.4 + 1.6 // just in front of the tower, so nearby rooftops don't cut the glow
  const card = (map, color, [w, h], [x, y, z], strength) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false}))
    mesh.position.set(x, y + lift, z)
    air.add(mesh)
    glows.push([mesh, strength])
    return mesh
  }
  card(beam, '#ff3040', [1.6, 12.5], [8, 5.9, front], .5)   // along the red strip
  card(round, '#ffb59a', [6.5, 6.5], [8, 12, front], .55)   // around the pod
  card(beam, '#ff3040', [1.8, 9], [8, 16.4, front], .5)     // up the mast
  card(round, '#ff4050', [3, 3], [8, 18.8, front], .35)     // the tip
  card(rising, '#ffa97a', [240, 9], [0, 3.6, -34 - 15], .1) // the city's own light, hanging over the skyline
  // The dome's halo: a wide, low glow and a brighter heart over the roof, tinted the dome's own light (see setMood)
  domeGlows.push(card(round, '#ffffff', [21, 9], [0, 2.8, -33.2], .85), card(round, '#ffffff', [11, 4.6], [0, 3.2, -33.2], .6))
}
// The reflection and the night glow are painted pictures too, softened once whenever the backdrop is repainted:
// - the reflection (render layer 3, which the main view skips) is smeared mostly downward, the way rippled water
//   stretches a far shore, and shown on a card at the waterline that sways it gently from side to side;
// - the whole city and its reflection (layer 2) are painted small, only their bright parts kept (windows, the red
//   tower, the blue dome), and blurred wide, then added back over the city as a glow, strongest at night.
reflection.traverse(o => o.layers.set(3))
skyline.traverse(o => o.layers.enable(2))
reflection.traverse(o => o.layers.enable(2))
for (const light of [hemi, sun, rim]) light.layers.enable(2), light.layers.enable(3)
const quadScene = new THREE.Scene(), quadCamera = new THREE.Camera()
const blurMaterial = new THREE.ShaderMaterial({
  uniforms: {map: {value: null}, step: {value: new THREE.Vector2()}, bright: {value: 0}, downward: {value: 0}},
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4( position.xy, 0., 1. ); }',
  fragmentShader: `uniform sampler2D map; uniform vec2 step; uniform float bright; uniform float downward; varying vec2 vUv;
  void main() {
    vec4 sum = vec4( 0. ); float total = 0.;
    for ( int i = -6; i <= 6; i++ ) {
      float k = float( i ) + downward * 6., w = exp( -k * k / ( 18. + downward * 54. ) );
      vec4 c = texture2D( map, vUv + step * k ); // downward: only pull from above, so it never climbs
      if ( bright > 0. ) c *= smoothstep( bright, bright * 3., dot( c.rgb, vec3( .3, .59, .11 ) ) / max( c.a, .001 ) );
      sum += c * w; total += w;
    }
    gl_FragColor = sum / total;
  }`,
  blending: THREE.NoBlending, depthTest: false, depthWrite: false,
})
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blurMaterial)
quad.frustumCulled = false
quadScene.add(quad)
const picture = () => new THREE.WebGLRenderTarget(1, 1, {type: THREE.HalfFloatType})
const reflectionPictures = [picture(), picture(), picture()], glowPictures = [picture(), picture(), picture()]
// Renders one layer of the world into the first picture, then blurs it back and forth between the other two
// in passes of [across, down, bright-only threshold, downward only], in texels; returns the finished picture.
function softened([raw, a, b], layer, shrink, passes) {
  raw.setSize(Math.ceil(farScreen.x / shrink), Math.ceil(farScreen.y / shrink))
  a.setSize(raw.width, raw.height); b.setSize(raw.width, raw.height)
  renderer.setRenderTarget(raw)
  camera.layers.set(layer)
  renderer.render(world, camera)
  camera.layers.set(0)
  let from = raw, to = a
  for (const [x, y, bright = 0, downward = 0] of passes) {
    blurMaterial.uniforms.map.value = from.texture
    blurMaterial.uniforms.step.value.set(x / raw.width, y / raw.height)
    blurMaterial.uniforms.bright.value = bright
    blurMaterial.uniforms.downward.value = downward
    renderer.setRenderTarget(to)
    renderer.render(quadScene, quadCamera)
    const done = to
    to = from === raw ? b : from
    from = done
  }
  return from
}
const sink = `vec4 mv = modelViewMatrix * vec4( position, 1. );
  mv.y -= ${CURVE.toFixed(5)} * mv.z * mv.z;
  gl_Position = projectionMatrix * mv;`
const reflectionCard = new THREE.Mesh(new THREE.PlaneGeometry(400, 45).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
  uniforms: {picture: {value: null}, screen: {value: farScreen}, time: {value: 0}},
  vertexShader: `void main() { ${sink} }`,
  fragmentShader: `uniform sampler2D picture; uniform vec2 screen; uniform float time;
  void main() {
    vec2 uv = gl_FragCoord.xy / screen;
    uv.x += ( .0022 * sin( uv.y * 240. + time * 1.7 ) + .0014 * sin( uv.y * 85. - time * 1.1 ) ) * ( 1.4 - uv.y );
    vec4 paint = texture2D( picture, uv );
    if ( paint.a < .01 ) discard;
    gl_FragColor = vec4( paint.rgb / paint.a, smoothstep( 0., .6, paint.a ) * .6 * smoothstep( .2, .38, gl_FragCoord.y / screen.y ) ); // gone before the near banks
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
  transparent: true, depthWrite: false, fog: false,
}))
// It lies nearly flat just above the ripples, from the seawall's foot toward the viewer, tipped up a little at the
// near end to clear the water there, and is laid over the water like a sheen; the banks and the cat hide it.
reflectionCard.position.set(0, .6, (-34 + 3.25) * .72 - 34 * .28 + 22.5)
reflectionCard.rotation.x = .012
reflectionCard.renderOrder = 1 // after the water
world.add(reflectionCard)
const glowCard = new THREE.Mesh(new THREE.PlaneGeometry(400, 120), new THREE.ShaderMaterial({
  uniforms: {picture: {value: null}, screen: {value: farScreen}, strength: {value: 0}},
  vertexShader: 'void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
  fragmentShader: `uniform sampler2D picture; uniform vec2 screen; uniform float strength;
  void main() {
    gl_FragColor = vec4( texture2D( picture, gl_FragCoord.xy / screen ).rgb * strength, 1. );
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`,
  transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
}))
glowCard.position.set(0, 10, (-34 + 5) * .72 - 34 * .28) // over the water just in front of the city, behind the near bank
glowCard.renderOrder = -1
world.add(glowCard)

let farStale = true
function paintFar() {
  farStale = false
  renderer.getDrawingBufferSize(farScreen)
  farPicture.setSize(Math.ceil(farScreen.x / 2), Math.ceil(farScreen.y / 2))
  const alpha = renderer.getClearAlpha()
  renderer.getClearColor(farClear)
  renderer.setRenderTarget(farPicture)
  renderer.setClearColor(0x000000, 0)
  camera.layers.set(1)
  renderer.render(world, camera)
  camera.layers.set(0)
  reflectionCard.material.uniforms.picture.value = softened(reflectionPictures, 3, 2, [[1, 0], [0, 2, 0, 1], [0, 2, 0, 1]]).texture
  if (glowCard.visible) glowCard.material.uniforms.picture.value = softened(glowPictures, 2, 4, [[2, 0, .12], [0, 2], [4, 0], [0, 4], [7, 0], [0, 7]]).texture
  renderer.setRenderTarget(null)
  renderer.setClearColor(farClear, alpha)
}

// Cherry blossoms -------------------------------------------------------
// Trees, fallen blossoms, rocks and grass never move, so they share a group that is merged once built.
const scenery = new THREE.Group()
world.add(scenery)
// A thick trunk under a two-tier rounded canopy that is covered in
// five-petal sakura flowers, peach and pink, with mauve in the gaps.
const blossomTones = ['#f9b3b4', '#fbc9c6', '#f5a3b5', '#fde0dc']
const canopies = []
const flowers = []
// Roughly where the camera sits, for skipping flowers that face away from it
const viewer = new THREE.Vector3(1.2, 2.8, 10.5)
const bulbs = [] // winter string lights, in world space
const shadows = [] // [x, z, radius] of each soft round shadow on the ground
const flowerTones = ['#f7a9aa', '#fab9b6', '#fbcac6', '#fdd8d4', '#f4a1b3', '#f8b8c6'].map(c => new THREE.Color(tone(c)))
const shadowTone = new THREE.Color(tone('#d892ac'))
const up = new THREE.Vector3(0, 0, 1)
// Materials the seasons change. They are shared by every tree, so each merges into one mesh.
const canopyFill = solid('#d892ac', {emissive: '#c97c99', emissiveIntensity: .45, map: leafTexture, emissiveMap: leafTexture})
// Soft snow caps that sit on top of each canopy tier whenever it snows
const snowCap = solid('#ffffff', {roughness: 1, flatShading: false, emissive: '#dfe6f0', emissiveIntensity: .22})
// A puffy cap: the top of a sphere with gentle lumps, whose edge hangs down in rounded drips
function capGeometry() {
  const g = new THREE.SphereGeometry(1, 28, 10, 0, Math.PI * 2, 0, Math.PI * .42)
  const p = g.attributes.position, v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const around = Math.atan2(v.z, v.x)
    v.multiplyScalar(1 + .035 * Math.sin(around * 3) * Math.cos(v.y * 6)) // lumps
    const edge = clamp((.5 - v.y) / .25, 0, 1) // 0 on top, 1 at the rim
    v.y -= edge * .16 * (.55 + .45 * Math.sin(around * 9)) // drips
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}
const groundBlossoms = blossomTones.map(c => flat(c))
const fallingBlossoms = blossomTones.map(c => flat(c, {side: THREE.DoubleSide, transparent: true, opacity: .95}))
let blooms = null, bloomHearts = null
live.add(canopyFill).add(snowCap)
groundBlossoms.forEach(m => live.add(m))
function cherry(x, z, size) {
  const tree = new THREE.Group()
  tree.position.set(x, ground(x, z) - .05, z)
  tree.scale.setScalar(size)
  tree.rotation.y = random() * 6
  shadows.push([x, z, 1.5 * size])
  const bark = solid('#82684f')
  add(tree, new THREE.CylinderGeometry(.3, .4, 1.7, 8), bark, [0, .85, 0])
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * Math.PI * 2 + .4
    // Roots flare out of the trunk and taper down into the ground.
    const dir = new THREE.Vector3(Math.cos(a) * .62, -.78, Math.sin(a) * .62).normalize()
    const root = add(tree, new THREE.ConeGeometry(.17, .7, 5), bark, [Math.cos(a) * .22 + dir.x * .35, .45 + dir.y * .35, Math.sin(a) * .22 + dir.z * .35])
    root.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir)
  }
  for (let k = 0; k < 4; k++) {
    const a = random() * Math.PI * 2
    add(tree, new THREE.ConeGeometry(.05, .2, 3), solid('#3fa88d'), [Math.cos(a) * .6, .1, Math.sin(a) * .6])
  }
  // Two domes: wide below, smaller on top. The filler shows through as mauve shade.
  const domes = [[0, 2.05, 0, 1.4, .8], [0, 2.75, 0, .9, .6]]
  for (const [cx, cy, cz, r, h] of domes) {
    add(tree, new THREE.IcosahedronGeometry(1, 2), canopyFill, [cx, cy, cz], null, [r * .94, h * .94, r * .94])
    add(tree, capGeometry(), snowCap, [cx, cy + h * .04, cz], null, [r * 1.07, h * 1.12, r * 1.07])
  }
  tree.updateMatrixWorld(true)
  domes.forEach(([cx, cy, cz, r, h], d) => {
    const count = Math.round(230 * r * r)
    for (let i = 0; i < count; i++) {
      const y = 1 - (i + .5) / count * 2, ring = Math.sqrt(1 - y * y), turn = i * 2.39996
      if (y < -.55) continue // the underside is hidden in shade
      const dir = new THREE.Vector3(Math.cos(turn) * ring, y, Math.sin(turn) * ring)
      const local = new THREE.Vector3(cx + dir.x * r, cy + dir.y * h, cz + dir.z * r)
      if (d === 0 && (local.x - domes[1][0]) ** 2 / .81 + (local.y - domes[1][1]) ** 2 / .3 + (local.z - domes[1][2]) ** 2 / .81 < 1) continue
      const normal = new THREE.Vector3(dir.x / r, dir.y / h, dir.z / r).normalize()
      normal.x += (random() - .5) * .5; normal.y += (random() - .5) * .5 + .15; normal.z += (random() - .5) * .5
      normal.normalize().applyQuaternion(tree.quaternion)
      const facing = new THREE.Quaternion().setFromUnitVectors(up, normal)
        .multiply(new THREE.Quaternion().setFromAxisAngle(up, random() * Math.PI * 2))
      const shade = Math.floor(random() * flowerTones.length), dusk = y < -.1 ? clamp(-y * 1.4, 0, .7) : 0
      const flower = [local.applyMatrix4(tree.matrixWorld), facing, size * (.9 + random() * .35), shade, dusk]
      if (normal.dot(viewer.clone().sub(flower[0]).normalize()) > -.25) flowers.push(flower)
    }
  })
  // Christmas lights: a strand spiralling down each dome, sitting just proud of the leaves
  domes.forEach(([cx, cy, cz, r, h], d) => {
    const count = Math.round(64 * r), turns = 3.4
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1), y = .82 - t * 1.22, ring = Math.sqrt(1 - y * y), a = t * turns * Math.PI * 2 + d
      const local = new THREE.Vector3(cx + Math.cos(a) * ring * r * 1.05, cy + y * h * 1.05, cz + Math.sin(a) * ring * r * 1.05)
      if (d === 0 && (local.x - domes[1][0]) ** 2 / .81 + (local.y - domes[1][1]) ** 2 / .36 + (local.z - domes[1][2]) ** 2 / .81 < 1) continue
      const point = local.applyMatrix4(tree.matrixWorld)
      const out = point.clone().sub(new THREE.Vector3(cx, cy, cz).applyMatrix4(tree.matrixWorld)).normalize()
      if (out.dot(viewer.clone().sub(point).normalize()) > -.2) bulbs.push([point, size])
    }
  })
  scenery.add(tree)
  canopies.push([x, 2.4 * size + tree.position.y, z, size])
  for (let k = 0; k < 16; k++) {
    const a = random() * Math.PI * 2, r = random() * 1.8 * size
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r
    if (inWater(px, pz) > -.1) continue
    add(scenery, new THREE.CircleGeometry(.05 + random() * .04, 5).rotateX(-Math.PI / 2), pick(groundBlossoms), [px, ground(px, pz) + .02, pz])
  }
}
const nearCat = (x, z) => (x - 3.4) ** 2 + (z - .5) ** 2 < 2.2
// A cleared tree is still built and then thrown away, so the seeded random sequence, and with it
// every later tree, rock and reed, comes out exactly as before. The whole left bank is cleared, so the
// open sky on the left belongs to the tagline.
let edgeTree = null
function cleared(x, z, size) {
  const marks = [flowers.length, bulbs.length, canopies.length, scenery.children.length, shadows.length]
  cherry(x, z, size)
  flowers.length = marks[0]; bulbs.length = marks[1]; canopies.length = marks[2]; shadows.length = marks[4]
  scenery.children.slice(marks[3]).forEach(o => scenery.remove(o))
}
;[[3.4, 2.6, 1.6], [.4, 3.8, 1.8], [-2.6, 2.2, 1.5], [-5.4, 3, 1.6], [5.6, 4.8, 1.7], [-7.4, 6.6, 1.5]]
  .forEach(([z, off, s]) => cleared(leftBank(z) - off, z, s))
// One full-size tree comes back to the left bank, pushed out to the edge of the frame so just a sliver
// of canopy shows left of the tagline, set three units in from the bank so none of its roots reach the water. It draws from its own seed, so the rest of the scene stays exactly as it was.
{
  const kept = seed
  seed = 2024
  edgeTree = {x: leftBank(-.5) - 3, z: -.5, size: 1.6}
  cherry(edgeTree.x, edgeTree.z, edgeTree.size)
  seed = kept
}
;[[-2.4, 3.4, 1.95], [-5.2, 2.4, 1.6], [-7.6, 3.6, 1.75], [2.8, 5.8, 1.9], [-.6, 8, 1.7]]
  .forEach(([z, off, s]) => cherry(rightBank(z) + off, z, s))
{
  // One sakura flower: five rounded petals, each a valley and two shoulder points, so the
  // outline is 15 points and fills with 13 triangles (the old 30-point notched outline took 28)
  const outline = new THREE.Shape()
  const steps = [0, .3, .7]
  for (let i = 0; i < 15; i++) {
    const phase = steps[i % 3], theta = (Math.floor(i / 3) + phase) / 5 * Math.PI * 2
    const radius = (.3 + .7 * Math.sin(Math.PI * phase) ** .6 - .2 * Math.exp(-(((phase - .5) / .07) ** 2))) * .19
    const px = Math.cos(theta + Math.PI / 2) * radius, py = Math.sin(theta + Math.PI / 2) * radius
    i ? outline.lineTo(px, py) : outline.moveTo(px, py)
  }
  const petals = blooms = new THREE.InstancedMesh(new THREE.ShapeGeometry(outline), solid('#ffffff', {roughness: .85, side: THREE.DoubleSide, emissive: '#f19aa8', emissiveIntensity: .25}), flowers.length)
  const hearts = bloomHearts = new THREE.InstancedMesh(new THREE.CircleGeometry(.04, 5).translate(0, 0, .006), flat('#e7768d'), flowers.length)
  const matrix = new THREE.Matrix4(), scale = new THREE.Vector3()
  flowers.forEach(([position, facing, s], i) => {
    matrix.compose(position, facing, scale.setScalar(s))
    petals.setMatrixAt(i, matrix)
    hearts.setMatrixAt(i, matrix)
    petals.setColorAt(i, flowerTones[0])
  })
  // The filler domes underneath cast the canopy's shadow, so the flowers don't have to
  world.add(petals, hearts)
}

// Winter decorations: glowing bulbs in a few festive colours
const festive = new THREE.Group()
festive.visible = false
world.add(festive)
const bulbColors = ['#ff4d5e', '#ffd25e', '#5ee08a', '#5eb6ff', '#ff8fd0'].map(c => new THREE.Color(c))
// Low-poly bulbs (20 triangles each) in one draw call. They twinkle on the GPU: each instance
// gets its own beat from its index, so no colours are rewritten or re-uploaded per frame.
const twinkleTime = {value: 0}
const bulbMaterial = new THREE.MeshBasicMaterial({color: '#ffffff'})
bulbMaterial.onBeforeCompile = shader => {
  shader.uniforms.twinkleTime = twinkleTime
  shader.vertexShader = 'uniform float twinkleTime;\n' + shader.vertexShader.replace('#include <color_vertex>',
    '#include <color_vertex>\n  vColor.xyz *= .72 + .28 * sin(twinkleTime * 2.3 + float(gl_InstanceID) * 1.7);')
}
const lights = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.032, 0), bulbMaterial, bulbs.length)
{
  const matrix = new THREE.Matrix4(), none = new THREE.Quaternion(), scale = new THREE.Vector3()
  bulbs.forEach(([position, size], i) => {
    lights.setMatrixAt(i, matrix.compose(position, none, scale.setScalar(size)))
    lights.setColorAt(i, bulbColors[i % bulbColors.length])
  })
  festive.add(lights)
}
const blink = t => {twinkleTime.value = t}

const petals = Array.from({length: 30}, () => {
  const petal = add(world, new THREE.PlaneGeometry(.08, .055), pick(fallingBlossoms))
  petal.userData = {spin: .5 + random() * 2, sway: random() * 6, fall: .25 + random() * .3, drift: .15 + random() * .25}
  return petal
})
function dropPetal(petal, anywhere) {
  const [x, y, z, s] = pick(canopies)
  petal.position.set(x + (random() - .5) * 2 * s, anywhere ? random() * y : y + random() * .3, z + (random() - .5) * 2 * s)
}
petals.forEach(petal => dropPetal(petal, true))
function flutter(dt, t) {
  for (const petal of petals) {
    const {spin, sway, fall, drift} = petal.userData
    petal.position.y -= fall * dt
    petal.position.x += (drift + .15 * Math.sin(t * 1.3 + sway)) * dt
    petal.position.z += .08 * Math.cos(t + sway) * dt
    petal.rotation.set(t * spin, t * spin * .7, sway)
    if (petal.position.y < Math.max(0, ground(petal.position.x, petal.position.z))) dropPetal(petal)
  }
}

// Banks: grass, flowers and rocks ------------------------------------------
const rockColors = ['#8d968f', '#7a847e', '#a2aaa0']
function rock(x, z, size) {
  const geometry = jitter(new THREE.IcosahedronGeometry(size, 0), size * .35)
  shadows.push([x, z, size * 1.3])
  add(scenery, geometry, solid(pick(rockColors)), [x, Math.max(ground(x, z), -.05) + size * .15, z], [random(), random() * 6, 0], [1, .65, 1])
}
;[[-4.6, 4.2, .4], [-3.4, -1.2, .3], [2.4, 3.6, .3], [5.6, 2.6, .45], [-9, 1, .5], [7.6, -3.8, .35], [-1.2, 5.6, .22]]
  .forEach(([x, z, s]) => rock(x, z, s))
for (let n = 0; n < 260; n++) {
  const x = (random() - .5) * 26, z = 7.5 - random() * 15
  if (inWater(x, z) > -.35 || nearCat(x, z)) continue
  const y = ground(x, z), tone = pick(['#23806b', '#2f957d', '#3fa88d'])
  if (random() < .75) {
    for (let k = 0; k < 3; k++) {
      const h = .18 + random() * .16
      add(scenery, new THREE.ConeGeometry(.045, h, 3), solid(tone), [x + (random() - .5) * .14, y + h / 2, z + (random() - .5) * .14], [(random() - .5) * .5, random() * 3, (random() - .5) * .5])
    }
  } else {
    add(scenery, new THREE.CylinderGeometry(.01, .01, .16, 3), solid('#2a8a73'), [x, y + .08, z])
    add(scenery, new THREE.IcosahedronGeometry(.055, 0), solid(pick(['#fff6dd', '#f6d65c', '#f59bb0'])), [x, y + .18, z])
  }
}

bake(scenery)

// Fish swimming under the surface --------------------------------------
const swimmers = [
  {period: 22000, offset: .22, lane: .3, direction: 1, colors: ['#2c5a86', '#f0a35e']},
  {period: 27000, offset: .56, lane: .62, direction: -1, colors: ['#36608a', '#9cd0d6']},
  {period: 25000, offset: .85, lane: .45, direction: 1, colors: ['#324f7e', '#f3d27a']},
].map(fish => {
  const group = new THREE.Group()
  add(group, new THREE.IcosahedronGeometry(.14, 0), solid(fish.colors[1]), [0, 0, 0], null, [.7, .6, 1.7])
  add(group, new THREE.ConeGeometry(.06, .1, 4), solid(fish.colors[0]), [0, .09, 0], [0, 0, 0], [.4, 1, 1])
  const tail = new THREE.Group()
  tail.position.z = -.22
  add(tail, new THREE.ConeGeometry(.11, .18, 4), solid(fish.colors[0]), [0, 0, -.06], [-Math.PI / 2, 0, 0], [.3, 1, 1])
  group.add(tail)
  world.add(group)
  return {...fish, group, tail}
})
function swimPoint(u, lane) {
  const z = lerp(7, -9, u), wobble = .12 * Math.sin(u * 30)
  return [lerp(leftBank(z), rightBank(z), clamp(lane + wobble, .12, .88)), z]
}
function swim(now) {
  for (const fish of swimmers) {
    const phase = (now / fish.period + fish.offset) % 1
    const u = fish.direction === 1 ? phase : 1 - phase
    const [x, z] = swimPoint(u, fish.lane)
    const [ax, az] = swimPoint(u + .002 * fish.direction, fish.lane)
    fish.group.position.set(x, -.11, z)
    fish.group.rotation.y = Math.atan2(ax - x, az - z)
    fish.tail.rotation.y = motion.matches ? 0 : Math.sin(now / 110 + fish.offset * 10) * .55
  }
}

// The black cat -------------------------------------------------------
const cat = new THREE.Group()
const torso = new THREE.Group()
const head = new THREE.Group()
const tail = new THREE.Group()
const rod = new THREE.Group()
const rodTip = new THREE.Object3D()
const eyes = []
const eyeGreen = new THREE.MeshLambertMaterial({color: '#d2f7c2', emissive: '#a6d891', emissiveIntensity: .35})
const eyeInk = new THREE.MeshLambertMaterial({color: '#15161c'})
const arms = []
const tuft = new THREE.Group() // white chest fur, tucked away under the raincoat
const rainOutfit = new THREE.Group(), rainHat = new THREE.Group()
const snowOutfit = new THREE.Group(), snowHat = new THREE.Group(), snowBoots = new THREE.Group()
{
  // Soft fur in the style of a Wii-era villager: rounded, smooth-shaded shapes with a velvet sheen
  // and a faint stroke texture. The face is printed on, like a painted texture.
  const strokes = document.createElement('canvas')
  strokes.width = strokes.height = 256
  const brush = strokes.getContext('2d')
  brush.fillStyle = '#808080'
  brush.fillRect(0, 0, 256, 256)
  brush.lineCap = 'round'
  for (let n = 0; n < 5000; n++) {
    const x = random() * 256, y = random() * 256, length = 3 + random() * 6, lean = (random() - .5) * .8
    const shade = 90 + random() * 80
    brush.strokeStyle = `rgb(${shade},${shade},${shade})`
    brush.lineWidth = .6 + random() * .9
    brush.beginPath(); brush.moveTo(x, y); brush.lineTo(x + lean * length, y + length); brush.stroke()
  }
  const furTexture = new THREE.CanvasTexture(strokes)
  furTexture.wrapS = furTexture.wrapT = THREE.RepeatWrapping
  furTexture.repeat.set(3, 3)
  const velvet = (color, sheenColor) => new THREE.MeshPhysicalMaterial({
    color, roughness: .85, metalness: 0,
    sheen: .8, sheenRoughness: .6, sheenColor, bumpMap: furTexture, bumpScale: .25,
  })
  const fur = velvet('#262938', '#636a94')
  const furLight = velvet('#383d4f', '#737aa4')
  const pink = velvet('#ef94a6', '#ffd0dc')
  cat.add(torso)
  add(torso, new THREE.CylinderGeometry(.3, .44, .8, 14, 2), fur, [0, .5, 0])
  // A small tuft of white fur on the upper chest, just under the chin: a soft mound with three
  // short points fanning downward
  const whiteFur = velvet('#f4efe8', '#ffffff')
  // Small, centred just under the chin and between the arms, clear of both
  tuft.position.set(0, .79, .34)
  tuft.scale.setScalar(.7)
  torso.add(tuft)
  add(tuft, new THREE.IcosahedronGeometry(.075, 1), whiteFur, [0, 0, 0], null, [1.5, .75, .7])
  for (const [x, lean, length] of [[-.06, -.38, .15], [0, 0, .19], [.06, .38, .15]]) {
    add(tuft, new THREE.ConeGeometry(.045, length, 6), whiteFur, [x, .01 - length / 2, .025], [-.25, 0, Math.PI + lean])
  }
  for (const s of [-1, 1]) {
    add(cat, new THREE.IcosahedronGeometry(.22, 1), fur, [s * .3, .17, .1], null, [.9, .75, 1.35])
    add(cat, new THREE.IcosahedronGeometry(.11, 1), fur, [s * .28, .07, .38], null, [1, .6, 1.3]).userData.paw = true
  }

  head.position.set(0, 1.32, .04)
  torso.add(head)
  const skull = add(head, new THREE.IcosahedronGeometry(.6, 3), fur, [0, 0, 0], null, [1.2, .98, 1])
  skull.updateMatrix()
  // Bends a flat shape (laid out in a frame's own space) onto a surface that shares the frame's parent,
  // lifted just above it, so face markings read as printed on
  const print = (geometry, frame, lift, surface = skull) => {
    frame.updateMatrix()
    surface.updateMatrix()
    const probe = new THREE.Mesh(surface.geometry)
    probe.matrixWorld.copy(surface.matrix)
    const toFrame = frame.matrix.clone().invert(), inward = new THREE.Vector3(0, 0, -1).applyQuaternion(frame.quaternion)
    const ray = new THREE.Raycaster(), v = new THREE.Vector3(), p = geometry.attributes.position
    for (let i = 0; i < p.count; i++) {
      v.set(p.getX(i), p.getY(i), .2).applyMatrix4(frame.matrix)
      ray.set(v, inward)
      const hit = ray.intersectObject(probe)[0]
      if (hit) p.setZ(i, hit.point.applyMatrix4(toFrame).z + lift)
    }
    geometry.computeVertexNormals()
    return geometry
  }
  // The point on the face straight behind (x, y), and which way the face points there
  const onFace = (x, y) => {
    const probe = new THREE.Mesh(skull.geometry)
    probe.matrixWorld.copy(skull.matrix)
    const hit = new THREE.Raycaster(new THREE.Vector3(x, y, 2), new THREE.Vector3(0, 0, -1)).intersectObject(probe)[0]
    const normal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(skull.matrix)).normalize()
    return {point: hit.point, normal, turn: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal)}
  }
  for (const s of [-1, 1]) {
    // Rounded, slightly flattened ears, all black fur
    const ear = new THREE.Group()
    ear.position.set(s * .37, .4, -.04)
    ear.rotation.set(-.08, 0, -s * .3)
    add(ear, new THREE.ConeGeometry(.25, .62, 10), fur, [0, .24, 0], null, [1, 1, .55])
    head.add(ear)

    // Smooth oval eyes printed onto the face, each point projected onto the head like a decal
    const spot = onFace(s * .35, 0)
    const eye = new THREE.Group()
    eye.position.copy(spot.point)
    eye.quaternion.copy(spot.turn)
    eye.scale.set(.7, .92, 1)
    eye.userData.height = eye.scale.y
    add(eye, print(new THREE.RingGeometry(0, .09, 40, 5), eye, .006), eyeGreen).castShadow = false
    add(eye, print(new THREE.RingGeometry(0, .081, 32, 4).translate(0, -.007, 0), eye, .01), eyeInk).castShadow = false
    head.add(eye)
    eyes.push(eye)

  }
  const snout = onFace(0, -.105), nose = new THREE.Object3D()
  nose.position.copy(snout.point)
  nose.quaternion.copy(snout.turn)
  nose.scale.set(1.35, .8, 1)
  head.add(nose)
  nose.add(new THREE.Mesh(print(new THREE.RingGeometry(0, .05, 24, 5), nose, .006), eyeInk))

  for (const s of [-1, 1]) {
    const arm = new THREE.Group()
    arm.position.set(s * .27, .86, .08)
    arm.rotation.set(-1.15, 0, -s * .3)
    add(arm, new THREE.CylinderGeometry(.085, .075, .42, 9), fur, [0, -.21, 0])
    add(arm, new THREE.IcosahedronGeometry(.1, 1), fur, [0, -.44, 0])
    torso.add(arm)
    arms.push(arm)
  }

  tail.position.set(0, .12, -.34)
  // The tail curls up well behind the head, so even at the end of its sway the tip never reaches his face
  const curve = new THREE.CatmullRomCurve3([[0, 0, 0], [0, .08, -.38], [.2, .35, -.62], [.28, .68, -.62], [.2, .86, -.5]].map(v => new THREE.Vector3(...v)))
  add(tail, new THREE.TubeGeometry(curve, 18, .07, 7), fur)
  add(tail, new THREE.IcosahedronGeometry(.075, 1), fur, [.2, .86, -.5])
  cat.add(tail)

  rod.position.set(0, .64, .46)
  add(rod, new THREE.CylinderGeometry(.05, .05, .36, 6), solid('#c99a6b'), [0, .06, 0])
  add(rod, new THREE.CylinderGeometry(.075, .075, .06, 8), solid('#d3d6da', {metalness: .3, roughness: .4}), [.08, .3, 0], [0, 0, Math.PI / 2])
  add(rod, new THREE.CylinderGeometry(.018, .038, 1.9, 5), solid('#8a5a3c'), [0, .95, 0])
  rodTip.position.y = 1.9
  rod.add(rodTip)
  torso.add(rod)

  // Rain gear: a yellow sou'wester hat and raincoat, ears poking through the hat.
  const slicker = solid('#f5c22e', {roughness: .45, flatShading: false})
  const slickerDark = solid('#e2a91c', {roughness: .45, flatShading: false})
  add(rainOutfit, new THREE.CylinderGeometry(.36, .52, .84, 16, 2), slicker, [0, .5, 0])
  add(rainOutfit, new THREE.TorusGeometry(.25, .06, 6, 16), slickerDark, [0, .97, .02], [Math.PI / 2, 0, 0])
  for (const y of [.56, .4, .24]) add(rainOutfit, new THREE.IcosahedronGeometry(.035, 2), solid('#3b3247', {flatShading: false}), [0, y, .44 - (.56 - y) * .1])
  rainHat.position.set(0, .26, -.02)
  rainHat.rotation.x = -.12
  add(rainHat, new THREE.SphereGeometry(.64, 18, 6, 0, Math.PI * 2, 0, Math.PI / 2), slicker, [0, 0, 0], null, [1.16, .78, 1.05])
  add(rainHat, new THREE.CylinderGeometry(.98, 1.02, .05, 24), slickerDark, [0, .015, -.04])
  head.add(rainHat)
  torso.add(rainOutfit)

  // Snow gear: a knit beanie with a cuff and pompom, and a striped scarf.
  const knit = solid('#e4536d', {roughness: 1, flatShading: false})
  const cream = solid('#fbf1e6', {roughness: 1, flatShading: false})
  snowHat.position.set(0, .2, -.02)
  add(snowHat, new THREE.SphereGeometry(.65, 18, 7, 0, Math.PI * 2, 0, Math.PI / 2), knit, [0, 0, 0], null, [1.17, .82, 1.04])
  add(snowHat, new THREE.CylinderGeometry(.77, .77, .16, 20), cream, [0, .04, 0], null, [1, 1, .9])
  add(snowHat, new THREE.IcosahedronGeometry(.17, 1), cream, [0, .58, 0])
  head.add(snowHat)

  // Tan nubuck work boots with dark soles and padded collars.
  const nubuck = solid('#cf9645', {roughness: .95, flatShading: false})
  for (const s of [-1, 1]) {
    // Each boot sits forward of the folded leg and wraps the paw. It pivots at the heel and
    // tips back toward the thigh, toe lifted a little, like a foot resting naturally.
    const boot = new THREE.Group()
    boot.position.set(s * .28, 0, .45)
    boot.rotation.x = -.32
    snowBoots.add(boot)
    add(boot, new THREE.IcosahedronGeometry(.105, 1), nubuck, [0, .07, .12], null, [1, .7, 1.3])
    add(boot, new THREE.CylinderGeometry(.08, .09, .08, 10), nubuck, [0, .13, .11])
    add(boot, new THREE.TorusGeometry(.075, .024, 8, 20), solid('#7a4f2c', {roughness: .9, flatShading: false}), [0, .175, .11], [Math.PI / 2, 0, 0])
    add(boot, new THREE.CylinderGeometry(.115, .112, .035, 18), solid('#4a3426', {roughness: .9}), [0, .018, .12], null, [1, 1, 1.3]) // oval sole following the boot's footprint
    for (const z of [.16, .21]) add(boot, new THREE.BoxGeometry(.08, .01, .012), solid('#e7d3a8'), [0, .135 - (z - .16) * .5, z])
  }
  cat.add(snowBoots)
  for (const arm of arms) {
    add(arm, new THREE.CylinderGeometry(.115, .105, .4, 9), slicker, [0, -.2, 0]).userData.outfit = 'rain'
    add(arm, new THREE.TorusGeometry(.1, .025, 5, 12), slickerDark, [0, -.39, 0], [Math.PI / 2, 0, 0]).userData.outfit = 'rain'
  }
  // Halfway between blocky and smooth: every face keeps a hint of its own facet but blends into its
  // neighbours. The printed face markings stay perfectly smooth.
  const soft = new Set([fur, furLight, pink, whiteFur, slicker, slickerDark, knit, cream, nubuck])
  cat.traverse(mesh => {if (mesh.isMesh && soft.has(mesh.material)) mesh.geometry = between(mesh.geometry, .5)})
  rainOutfit.visible = rainHat.visible = snowOutfit.visible = snowHat.visible = snowBoots.visible = false
  for (const arm of arms) arm.children.forEach(c => {if (c.userData.outfit) c.visible = false})
}
const catSpot = [rightBank(.5) + .8, .5]
cat.position.set(catSpot[0], ground(...catSpot), catSpot[1])
cat.rotation.y = -.8
world.add(cat)
shadows.push([catSpot[0], catSpot[1], .75])

// The music player, as a little wooden radio on the grass beside the cat: a rounded wood case, a silver-framed grey
// speaker grille, a row of silver keys, and a black display between two silver knobs, on black feet with a telescopic
// aerial. The display is drawn live from the page's own player (see drawSpeaker), and the page's player buttons sit
// invisibly over the keys, the volume knob and the case (see placeSpeakerKeys).
const speaker = new THREE.Group()
const speakerKeys = [] // [button id, key mesh]
let speakerScreen = null, speakerPlay = null, speakerBody = null, speakerKnob = null
{
  const paint = (w, h, draw) => {
    const c = document.createElement('canvas')
    c.width = w; c.height = h
    draw(c.getContext('2d'), w, h)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    return t
  }
  // Warm oak: a honey base with long, gently wavering grain lines, darker and lighter
  const wood = paint(256, 256, (g, w, h) => {
    g.fillStyle = '#ad7238'; g.fillRect(0, 0, w, h)
    let s = 7
    const r = () => {s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296}
    for (let n = 0; n < 70; n++) {
      const y0 = r() * h, amp = 1 + r() * 4, freq = .01 + r() * .03, phase = r() * 6
      g.strokeStyle = r() < .6 ? `rgba(120,72,30,${.15 + r() * .3})` : `rgba(232,186,124,${.15 + r() * .3})`
      g.lineWidth = .6 + r() * 2.2
      g.beginPath()
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y0 + Math.sin(x * freq + phase) * amp)
      g.stroke()
    }
  })
  // The grille: fine dark holes punched in grey metal
  const mesh = paint(64, 64, (g, w, h) => {
    g.fillStyle = '#9a9ca2'; g.fillRect(0, 0, w, h)
    g.fillStyle = '#55575d'
    for (let y = 0; y < h; y += 4) for (let x = (y / 4) % 2 * 2; x < w; x += 4) {g.beginPath(); g.arc(x + 1, y + 1, 1.15, 0, Math.PI * 2); g.fill()}
  })
  mesh.wrapS = mesh.wrapT = THREE.RepeatWrapping
  mesh.repeat.set(9, 3)
  const silver = solid('#cfd2d8'), steel = solid('#aeb2b9'), black = solid('#26252a')
  const W = 1.15, H = .68, D = .52, foot = .04, mid = foot + H / 2, front = D / 2
  speakerBody = add(speaker, new RoundedBoxGeometry(W, H, D, 4, .08), new THREE.MeshLambertMaterial({map: wood}), [0, mid, 0])
  for (const [x, z] of [[-.45, -.17], [.45, -.17], [-.45, .17], [.45, .17]]) add(speaker, new THREE.BoxGeometry(.09, foot, .07), black, [x, foot / 2, z])
  // The silver frame round the front, the grille in its upper part
  const inner = W - .17
  add(speaker, new THREE.BoxGeometry(W - .07, H - .07, .02), silver, [0, mid, front])
  add(speaker, new THREE.PlaneGeometry(inner, .33), new THREE.MeshLambertMaterial({map: mesh}), [0, mid + .12, front + .011])
  // A row of five silver keys under the grille; the middle three work the player
  const label = draw => paint(128, 32, (g, w, h) => {
    g.fillStyle = '#fff'; g.strokeStyle = '#fff'
    g.font = `bold 15px ${getComputedStyle(document.body).getPropertyValue('--font-inter').trim() || 'sans-serif'}`
    g.textAlign = 'center'; g.textBaseline = 'middle'
    draw(g, w, h)
  })
  const tri = (g, x, y, dir) => {g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x, y + 6); g.lineTo(x + dir * 9, y); g.fill()}
  const keys = [
    [null, label((g, w, h) => {g.lineWidth = 2; g.beginPath(); g.arc(30, h / 2, 6, -1.1, 4.2); g.stroke(); g.fillRect(29, h / 2 - 9, 2, 8); g.fillText('POWER', 76, h / 2 + 1)})],
    ['music-prev', label((g, w, h) => {g.fillRect(36, h / 2 - 6, 3, 12); tri(g, 48, h / 2, -1); tri(g, 57, h / 2, -1); g.fillText('PREV', 86, h / 2 + 1)})],
    ['music-play', label((g, w, h) => {tri(g, 34, h / 2, 1); g.fillRect(46, h / 2 - 6, 3, 12); g.fillRect(52, h / 2 - 6, 3, 12); g.fillText('P/P', 82, h / 2 + 1)})],
    ['music-next', label((g, w, h) => {tri(g, 32, h / 2, 1); tri(g, 41, h / 2, 1); g.fillRect(50, h / 2 - 6, 3, 12); g.fillText('NEXT', 84, h / 2 + 1)})],
    [null, label((g, w, h) => g.fillText('MODE', w / 2, h / 2 + 1))],
  ]
  const keyWidth = inner / keys.length
  keys.forEach(([id, map], i) => {
    const key = add(speaker, new THREE.BoxGeometry(keyWidth - .008, .052, .022), silver, [(i - 2) * keyWidth, mid - .07, front + .02])
    const face = new THREE.MeshLambertMaterial({map, color: '#45444b', transparent: true})
    add(key, new THREE.PlaneGeometry(keyWidth - .03, (keyWidth - .03) / 4), face, [0, 0, .0115]).castShadow = false
    key.userData.rest = key.position.z
    if (id) speakerKeys.push([id, key])
    if (id === 'music-play') speakerPlay = face
  })
  // The black display panel, unlit so its white type glows after dark, between two ridged silver knobs
  const pixels = document.createElement('canvas')
  pixels.width = 640; pixels.height = 100
  const texture = new THREE.CanvasTexture(pixels)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 4
  const screenSize = [inner, inner * 100 / 640]
  const screen = add(speaker, new THREE.PlaneGeometry(...screenSize), new THREE.MeshBasicMaterial({map: texture}), [0, mid - .18, front + .011])
  speakerScreen = {pixels, g: pixels.getContext('2d'), texture, mesh: screen, size: screenSize}
  for (const side of [-1, 1]) {
    const knob = add(speaker, new THREE.CylinderGeometry(.064, .068, .05, 18), steel, [side * (inner / 2 - .085), mid - .18, front + .036], [Math.PI / 2, 0, 0])
    add(knob, new THREE.CylinderGeometry(.05, .05, .012, 18), silver, [0, .03, 0])
    if (side < 0) speakerKnob = knob
  }
  // The aerial: three thinning steel sections leaning up and away from the back corner, with a little ball on the tip
  const aerial = new THREE.Group()
  aerial.position.set(W / 2 - .14, foot + H - .02, -D / 2 + .1)
  aerial.rotation.set(-.25, 0, .62)
  ;[[.011, .32], [.008, .3], [.006, .28]].reduce((y, [r, l]) => {add(aerial, new THREE.CylinderGeometry(r, r, l, 6), silver, [0, y + l / 2, 0]); return y + l}, 0)
  add(aerial, new THREE.SphereGeometry(.014, 8, 6), silver, [0, .9, 0])
  speaker.add(aerial)
  const spot = [catSpot[0] + .75, catSpot[1] + .9]
  speaker.position.set(spot[0], ground(...spot) - .02, spot[1])
  speaker.rotation.y = -.45 // turned toward the viewer
  speaker.scale.setScalar(.9)
  world.add(speaker)
  shadows.push([spot[0], spot[1], .62])
}

const bobber = new THREE.Group()
add(bobber, new THREE.IcosahedronGeometry(.075, 1), solid('#e8604f', {roughness: .5}), [0, .03, 0])
add(bobber, new THREE.CylinderGeometry(.075, .04, .07, 8), solid('#f7efe2'), [0, -.03, 0])
add(bobber, new THREE.CylinderGeometry(.012, .012, .08, 4), solid('#f7efe2'), [0, .12, 0])
world.add(bobber)
const lineGeometry = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()])
world.add(new THREE.Line(lineGeometry, new THREE.LineBasicMaterial({color: '#fbf7ec'})))

const ripples = [0, .5].map(() => {
  const ring = add(world, new THREE.RingGeometry(.85, 1, 20).rotateX(-Math.PI / 2), flat('#eef7fb', {transparent: true, depthWrite: false}))
  ring.visible = false
  return ring
})

const splashPoint = new THREE.Vector3(lerp(leftBank(2.6), rightBank(2.6), .42), 0, 2.6)
const droplets = Array.from({length: 12}, (_, i) => {
  const drop = add(world, new THREE.IcosahedronGeometry(.055, 0), solid('#e6f5fa'))
  drop.userData = {angle: i / 12 * Math.PI * 2 + random() * .4, reach: .5 + random() * .6, lift: .7 + random() * .6}
  drop.visible = false
  return drop
})
const splashRing = add(world, new THREE.RingGeometry(.85, 1, 22).rotateX(-Math.PI / 2), flat('#eef7fb', {transparent: true, depthWrite: false}), [splashPoint.x, .06, splashPoint.z])
splashRing.visible = false

// Time of day and weather -------------------------------------------------
// Stars are soft round points that twinkle, each at its own pace (its phase), brightening and swelling a little
const stars = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({color: '#fff8e6', size: 2.6, sizeAttenuation: false, fog: false, transparent: true, depthWrite: false}))
const starTime = {value: 0}
{
  const spots = [], phases = []
  for (let n = 0; n < 500; n++) {
    const a = random() * Math.PI * 2, h = .08 + random() * .9, r = Math.sqrt(1 - h * h) * 190
    spots.push(Math.cos(a) * r, h * 190, Math.sin(a) * r)
    phases.push((Math.sin(n * 12.9898) * 43758.5453) % 1) // a fixed hash, so the scene's own random numbers are untouched
  }
  // A denser field in the sky the camera faces (toward -z), placed by a fixed hash rather than the scene's random
  // numbers; every ninth star is a big, bright one
  const hash = n => {const v = Math.sin(n * 78.233 + 4.1) * 43758.5453; return v - Math.floor(v)}
  const sizes = phases.map(() => 1)
  for (let n = 0; n < 700; n++) {
    const a = -Math.PI / 2 + (hash(n) - .5) * 2.4, h = .06 + hash(n + 999) ** 1.4 * .6, r = Math.sqrt(1 - h * h) * 190
    spots.push(Math.cos(a) * r, h * 190, Math.sin(a) * r)
    phases.push(hash(n + 2024))
    sizes.push(n % 9 ? .7 + hash(n + 77) * .6 : 1.9)
  }
  stars.geometry.setAttribute('position', new THREE.Float32BufferAttribute(spots, 3))
  stars.geometry.setAttribute('phase', new THREE.Float32BufferAttribute(phases, 1))
  stars.geometry.setAttribute('starSize', new THREE.Float32BufferAttribute(sizes, 1))
  stars.material.onBeforeCompile = shader => {
    shader.uniforms.time = starTime
    shader.vertexShader = `attribute float phase;
attribute float starSize;
uniform float time;
varying float vTwinkle;
` + shader.vertexShader.replace('#include <fog_vertex>', `vTwinkle = .6 + .4 * sin( time * ( 1.2 + 2. * abs( phase ) ) + phase * 6.2832 );
  gl_PointSize *= starSize * ( .75 + .4 * vTwinkle );
  #include <fog_vertex>`)
    shader.fragmentShader = `varying float vTwinkle;
` + shader.fragmentShader.replace('#include <alphatest_fragment>', `diffuseColor.a *= ( 1. - smoothstep( .15, .5, length( gl_PointCoord - .5 ) ) ) * vTwinkle;
  #include <alphatest_fragment>`)
  }
}
world.add(stars)
const moon = add(world, new THREE.IcosahedronGeometry(7, 1), flat('#fff4d6', {fog: false}), [-70, 78, -160])

const rainGeometry = new THREE.BufferGeometry()
const rainDrops = Array.from({length: 520}, () => [(random() - .5) * 30, random() * 13, 8 - random() * 24, 9 + random() * 4])
rainGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(rainDrops.length * 6), 3))
const rain = new THREE.LineSegments(rainGeometry, new THREE.LineBasicMaterial({color: '#d6e2ff', transparent: true, opacity: .55}))
world.add(rain)
const snowGeometry = new THREE.BufferGeometry()
const flakes = Array.from({length: 600}, () => [(random() - .5) * 30, random() * 13, 8 - random() * 24, .5 + random() * .5, random() * 6])
snowGeometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(flakes.length * 3), 3))
const snow = new THREE.Points(snowGeometry, new THREE.PointsMaterial({color: '#ffffff', size: .07, transparent: true, opacity: .95}))
world.add(snow)
function precipitate(dt, t) {
  if (rain.visible) {
    const p = rainGeometry.attributes.position
    rainDrops.forEach((drop, i) => {
      drop[1] -= drop[3] * dt
      if (drop[1] < 0) drop[1] += 13
      p.setXYZ(i * 2, drop[0], drop[1], drop[2])
      p.setXYZ(i * 2 + 1, drop[0] + .06, drop[1] + .42, drop[2] - .02)
    })
    p.needsUpdate = true
  }
  if (snow.visible) {
    const p = snowGeometry.attributes.position
    flakes.forEach((flake, i) => {
      flake[1] -= flake[3] * dt
      if (flake[1] < 0) flake[1] += 13
      p.setXYZ(i, flake[0] + .35 * Math.sin(t * .8 + flake[4]), flake[1], flake[2] + .2 * Math.cos(t * .6 + flake[4]))
    })
    p.needsUpdate = true
  }
}

const times = {
  day: {
    sky: [[-1, '#a7cbe6'], [-.08, '#cfe3f0'], [0, '#f1ece4'], [.06, '#d9eaf5'], [.16, '#b4d6ef'], [.42, '#7db6e5'], [1, '#4b93d8']],
    fog: '#d4e3ee', hemi: ['#ffffff', '#4a9a82', 1.65], sun: ['#fff3e0', 2.5], rim: ['#ffd9b8', .8],
    water: '#4d9fd8', cloud: ['#ffffff', '#ffffff', .55], lamp: ['#d9d2c6'], windows: 0, tower: 0, dome: ['#ffffff', .12], glow: 0,
  },
  sunset: {
    // A blazing orange evening: a gold band on the horizon under deep orange, reddening to rose overhead, with warm
    // light, peach clouds and slate water. Kept as is rather than drawn toward the palette, which would turn it pink.
    raw: true,
    sky: [[-1, '#b9502f'], [-.08, '#e9773a'], [0, '#ffc75e'], [.035, '#ffa448'], [.1, '#f57f3a'], [.24, '#e0603a'], [.5, '#bd4a4f'], [1, '#74345e']],
    fog: '#f0955a', hemi: ['#ffcfa6', '#6e5550', 1.35], sun: ['#ffb46a', 2.3], rim: ['#ff8c40', 1.9],
    water: '#2f4f8c', waterGlow: ['#3b5a92', .55], cloud: ['#ffb391', '#ff8a5e', .75], lamp: ['#ffe4a6'], windows: 0, tower: .18, dome: ['#ffffff', .12], glow: .12,
  },
  night: {
    sky: [[-1, '#1c2350'], [-.08, '#2b2d63'], [0, '#3e3a78'], [.06, '#2d2e66'], [.16, '#1f2558'], [.42, '#141a46'], [1, '#0a0f33']],
    fog: '#252a5c', hemi: ['#9aa4e6', '#1f3d4c', .8], sun: ['#b9c6ff', .9], rim: ['#ffcf9e', .45],
    water: '#2c4a80', cloud: ['#585e92', '#3b4174', .45], lamp: ['#ffd98a'], windows: .45, tower: 1.3, dome: ['#1846ff', 1.02], glow: 1,
  },
}
const weathers = {
  clear: {tint: null, amount: 0, fog: [16, 96], light: 1, snowy: 0},
  rain: {tint: ['#8c92a6', '#262a3f'], amount: .55, fog: [12, 70], light: .5, snowy: 0},
  snow: {tint: ['#dfe2ec', '#4c5274'], amount: .5, fog: [14, 80], light: .7, snowy: .7},
}
const color = new THREE.Color(), tint = new THREE.Color(), white = new THREE.Color('#f7f8fc')

// Seasons: pink blossom in spring, green leaves in summer, red and orange in fall, deep cool green in winter.
// Snow caps follow the weather instead: whenever it snows, the canopies wear them, whatever the season.
const seasons = {
  spring: {leaves: ['#f7a9aa', '#fab9b6', '#fbcac6', '#fdd8d4', '#f4a1b3', '#f8b8c6'], shade: '#d892ac', fill: ['#d892ac', '#c97c99', .45], glow: ['#f19aa8', .25], hearts: '#e7768d', fallen: blossomTones, falling: true},
  summer: {leaves: ['#79c27f', '#8fd08f', '#64b072', '#9bd89a', '#6fbb83', '#84c98b'], shade: '#3f7f5a', fill: ['#4f9a68', '#3d7f55', .3], glow: ['#5aa86a', .12], hearts: null, fallen: null, falling: false},
  fall: {leaves: ['#e0603a', '#e8833f', '#d9482f', '#f0a046', '#c9442f', '#e56f3c'], shade: '#9c3a2a', fill: ['#b8492f', '#9c3a2a', .35], glow: ['#e0603a', .2], hearts: null, fallen: ['#e0603a', '#e8a045', '#c9442f', '#d97a3a'], falling: true},
  winter: {leaves: ['#4f9a72', '#5ea67c', '#468c69', '#6aae86', '#548f73', '#5c9f7f'], shade: '#2f5f4d', fill: ['#3f7f61', '#2f6650', .25], glow: ['#4f9a72', .1], hearts: null, fallen: null, falling: false},
}
const season = {name: 'spring'}
const seasonal = material => scenery.children.filter(mesh => mesh.material === material)
function setSeason(name) {
  const look = seasons[name]
  if (!look) return
  season.name = name
  farStale = true
  bloomHearts.visible = !!look.hearts
  festive.visible = name === 'winter'
  {
    // Seasonal colours lean only lightly into the palette, so red stays red and green stays green
    const pull = .25
    const tones = look.leaves.map(c => new THREE.Color(tone(c, pull))), dusk = new THREE.Color(tone(look.shade, pull))
    flowers.forEach(([, , , shade, amount], i) => blooms.setColorAt(i, color.copy(tones[shade]).lerp(dusk, amount)))
    blooms.instanceColor.needsUpdate = true
    blooms.material.emissive.set(tone(look.glow[0], pull)); blooms.material.emissiveIntensity = look.glow[1]
    canopyFill.color.set(tone(look.fill[0], pull)); canopyFill.emissive.set(tone(look.fill[1], pull)); canopyFill.emissiveIntensity = look.fill[2]
    if (look.hearts) bloomHearts.material.color.set(tone(look.hearts))
  }
  groundBlossoms.forEach((m, i) => {
    seasonal(m).forEach(mesh => {mesh.visible = !!look.fallen})
    if (look.fallen) m.color.set(tone(look.fallen[i], .25))
  })
  fallingBlossoms.forEach((m, i) => {if (look.fallen) m.color.set(tone(look.fallen[i], .25))})
  petals.forEach(petal => {petal.visible = look.falling && mood.weather === 'clear'})
  document.querySelectorAll('#mood [data-season]').forEach(b => b.setAttribute('aria-pressed', b.dataset.season === name))
  if (!loop) render(performance.now())
}
// Bring each mood's sky, light and water colours into the palette too, a little more gently
for (const look of Object.values(times)) {
  if (look.raw) continue
  look.sky = look.sky.map(([h, hex]) => [h, tone(hex, .35)])
  for (const key of ['hemi', 'sun', 'rim', 'cloud', 'lamp']) look[key] = look[key].map(v => tone(v, .35))
  look.water = tone(look.water, .35)
}
for (const sky of Object.values(weathers)) if (sky.tint) sky.tint = sky.tint.map(hex => tone(hex, .35))
// The sky's colour at height h (0 is the horizon), tinted by the weather
function skyAt(stops, h, mix, out) {
  let k = 1
  while (k < stops.length - 1 && h > stops[k][0]) k++
  const [a, ca] = stops[k - 1], [b, cb] = stops[k]
  out.set(ca).lerp(color.set(cb), clamp((h - a) / (b - a), 0, 1))
  if (mix) out.lerp(tint, mix)
  return out
}
function paintSky(stops, mix) {
  const p = skyGeometry.attributes.position, c = skyGeometry.attributes.color
  const at = stops.map(([h, hex]) => [h, new THREE.Color(hex)])
  for (let i = 0; i < p.count; i++) {
    const h = p.getY(i) / 200
    let k = 1
    while (k < at.length - 1 && h > at[k][0]) k++
    const [a, ca] = at[k - 1], [b, cb] = at[k]
    color.copy(ca).lerp(cb, clamp((h - a) / (b - a), 0, 1))
    if (mix) color.lerp(tint, mix)
    c.setXYZ(i, color.r, color.g, color.b)
  }
  c.needsUpdate = true
}
for (let i = 0; i < facades.size; i++) facadeGlow.push(new THREE.Color(random() < .7 ? '#ffd27a' : '#a9c8ff').multiplyScalar(.6 + random() * .6))
const mood = {time: 'sunset', weather: 'clear'}
function setMood(time = mood.time, weather = mood.weather) {
  if (!times[time] || !weathers[weather]) return
  Object.assign(mood, {time, weather})
  farStale = true
  const look = times[time], sky = weathers[weather], night = time === 'night'
  document.querySelector('.hero')?.setAttribute('data-time', time) // lets the sky text switch to cream at night
  if (sky.tint) tint.set(sky.tint[night ? 1 : 0])
  paintSky(look.sky, sky.amount)
  // Fog takes the sky's colour just above the horizon, so distant polygons dissolve into the backdrop
  skyAt(look.sky, .03, sky.amount, world.fog.color)
  ;[world.fog.near, world.fog.far] = sky.fog
  hemi.color.set(look.hemi[0]); hemi.groundColor.set(look.hemi[1]); hemi.intensity = look.hemi[2] * (sky.tint ? .85 : 1)
  sun.color.set(look.sun[0]); sun.intensity = look.sun[1] * sky.light
  rim.color.set(look.rim[0]); rim.intensity = look.rim[1] * sky.light
  waterMaterial.color.set(look.water)
  if (sky.tint) waterMaterial.color.lerp(tint, sky.amount * .5)
  // A cool slate light of its own keeps the water blue under a warm sky (the sunset's), instead of muddying it brown
  waterMaterial.emissive.set(look.waterGlow?.[0] || '#000000'); waterMaterial.emissiveIntensity = look.waterGlow?.[1] || 0
  cloudMaterial.color.set(look.cloud[0]); cloudMaterial.emissive.set(look.cloud[1]); cloudMaterial.emissiveIntensity = look.cloud[2]
  if (sky.tint) {cloudMaterial.color.lerp(tint, .6); cloudMaterial.emissive.lerp(tint, .6)}
  facade.emissive.set('#ffffff'); facade.emissiveIntensity = look.windows // each facade's own glow is picked in the shader
  for (const m of towerLit) {m.emissive.set('#ff1f2e'); m.emissiveIntensity = look.tower}
  podLights.emissive.set('#ffe6cc'); podLights.emissiveIntensity = look.tower * .75
  for (const [mesh, strength] of glows) {mesh.material.opacity = look.glow * strength; mesh.visible = look.glow > 0}
  glowCard.material.uniforms.strength.value = look.glow * .18; glowCard.visible = look.glow > 0
  dome.emissive.set(look.dome[0]); dome.emissiveIntensity = look.dome[1]
  for (const halo of domeGlows) halo.material.color.set(look.dome[0]).lerp(white, .3) // a touch paler than the roof, as light in the air
  // At night the lights run down the river in long streaks, so the reflection stretches
  reflection.scale.y = -.72 * (night ? 1.3 : 1)
  cityDim.value = night ? .3 : 1 // the hazy grey of the city is 70% darker at night
  stars.visible = night && weather === 'clear'
  moon.visible = night && weather !== 'rain'
  rain.visible = weather === 'rain'
  snow.visible = weather === 'snow'
  scenery.children.forEach(mesh => {if (mesh.material === snowCap) mesh.visible = weather === 'snow'})
  petals.forEach(petal => {petal.visible = weather === 'clear' && seasons[season.name].falling})
  rainOutfit.visible = rainHat.visible = weather === 'rain'
  tuft.visible = weather !== 'rain'
  snowOutfit.visible = snowHat.visible = snowBoots.visible = weather === 'snow'
  cat.children.forEach(c => {if (c.userData.paw) c.visible = weather !== 'snow'}) // paws tucked inside the boots
  for (const arm of arms) arm.children.forEach(c => {if (c.userData.outfit) c.visible = weather === c.userData.outfit})
  const c = terrainColor
  for (let i = 0; i < c.count; i++) {
    color.setRGB(terrainBase[i * 3], terrainBase[i * 3 + 1], terrainBase[i * 3 + 2])
    if (sky.snowy && color.g > color.b * .9 && terrainHeight[i] > .05) color.lerp(white, sky.snowy)
    c.setXYZ(i, color.r, color.g, color.b)
  }
  c.needsUpdate = true
  const hero = stage.closest('.hero')
  if (hero) Object.assign(hero.dataset, {time, weather})
  document.querySelectorAll('#mood [data-time]').forEach(b => b.setAttribute('aria-pressed', b.dataset.time === time))
  document.querySelectorAll('#mood [data-weather]').forEach(b => b.setAttribute('aria-pressed', b.dataset.weather === weather))
  precipitate(0, 0)
  if (!loop) render(performance.now())
}
// A visitor's own pick wins over Toronto's live conditions until the page is reloaded.
let picked = false
function choose(time, weather) {
  picked = true
  setMood(time, weather)
}
document.querySelectorAll('#mood [data-time]').forEach(b => b.addEventListener('click', () => choose(b.dataset.time)))
document.querySelectorAll('#mood [data-weather]').forEach(b => b.addEventListener('click', () => choose(undefined, b.dataset.weather)))
document.querySelectorAll('#mood [data-season]').forEach(b => b.addEventListener('click', () => setSeason(b.dataset.season)))
// The time, weather and season switches live in a small corner menu behind a weather icon
{
  const toggle = document.getElementById('mood-toggle'), panel = document.getElementById('mood')
  // A red pill slides behind the chosen option in each row
  const groups = [...panel.querySelectorAll('.segmented')]
  for (const group of groups) {
    const pill = document.createElement('span')
    pill.className = 'pill'
    pill.setAttribute('aria-hidden', 'true')
    group.prepend(pill)
  }
  function slide(instant = false) {
    if (panel.hidden) return
    for (const group of groups) {
      const on = group.querySelector('[aria-pressed=true]'), pill = group.querySelector('.pill')
      if (instant) pill.style.transition = 'none'
      pill.style.opacity = on ? 1 : 0
      if (on) {pill.style.width = on.offsetWidth + 'px'; pill.style.transform = `translateX(${on.offsetLeft}px)`}
      if (instant) {pill.offsetWidth; pill.style.transition = ''}
    }
  }
  new MutationObserver(() => slide()).observe(panel, {subtree: true, attributeFilter: ['aria-pressed']})
  // The rows rise in one after another from the button, and tuck back down before the menu hides
  const isOpen = () => toggle.getAttribute('aria-expanded') === 'true'
  let closing = 0
  const open = show => {
    toggle.setAttribute('aria-expanded', show)
    clearTimeout(closing)
    if (show) {
      panel.classList.add('tucked')
      panel.hidden = false
      slide(true)
      panel.offsetWidth // start the rise from the tucked position
      panel.classList.remove('tucked')
    } else {
      panel.classList.add('tucked')
      closing = setTimeout(() => {panel.hidden = true}, motion.matches ? 0 : 240)
    }
  }
  toggle.addEventListener('click', () => open(!isOpen()))
  document.addEventListener('keydown', e => {if (e.key === 'Escape' && isOpen()) {open(false); toggle.focus()}})
  document.addEventListener('pointerdown', e => {if (isOpen() && !e.target.closest('.scene-menu')) open(false)})
}
// Toronto's season from its date: spring March to May, summer June to August, fall September to November
function torontoSeason() {
  const month = +new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Toronto', month: 'numeric'}).format(new Date())
  return ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'fall', 'fall', 'fall', 'winter'][month - 1]
}

// Toronto's time of day: the hour of day there, against its sunrise and sunset (in hours).
// Within 45 minutes of either it's golden hour, shown as sunset.
function phase(hour, rise, set) {
  if (Math.abs(hour - rise) < .75 || Math.abs(hour - set) < .75) return 'sunset'
  return hour > rise && hour < set ? 'day' : 'night'
}
function torontoClock() {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {timeZone: 'America/Toronto', hourCycle: 'h23', hour: 'numeric', minute: 'numeric', month: 'numeric', day: 'numeric'})
    .formatToParts(new Date()).map(({type, value}) => [type, +value]))
  // Rough sunrise and sunset through the year: about 5:35 and 21:05 in late June, 7:50 and 16:45 in late December
  const day = (parts.month - 1) * 30.4 + parts.day, summer = Math.cos(2 * Math.PI * (day - 172) / 365)
  return phase(parts.hour + parts.minute / 60, 6.7 - 1.15 * summer, 18.9 + 2.2 * summer)
}
// Live conditions from Open-Meteo (free, no key): its weather codes for rain, drizzle and storms, and for snow
const hours = stamp => {const [h, m] = stamp.slice(11, 16).split(':'); return +h + m / 60}
async function torontoNow() {
  const url = 'https://api.open-meteo.com/v1/forecast?latitude=43.65&longitude=-79.38&current=weather_code&daily=sunrise,sunset&timezone=America%2FToronto&forecast_days=1'
  const data = await (await fetch(url, {signal: AbortSignal.timeout(6000)})).json()
  const code = data.current.weather_code
  const weather = (code >= 71 && code <= 77) || code === 85 || code === 86 ? 'snow' : (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95 ? 'rain' : 'clear'
  return [phase(hours(data.current.time), hours(data.daily.sunrise[0]), hours(data.daily.sunset[0])), weather]
}

// Drawing --------------------------------------------------------------
const tipPosition = new THREE.Vector3()
let nextBlink = 2500, blinkUntil = 0, last = 0
let dressed = false
function render(now) {
  if (!renderer || !dressed) return // nothing is drawn until the look below is in place, so each shader is built once, finished
  const still = motion.matches
  const t = still ? 0 : now / 1000
  const dt = Math.min(.05, (now - last) / 1000)
  last = now
  const {depth, ripple, splash} = state
  if (!still) {
    waves(t)
    flutter(dt, t)
    precipitate(dt, t)
    blink(t)
    for (const cloud of clouds) {
      cloud.position.x += cloud.userData.speed * dt
      if (cloud.position.x > 130) cloud.position.x = -130
    }
  }
  swim(still ? 0 : now)

  state.hover += (state.hoverTarget - state.hover) * .12
  torso.rotation.x = depth * .14
  torso.scale.y = 1 + .015 * Math.sin(t * 2.2)
  head.rotation.z = .1 * Math.sin(t * .7) + state.hover * .22
  head.rotation.x = -state.hover * .1 + depth * .08
  tail.rotation.y = .24 * Math.sin(t * 1.6)
  tail.rotation.z = .1 * Math.sin(t * 1.1)
  if (!still && now > nextBlink) {blinkUntil = now + 130; nextBlink = now + 2500 + random() * 3500}
  for (const eye of eyes) eye.scale.y = eye.userData.height * (now < blinkUntil ? .12 : 1)
  rod.rotation.x = 1.36 + depth * .16 + .02 * Math.sin(t * 1.9)

  cat.updateMatrixWorld(true)
  rodTip.getWorldPosition(tipPosition)
  const bob = .02 * Math.sin(t * 2.4) - depth * .14
  bobber.position.set(tipPosition.x - .08, bob, tipPosition.z + .06)
  const line = lineGeometry.attributes.position
  line.setXYZ(0, tipPosition.x, tipPosition.y, tipPosition.z)
  line.setXYZ(1, bobber.position.x, bobber.position.y + .16, bobber.position.z)
  line.needsUpdate = true

  ripples.forEach((ring, i) => {
    const r = ripple ? (ripple + i * .5) % 1 : 0
    ring.visible = r > 0
    ring.position.set(bobber.position.x, .06, bobber.position.z)
    ring.scale.setScalar(.12 + r * .45)
    ring.material.opacity = (1 - r) * .85
  })

  const splashing = splash > 0 && splash < 1
  splashRing.visible = splashing
  splashRing.scale.setScalar(.1 + splash * .8)
  splashRing.material.opacity = 1 - splash
  for (const drop of droplets) {
    const {angle, reach, lift} = drop.userData
    drop.visible = splashing
    drop.position.set(splashPoint.x + Math.cos(angle) * reach * splash, .05 + 4 * splash * (1 - splash) * lift, splashPoint.z + Math.sin(angle) * reach * splash)
  }

  reflectionCard.material.uniforms.time.value = t
  starTime.value = t
  drawSpeaker(t)
  if (farStale) paintFar()
  renderer.render(world, camera)
}

// Frame the view for the hero's shape: wide screens see the whole riverbank,
// tall phone screens zoom toward the cat and the tower.
function aim(aspect) {
  const tall = clamp((1.5 - aspect) / .95, 0, 1)
  camera.aspect = aspect
  camera.fov = lerp(40, 52, tall)
  camera.position.set(lerp(.3, 2.2, tall), lerp(2.5, 3.1, tall), lerp(8.8, 12.4, tall))
  camera.lookAt(lerp(.8, 2.5, tall), lerp(1.6, 6.2, tall), -12)
  camera.updateProjectionMatrix()
}

// Keep the invisible cat button over the cat, whatever the size.
const box = new THREE.Box3(), corner = new THREE.Vector3()
function placeButton() {
  cat.updateMatrixWorld(true)
  box.makeEmpty()
  for (const part of [...cat.children, ...torso.children]) if (part !== torso && part !== rod) box.expandByObject(part)
  let left = 1, right = 0, top = 1, bottom = 0
  for (let i = 0; i < 8; i++) {
    curved(corner.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z))
    const x = (corner.x + 1) / 2, y = (1 - corner.y) / 2
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
  }
  Object.assign(catButton.style, {left: `${left * 100}%`, top: `${top * 100}%`, width: `${(right - left) * 100}%`, height: `${(bottom - top) * 100}%`})
}

// The radio's display copies the page's player each frame: its song and artist rolling across in glowing white,
// play or pause, the volume and the spectrum bars (which the player keeps up to date even though it isn't shown).
const musicPlayer = document.getElementById('music')
const musicTitle = document.getElementById('music-title'), musicLevel = document.getElementById('music-level')
const musicBars = [...document.querySelectorAll('.lcd-bars i')]
const lcdFont = getComputedStyle(document.body).getPropertyValue('--font-lcd').trim() || 'monospace'
const playRed = new THREE.Color('#e0303f'), keyGrey = new THREE.Color('#45444b')
function drawSpeaker(t) {
  if (!speakerScreen || !musicPlayer) return
  const {g, pixels: {width: W, height: H}, texture} = speakerScreen
  const playing = musicPlayer.classList.contains('playing')
  const lit = playing ? '#f4f6ff' : '#9a9cab', dim = playing ? '#8fa6ff' : '#5d6070'
  g.fillStyle = '#141417'; g.fillRect(0, 0, W, H)
  // Small white labels beside the knobs, as printed on the panel
  g.fillStyle = '#d9d9de'; g.font = `18px ${lcdFont}`; g.textBaseline = 'alphabetic'
  g.textAlign = 'left'; g.fillText('VOL', 112, 90)
  g.textAlign = 'right'; g.fillText('TUNE', W - 112, 90)
  // The window in the middle: song and artist rolling round (two copies a gap apart, slid along and repeated)
  const left = 150, right = W - 150
  g.save()
  g.beginPath(); g.rect(left, 6, right - left, H - 12); g.clip()
  g.shadowColor = playing ? '#9fb4ff' : 'transparent'; g.shadowBlur = 8
  const text = musicTitle?.firstChild?.textContent || ''
  g.fillStyle = lit; g.font = `46px ${lcdFont}`; g.textAlign = 'left'
  const span = g.measureText(text).width + 60, x = left + 8 - (t * 55) % span
  g.fillText(text, x, 50); g.fillText(text, x + span, 50)
  // Below it: play or pause and the volume on the left, the spectrum on the right
  g.shadowBlur = 0
  g.fillStyle = dim
  if (playing) {g.fillRect(left + 10, 64, 5, 20); g.fillRect(left + 20, 64, 5, 20)}
  else {g.beginPath(); g.moveTo(left + 10, 64); g.lineTo(left + 10, 84); g.lineTo(left + 26, 74); g.fill()}
  g.font = `28px ${lcdFont}`; g.fillText(`VOL ${musicLevel?.textContent || ''}`, left + 40, 84)
  musicBars.forEach((bar, i) => {
    const h = Math.max(2, parseFloat(bar.style.height) || 2) / 14 * 24
    g.fillRect(right - 122 + i * 13, 86 - h, 8, h)
  })
  g.restore()
  texture.needsUpdate = true
  speakerPlay.color.copy(playing ? playRed : keyGrey)
}
// The page's player buttons are laid invisibly over the radio: play and pause over the whole case, so a click anywhere
// on it works, the skip keys over their keys and the volume button over the left knob, so a click, a tap or the
// keyboard all work the radio
const speakerBox = new THREE.Box3()
function placeSpeakerKeys() {
  if (!musicPlayer?.classList.contains('speaker')) return
  speaker.updateMatrixWorld(true)
  const frame = canvas.getBoundingClientRect(), home = musicPlayer.getBoundingClientRect()
  // pad: extra pixels round the small targets, so they're easier to hit
  const cover = (button, object, pad = 0) => {
    speakerBox.setFromObject(object)
    let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
    for (let i = 0; i < 8; i++) {
      const c = curved(new THREE.Vector3(i & 1 ? speakerBox.max.x : speakerBox.min.x, i & 2 ? speakerBox.max.y : speakerBox.min.y, i & 4 ? speakerBox.max.z : speakerBox.min.z))
      const x = (c.x + 1) / 2 * frame.width, y = (1 - c.y) / 2 * frame.height
      left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
    }
    Object.assign(button.style, {left: `${frame.left - home.left + left - pad}px`, top: `${frame.top - home.top + top - pad}px`, width: `${right - left + pad * 2}px`, height: `${bottom - top + pad * 2}px`})
  }
  for (const [id, key] of speakerKeys) {
    const button = document.getElementById(id)
    if (button) id === 'music-play' ? cover(button, speakerBody) : cover(button, key, 3)
  }
  const volume = document.getElementById('music-volume')
  if (volume) cover(volume, speakerKnob, 3)
}

// Keys sink a little while pressed
for (const [id, key] of speakerKeys) {
  const button = document.getElementById(id)
  if (!button) continue
  const press = down => () => {key.position.z = key.userData.rest - (down ? .014 : 0); if (!loop) render(performance.now())}
  button.addEventListener('pointerdown', press(true))
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) button.addEventListener(type, press(false))
}
musicPlayer?.classList.add('speaker')

// On wide screens the title keeps clear of the scene. It sits in the band of open sky between the lowest
// edge any drifting cloud can reach and the tops of the buildings beneath it, shrinking a little when that
// band is too short; wherever the edge tree's canopy crosses its height, it moves right of the leaves.
const intro = document.querySelector('.hero .intro'), hero = document.querySelector('.hero'), probe = new THREE.Vector3()
const wide = matchMedia('(min-width: 801px)')
const cloudFloors = clouds.map(cloud => {
  cloud.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(cloud)
  return [bounds.min.y, bounds.min.z, bounds.max.z] // clouds only drift sideways, so their height and depth never change
})
const rooftops = [] // every skyline triangle in world space; the city never moves
const landmarkFaces = [] // the same, for the CN Tower and the dome alone
skyline.updateMatrixWorld(true)
skyline.traverse(mesh => {
  if (!mesh.isMesh) return
  const p = mesh.geometry.attributes.position, index = mesh.geometry.index
  const corner = i => probe.fromBufferAttribute(p, index ? index.getX(i) : i).applyMatrix4(mesh.matrixWorld).toArray()
  for (let i = 0; i < (index ? index.count : p.count); i += 3) {
    const face = [corner(i), corner(i + 1), corner(i + 2)]
    rooftops.push(face)
    if (landmarks.has(mesh.material)) landmarkFaces.push(face)
  }
})
// Where a world point lands on screen, sunk by the world's curve unless it is drawn uncurved (the clouds)
function curved(v, bend = true) {
  v.applyMatrix4(camera.matrixWorldInverse)
  if (bend) v.y -= CURVE * v.z * v.z
  return v.applyMatrix4(camera.projectionMatrix)
}
const toScreen = (frame, point, bend = true) => {
  curved(probe.set(...point), bend)
  return [frame.left + (probe.x + 1) / 2 * frame.width, frame.top + (1 - probe.y) / 2 * frame.height, probe.z]
}
// The highest point of any skyline face that reaches between two screen x positions, with a little margin either
// side; faces rather than corners, so a wide building whose corners lie outside the span still counts
function roofline(frame, left, right) {
  let top = Infinity
  for (const face of rooftops) {
    let low = Infinity, high = -Infinity, y = Infinity
    for (const point of face) {
      const [px, py] = toScreen(frame, point)
      low = Math.min(low, px); high = Math.max(high, px); y = Math.min(y, py)
    }
    if (high > left - 12 && low < right + 12) top = Math.min(top, y)
  }
  return top
}
function place(scale) {
  hero.style.setProperty('--title-scale', scale)
  hero.style.setProperty('--clear-left', '0px')
  hero.style.setProperty('--clear-top', '0px')
  const frame = canvas.getBoundingClientRect()
  if (wide.matches) {
    let floor = -Infinity
    for (const [y, near, far] of cloudFloors) {
      for (const z of [near, far]) floor = Math.max(floor, toScreen(frame, [camera.position.x, y, z], false)[1])
    }
    hero.style.setProperty('--clear-top', Math.max(0, Math.ceil(floor + 14 - intro.getBoundingClientRect().top)) + 'px')
  }
  const box = intro.getBoundingClientRect()
  const top = box.top - 12, bottom = box.bottom + 12, {x, z, size} = edgeTree, base = ground(x, z) - .05
  let edge = -Infinity
  for (const [cy, r, h] of [[2.05, 1.4, .8], [2.75, .9, .6]]) {
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 16) {
      for (const t of [-.6, -.3, 0, .3, .6, .85, 1]) {
        const ring = Math.sqrt(1 - t * t) * r * 1.12 * size // a touch wider than the dome, for the flowers on it
        const [px, py, depth] = toScreen(frame, [x + Math.cos(a) * ring, base + (cy + t * h * 1.12) * size, z + Math.sin(a) * ring])
        if (depth <= 1 && py > top && py < bottom) edge = Math.max(edge, px)
      }
    }
  }
  // Keep a small gap between the title and the edge tree's leaves
  hero.style.setProperty('--clear-left', Math.max(0, Math.ceil(edge + 4 - box.left)) + 'px')
  return [frame, intro.getBoundingClientRect()]
}
function clearTitle() {
  if (!intro || !hero || !edgeTree) return
  let scale = 1, [frame, box] = place(scale)
  if (!wide.matches) return
  for (let pass = 0; pass < 4; pass++) {
    const ceiling = roofline(frame, box.left, box.right) - 14
    if (box.bottom <= ceiling || scale <= .6) break
    scale = Math.max(.6, scale * (ceiling - box.top) / box.height)
    ;[frame, box] = place(scale)
  }
}
document.fonts?.ready.then(() => clearTitle())

function resize() {
  if (!renderer) return
  const {width, height} = canvas.getBoundingClientRect()
  if (!width || !height) return
  renderer.setSize(width, height, false)
  aim(width / height)
  farStale = true
  placeButton()
  placeSpeakerKeys()
  clearTitle()
  outlineLandmarks(width, height)
  render(performance.now())
}

// Hovering the CN Tower or the dome brings up a little picture beside the pointer, which follows it and goes
// away again off them. The landmarks' faces are laid out in the canvas's own pixels whenever it is resized, so
// a pointer move is just a few point-in-triangle checks.
let landmarkShapes = []
function outlineLandmarks(width, height) {
  const frame = {left: 0, top: 0, width, height}
  landmarkShapes = landmarkFaces.map(face => {
    const p = face.map(point => toScreen(frame, point))
    const xs = p.map(q => q[0]), ys = p.map(q => q[1])
    return {p, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]}
  })
}
{
  const picture = document.createElement('img')
  picture.className = 'landmark-pop'
  picture.alt = ''
  picture.setAttribute('aria-hidden', 'true')
  let ready = false
  picture.onload = () => {ready = true}
  picture.src = '/toronto.jpg'
  document.body.append(picture)
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
  const inside = (x, y, [a, b, c]) => {
    const q = [x, y], d1 = side(a, b, q), d2 = side(b, c, q), d3 = side(c, a, q)
    return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0))
  }
  const over = (x, y) => landmarkShapes.some(({p, box}) => x >= box[0] && x <= box[2] && y >= box[1] && y <= box[3] && inside(x, y, p))
  const hide = () => picture.classList.remove('on')
  // The canvas itself takes no pointer events, so the page is watched, skipping anything with its own controls
  document.addEventListener('pointermove', e => {
    if (!ready || e.pointerType === 'touch') return
    const r = canvas.getBoundingClientRect()
    const x = e.clientX - r.left, y = e.clientY - r.top
    if (x < 0 || y < 0 || x > r.width || y > r.height || e.target.closest('a, button, header, dialog, .scene-menu, .intro') || !over(x, y)) return hide()
    const w = picture.offsetWidth, h = picture.offsetHeight
    picture.style.left = (e.clientX + 18 + w > innerWidth ? e.clientX - 18 - w : e.clientX + 18) + 'px'
    picture.style.top = Math.max(8, e.clientY - h - 12) + 'px'
    picture.classList.add('on')
  })
  document.addEventListener('pointerleave', hide)
}
new ResizeObserver(resize).observe(stage)

// The scene also rests while the fish editor is open: its blurred backdrop would otherwise be redone every frame
const editor = document.getElementById('editor')
let loop = 0, onScreen = true
// Slower machines draw at a lower resolution: if most frames in a stretch of 90 arrive late (under ~40 a second),
// the canvas steps down a quarter of a pixel per pixel, as far as three quarters. It never steps back up, so it settles.
let counted = 0, late = 0
function tick(now) {
  const gap = now - last
  render(now)
  if (gap < 100) {counted++; if (gap > 25) late++} // longer gaps are the tab waking up, not slow drawing
  if (counted === 90) {
    const ratio = renderer.getPixelRatio()
    if (late > 45 && ratio > .75) {renderer.setPixelRatio(Math.max(.75, ratio - .25)); resize()}
    counted = late = 0
  }
  loop = requestAnimationFrame(tick)
}
function sync() {
  cancelAnimationFrame(loop)
  loop = 0
  if (!renderer || document.hidden || !onScreen || editor?.open) return
  last = performance.now()
  if (motion.matches) render(last)
  else loop = requestAnimationFrame(tick)
}
new IntersectionObserver(([entry]) => {onScreen = entry.isIntersecting; sync()}).observe(stage)
motion.addEventListener('change', sync)
document.addEventListener('visibilitychange', sync)
if (editor) new MutationObserver(sync).observe(editor, {attributes: true, attributeFilter: ['open']})
catButton.addEventListener('pointerenter', () => {state.hoverTarget = 1})
catButton.addEventListener('pointerleave', () => {state.hoverTarget = 0})
catButton.addEventListener('focus', () => {state.hoverTarget = 1})
catButton.addEventListener('blur', () => {state.hoverTarget = 0})
// Every load starts from Toronto's time right away, then its live weather. While the page stays open
// it checks again every 10 minutes, until the visitor picks a time or weather themselves.
function follow() {
  if (!picked) torontoNow().then(([time, weather]) => {if (!picked) setMood(time, weather)}).catch(() => {})
}
setMood(torontoClock(), 'clear')
setSeason(torontoSeason())
follow()
setInterval(follow, 10 * 60 * 1000)
// Soft round shadows ----------------------------------------------------
// Instead of real-time shadow maps, a soft oval of cool teal shade is painted into the ground's own
// colours under each tree, rock and the cat. It follows every bump of the ground, costs nothing per
// frame, and spares the GPU a second pass over the whole scene. Snow is laid over it in setMood.
{
  const shade = new THREE.Color(tone('#3d6f73'))
  const corners = terrainHeight.length
  for (let i = 0; i < corners; i++) {
    const x = terrainX[i], z = terrainZ[i]
    let dark = 0
    for (const [sx, sz, r] of shadows) {
      const dx = (x - sx - r * .15) / r, dz = (z - sz + r * .12) / (r * .85) // nudged away from the sun, front left
      const d = dx * dx + dz * dz
      if (d < 1) dark = Math.max(dark, (1 - d) ** 1.4 * .62)
    }
    if (!dark) continue
    for (let c = 0; c < 3; c++) terrainBase[i * 3 + c] *= lerp(1, [shade.r, shade.g, shade.b][c] / Math.max(shade.r, shade.g, shade.b) * .62, dark)
  }
}

// Look ----------------------------------------------------------------
// Two shader touches give the scene its soft, storybook finish:
// - wrapped light on every matte surface: the lit side reaches round past the edge into the shade, so
//   forms read soft and nothing goes dark, and the hemisphere light's teal ground colour tints the rest;
// - the curved world: everything drawn with fog sinks a little with distance (see CURVE). The sky,
//   clouds, moon and stars are drawn without fog and stay where they are;
// - a painted haze over the far city: it fades further into the fog colour with distance and is thickest
//   at street level, and its light is nearly flat, so the buildings read as soft layered shapes rather than
//   lit boxes full of detail.
{
  const wrap = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
    'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    'float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + .55 ) / 1.55 );')
  const flatter = THREE.ShaderChunk.lights_lambert_pars_fragment.replace(
    'float dotNL = saturate( dot( geometryNormal, directLight.direction ) );',
    'float dotNL = saturate( ( dot( geometryNormal, directLight.direction ) + 1.6 ) / 2.6 );')
  const height = `#include <project_vertex>
  vec4 cityPoint = modelMatrix * vec4( transformed, 1. );
  vCityY = cityPoint.y;
  vCityAcross = cityPoint.x + cityPoint.z;`
  const haze = `#include <fog_fragment>
  #ifdef USE_FOG
    // Aerial perspective, as in a painted distance: colour drains away and every face drifts toward one cool
    // blue a shade deeper than the sky, so the shapes still read as soft silhouettes; then a low mist rises
    // from the street and washes the bases into the sky itself
    vec3 paint = mix( gl_FragColor.rgb, vec3( dot( gl_FragColor.rgb, vec3( .3, .59, .11 ) ) ), .75 );
    vec3 air = dot( fogColor, vec3( .3, .59, .11 ) ) * vec3( .66, .78, .96 );
    paint = mix( paint, air, .62 + .2 * smoothstep( 38., 58., vFogDepth ) );
    float mist = .08 + .4 * ( 1. - smoothstep( .4, 6., vCityY ) );
    // After dark (cityDim below 1, see setMood) the buildings darken but the street mist keeps more of its glow, so
    // their bases still melt softly into it; by day and at sunset cityDim is 1 and this is the plain mix
    gl_FragColor.rgb = mix( paint * cityDim, fogColor * mix( cityDim, 1., .6 ), mist );
  #endif`
  // Windows shine back through the haze, the way far city lights do at night: every face is ruled into a grid
  // of small panes (across by x + z, so fronts and sides both get them), and about half the panes, picked by a
  // hash of the cell, are lit. The glow comes from the buildings' emissive, which the time of day sets: none by
  // day, a hint at sunset, full at night.
  const hazeLit = haze.replace('#endif', `  vec2 cell = vec2( vCityAcross * 3.4, vCityY * 4.2 );
    vec2 inPane = fract( cell );
    // Soft-edged panes, and lights that fade into the street mist and the distance like the rest of the city
    float pane = smoothstep( .16, .3, inPane.x ) * ( 1. - smoothstep( .7, .84, inPane.x ) )
      * smoothstep( .2, .34, inPane.y ) * ( 1. - smoothstep( .72, .86, inPane.y ) );
    float lit = step( .4, fract( sin( dot( floor( cell ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ) );
    float fade = ( 1. - .8 * mist ) * ( 1. - .35 * smoothstep( 38., 58., vFogDepth ) );
    gl_FragColor.rgb += totalEmissiveRadiance * ( .3 + 3.2 * pane * lit ) * fade;
  #endif`)
  const hazeGlow = haze.replace('#endif', '  gl_FragColor.rgb += totalEmissiveRadiance;\n  #endif')
  // The stadium's dome, lit blue at night, shines through the haze in its own colour: the more coloured its light,
  // the less haze is left (its faint white daylight glow is left as before)
  const hazeVivid = haze.replace('#endif', `  vec3 lamp = totalEmissiveRadiance;
    float vivid = clamp( ( max( lamp.r, max( lamp.g, lamp.b ) ) - min( lamp.r, min( lamp.g, lamp.b ) ) ) * 1.5, 0., .85 );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, lamp, vivid ) + lamp * ( 1. - .6 * vivid );
  #endif`)
  const sink = `#include <project_vertex>
  mvPosition.y -= ${CURVE.toFixed(5)} * mvPosition.z * mvPosition.z;
  gl_Position = projectionMatrix * mvPosition;`
  const materials = new Set()
  world.traverse(o => {if (o.material) [].concat(o.material).forEach(m => materials.add(m))})
  for (const material of materials) {
    const own = Object.hasOwn(material, 'onBeforeCompile') ? material.onBeforeCompile : null // the twinkling bulbs
    const bend = material.fog !== false, soft = material.isMeshLambertMaterial, city = cityMaterials.has(material)
    const windowed = buildingMaterials.includes(material) // the tower's pod and the stadium glow evenly instead
    if (!bend && !soft) continue
    material.onBeforeCompile = (shader, renderer) => {
      own?.(shader, renderer)
      if (soft) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_lambert_pars_fragment>', city ? flatter : wrap)
      if (city) {
        shader.vertexShader = 'varying float vCityY;\nvarying float vCityAcross;\n' + shader.vertexShader.replace('#include <project_vertex>', height)
        shader.uniforms.cityDim = cityDim
        shader.fragmentShader = 'varying float vCityY;\nvarying float vCityAcross;\nuniform float cityDim;\n' + shader.fragmentShader.replace('#include <fog_fragment>', windowed ? hazeLit : material === dome ? hazeVivid : soft ? hazeGlow : haze)
      }
      if (windowed) {
        shader.uniforms.facadeGlow = {value: facadeGlow}
        shader.vertexShader = `attribute float facade;\nuniform vec3 facadeGlow[${facadeGlow.length}];\nvarying vec3 vGlow;\n` +
          shader.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n  vGlow = facadeGlow[ int( facade + .5 ) ];')
        shader.fragmentShader = 'varying vec3 vGlow;\n' +
          shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vGlow;')
      }
      if (bend) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', sink)
    }
    material.customProgramCacheKey = () => [bend, soft, city, windowed, material === dome, own].join('|')
  }
}

dressed = true
resize()
sync()
// Lift the loading screen once the first frame is on screen and the title font has arrived
Promise.all([document.fonts?.ready, new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))])
  .then(() => document.getElementById('loader')?.classList.add('done'))

export function frame(depth = 0, ripple = 0, splash = 0) {
  Object.assign(state, {depth, ripple, splash})
  if (!loop) render(performance.now())
}
export function animate(duration, paint) {
  return new Promise(resolve => {
    const start = performance.now()
    function step(now) {
      const t = Math.min((now - start) / duration, 1)
      paint(t)
      if (t < 1) requestAnimationFrame(step)
      else {frame(); resolve()}
    }
    if (motion.matches) {frame(); resolve()}
    else requestAnimationFrame(step)
  })
}
