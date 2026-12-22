import * as THREE from 'three'
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js'
import type { Assets } from '../engine/assets'
import type { Renderer } from '../engine/renderer'
import { WORLD_INFO, type WorldId } from '../education/math'
import { MASCOT_MODELS } from './learningAssets'

type Mascot = { root: THREE.Group; mixer?: THREE.AnimationMixer; fallback?: THREE.Sprite; phase: number }
const POSITIONS: Record<WorldId, THREE.Vector3Tuple> = {
  numbers: [-7, -0.4, 0], counting: [-4, -0.2, 4.5], addition: [0, 0, -1.6], subtraction: [4, -0.2, 4.5], wisdom: [7, -0.4, 0],
}
const MASCOT_POSITIONS: THREE.Vector3Tuple[] = [[-7, 0.55, 0], [-4, 0.55, 4.5], [4, 0.55, 4.5], [7, 0.55, 0]]

function spriteText(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 256; canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 256, 256)
  ctx.fillStyle = color
  ctx.font = 'bold 176px system-ui, sans-serif'
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, 128, 132)
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  const material = new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false })
  const sprite = new THREE.Sprite(material)
  sprite.scale.set(1.4, 1.4, 1)
  return sprite
}

function makeIsland(id: WorldId, position: THREE.Vector3Tuple, order: number): THREE.Group {
  const color = WORLD_INFO[id].color
  const group = new THREE.Group()
  group.position.set(...position)
  const top = new THREE.Mesh(
    new THREE.CylinderGeometry(2.0, 2.3, 0.8, 10),
    new THREE.MeshStandardMaterial({ color: '#e8fff3', roughness: 0.9, metalness: 0 }),
  )
  top.position.y = -0.25
  top.castShadow = true; top.receiveShadow = true
  group.add(top)
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(1.75, 0.1, 8, 32),
    new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0 }),
  )
  rim.rotation.x = Math.PI / 2; rim.position.y = 0.17
  group.add(rim)
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.63, 0.86, 1.0, 12),
    new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0 }),
  )
  pedestal.position.set(0, 0.47, 0); pedestal.castShadow = true; pedestal.receiveShadow = true
  group.add(pedestal)
  const numeral = spriteText('۰۱۲۳۴'[order], color)
  numeral.position.set(0, 1.47, 0)
  group.add(numeral)
  // Rounded toy-like shrubs and stepping stones form a distinct silhouette for each world.
  for (let i = 0; i < 3; i += 1) {
    const a = (i / 3) * Math.PI * 2 + order * 0.6
    const shrub = new THREE.Mesh(
      new THREE.SphereGeometry(0.24 + (i % 2) * 0.06, 10, 8),
      new THREE.MeshStandardMaterial({ color: i % 2 ? '#a6e8a0' : '#72cf84', roughness: 0.95 }),
    )
    shrub.position.set(Math.cos(a) * 1.52, 0.17, Math.sin(a) * 1.52)
    shrub.castShadow = true
    group.add(shrub)
  }
  return group
}

function makeFallback(emoji: string): THREE.Sprite {
  const canvas = document.createElement('canvas')
  canvas.width = 256; canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.font = '180px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(emoji, 128, 138)
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }))
  sprite.scale.set(1.35, 1.35, 1)
  return sprite
}

function inPlaceIdle(clip: THREE.AnimationClip): THREE.AnimationClip {
  const copy = clip.clone()
  copy.tracks = copy.tracks.filter(track => {
    if (!track.name.endsWith('.position')) return true
    const parts = track.name.split(/[.\[\]|:]/).filter(Boolean)
    const target = parts.at(-2)?.toLowerCase() ?? ''
    // Gameplay owns model travel. Keep the authored pose/limb channels but never animate the
    // visual root or pelvis across its fixed podium; this preserves a stationary camera target.
    return !['root', 'hips', 'hip', 'pelvis', 'armature'].includes(target)
  })
  return copy
}

export class LearningScene {
  readonly scene = new THREE.Scene()
  readonly camera = new THREE.PerspectiveCamera(42, 1, 0.1, 110)
  private readonly islands = new Map<WorldId, THREE.Group>()
  private readonly mascots: Mascot[] = []
  private focus?: WorldId
  private clock = 0
  private orbitSpeed = 0.045

  constructor(private readonly renderer: Renderer, private readonly assets: Assets) {
    this.scene.background = new THREE.Color('#b9e6f2')
    this.scene.fog = new THREE.Fog('#b9e6f2', 34, 90)
    this.scene.add(new THREE.HemisphereLight('#f8ffff', '#8db8a2', 2.0))
    const sun = new THREE.DirectionalLight('#fff5d7', 2.2)
    sun.position.set(-9, 15, 9); sun.castShadow = true
    sun.shadow.mapSize.set(renderer.shadowMapSize, renderer.shadowMapSize)
    sun.shadow.camera.left = -22; sun.shadow.camera.right = 22; sun.shadow.camera.top = 22; sun.shadow.camera.bottom = -22
    this.scene.add(sun)
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(180, 180),
      new THREE.MeshStandardMaterial({ color: '#9ad9c4', roughness: 0.96, metalness: 0 }),
    )
    ground.rotation.x = -Math.PI / 2; ground.position.y = -1.75; ground.receiveShadow = true
    this.scene.add(ground)
    for (const [index, id] of (Object.keys(WORLD_INFO) as WorldId[]).entries()) {
      const island = makeIsland(id, POSITIONS[id], index)
      this.scene.add(island); this.islands.set(id, island)
    }
    const cloudMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1 })
    for (let i = 0; i < 10; i += 1) {
      const cloud = new THREE.Group()
      const x = ((i * 19) % 34) - 17
      const z = ((i * 13) % 22) - 11
      for (let j = 0; j < 3; j += 1) {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.65 + j * 0.12, 10, 8), cloudMat)
        puff.position.set(j * 0.68, j % 2 ? 0.16 : 0, 0)
        cloud.add(puff)
      }
      cloud.position.set(x, 5.5 + (i % 3) * 1.2, z)
      this.scene.add(cloud)
    }
    for (const [index, model] of MASCOT_MODELS.entries()) {
      const root = new THREE.Group()
      root.position.set(...MASCOT_POSITIONS[index])
      const fallback = makeFallback(model.emoji)
      fallback.position.y = 1.3
      root.add(fallback)
      this.scene.add(root)
      this.mascots.push({ root, fallback, phase: index * 1.7 })
    }
    this.camera.position.set(0, 12, 24)
    this.camera.lookAt(0, 0, 1)
  }

  setFocus(world: WorldId): void {
    this.focus = world
    for (const [id, island] of this.islands) {
      island.scale.setScalar(id === world ? 1.08 : 1)
    }
  }

  setOrbitSpeed(value: number): void { this.orbitSpeed = Math.max(0, Math.min(0.15, value)) }

  async loadCompanions(onProgress?: (loaded: number, total: number) => void, onError?: (label: string) => void): Promise<void> {
    let loaded = 0
    for (const [index, model] of MASCOT_MODELS.entries()) {
      try {
        const gltf = await this.assets.gltf(model.url)
        const visual = cloneSkinned(gltf.scene)
        const bounds = new THREE.Box3().setFromObject(visual)
        const size = bounds.getSize(new THREE.Vector3())
        const scale = size.y > 0 ? 2.55 / size.y : 1
        visual.scale.setScalar(scale)
        visual.position.y = -bounds.min.y * scale
        visual.traverse(object => {
          if (!(object instanceof THREE.Mesh)) return
          object.castShadow = true; object.receiveShadow = true
          const materials = Array.isArray(object.material) ? object.material : [object.material]
          for (const material of materials) { material.roughness = Math.max(material.roughness ?? 0.7, 0.62); material.metalness = Math.min(material.metalness ?? 0, 0.08) }
        })
        const actor = this.mascots[index]
        if (actor.fallback) {
          actor.root.remove(actor.fallback)
          actor.fallback.material.map?.dispose(); actor.fallback.material.dispose()
          actor.fallback = undefined
        }
        actor.root.add(visual)
        if (gltf.animations.length) {
          const mixer = new THREE.AnimationMixer(visual)
          actor.mixer = mixer
          mixer.clipAction(inPlaceIdle(gltf.animations[0])).play()
        }
      } catch {
        onError?.(model.label)
      }
      loaded += 1
      onProgress?.(loaded, MASCOT_MODELS.length)
    }
  }

  step(dt: number): void {
    this.clock += Math.max(0, Math.min(dt, 0.1))
    for (const [index, island] of [...this.islands.values()].entries()) {
      island.position.y = POSITIONS[(Object.keys(WORLD_INFO) as WorldId[])[index]][1] + Math.sin(this.clock * 0.7 + index) * 0.08
    }
    for (const mascot of this.mascots) {
      mascot.mixer?.update(dt)
      mascot.root.position.y = MASCOT_POSITIONS[this.mascots.indexOf(mascot)][1] + Math.sin(this.clock * 1.05 + mascot.phase) * 0.055
    }
    const t = this.clock * this.orbitSpeed + (this.focus ? 0.65 : 0.9)
    const target = this.focus ? new THREE.Vector3(...POSITIONS[this.focus]) : new THREE.Vector3(0, 0, 1)
    const desired = new THREE.Vector3(Math.sin(t) * 2.2, 11.3, 22 + Math.cos(t) * 2.2).add(target.clone().multiplyScalar(0.18))
    this.camera.position.lerp(desired, 0.025)
    this.camera.lookAt(target.x, target.y + 0.55, target.z)
  }

  render(): void { this.renderer.render(this.scene, this.camera) }
}
