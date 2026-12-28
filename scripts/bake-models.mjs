#!/usr/bin/env node
// Prepare the web copies of 3D models for ModelViewer.astro. Print files
// (.3mf, .stl) are not touched. For each plain exported .glb it
//   1. bakes ambient occlusion into vertex colors, so grooves and joints read
//      as dark lines. Edges are split only where the shading changes.
//   2. sets a molded-plastic finish: glossy yellow, matte dark parts.
//   3. quantizes the result, which three.js reads without an extra decoder.
// It also writes studio.hdr, the light the viewer uses.
//
//   npm i --no-save @gltf-transform/core @gltf-transform/extensions \
//     @gltf-transform/functions three-mesh-bvh
//   node scripts/bake-models.mjs <out-dir> <in.glb>[=name] ...
//
// Input must be the original export: baking a baked file darkens it twice.

import { statSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { quantize } from '@gltf-transform/functions'
import * as THREE from 'three'
import { MeshBVH } from 'three-mesh-bvh'

const RAYS = 96
const REACH = 0.01 // metres: geometry further away casts no occlusion
const MIN_EDGE = 0.0005
const MAX_EDGE = 0.005 // always split longer edges, so no groove is missed
const TOLERANCE = 0.05 // shading error at an edge's midpoint worth a split

const hemisphere = Array.from({ length: RAYS }, (_, i) => {
  const u = (i + 0.5) / RAYS
  const angle = i * 2.399963
  return [Math.sqrt(u) * Math.cos(angle), Math.sqrt(u) * Math.sin(angle), Math.sqrt(1 - u)]
})

const isClear = (prim) => prim.getMaterial().getAlphaMode() === 'BLEND'

function occluder(prims) {
  const soup = []
  for (const prim of prims) {
    if (isClear(prim)) continue
    const P = prim.getAttribute('POSITION').getArray()
    for (const i of prim.getIndices().getArray()) soup.push(P[3 * i], P[3 * i + 1], P[3 * i + 2])
  }
  const g = 0.2 // the ground, so undersides darken
  soup.push(-g, 0, -g, g, 0, -g, g, 0, g, -g, 0, -g, g, 0, g, -g, 0, g)
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(soup), 3))
  return new MeshBVH(geometry)
}

const ray = new THREE.Ray()
const n = new THREE.Vector3()
const t = new THREE.Vector3()
const b = new THREE.Vector3()

function light(bvh, px, py, pz, nx, ny, nz) {
  n.set(nx, ny, nz).normalize()
  t.set(Math.abs(n.x) < 0.9 ? 1 : 0, Math.abs(n.x) < 0.9 ? 0 : 1, 0).cross(n).normalize()
  b.crossVectors(n, t)
  let blocked = 0
  for (const [x, y, z] of hemisphere) {
    ray.origin.set(px, py, pz).addScaledVector(n, 5e-5)
    ray.direction.set(0, 0, 0).addScaledVector(t, x).addScaledVector(b, y).addScaledVector(n, z)
    const hit = bvh.raycastFirst(ray, THREE.DoubleSide, 0, REACH)
    if (hit) blocked += 1 - hit.distance / REACH
  }
  return Math.max(0.12, Math.pow(1 - blocked / RAYS, 1.5))
}

function bake(doc, prim, bvh) {
  const P = Array.from(prim.getAttribute('POSITION').getArray())
  const N = Array.from(prim.getAttribute('NORMAL').getArray())
  let I = Array.from(prim.getIndices().getArray())
  const A = []
  for (let i = 0; i < P.length; i += 3) A.push(light(bvh, P[i], P[i + 1], P[i + 2], N[i], N[i + 1], N[i + 2]))
  const length = (i, j) => Math.hypot(P[3 * i] - P[3 * j], P[3 * i + 1] - P[3 * j + 1], P[3 * i + 2] - P[3 * j + 2])

  // Each edge decides for itself, so neighbouring triangles always agree.
  const middles = new Map()
  const middle = (i, j) => {
    const key = i < j ? `${i}_${j}` : `${j}_${i}`
    if (middles.has(key)) return middles.get(key)
    const d = length(i, j)
    let made = -1
    if (d > MIN_EDGE) {
      const p = [0, 1, 2].map((k) => (P[3 * i + k] + P[3 * j + k]) / 2)
      const m = [0, 1, 2].map((k) => N[3 * i + k] + N[3 * j + k])
      const l = Math.hypot(...m) || 1
      const shade = light(bvh, ...p, ...m)
      if (d > MAX_EDGE || Math.abs(shade - (A[i] + A[j]) / 2) > TOLERANCE) {
        made = A.length
        P.push(...p)
        N.push(...m.map((v) => v / l))
        A.push(shade)
      }
    }
    middles.set(key, made)
    return made
  }

  for (let pass = 0; pass < 10; pass++) {
    const out = []
    let split = false
    for (let k = 0; k < I.length; k += 3) {
      let [i, j, l] = [I[k], I[k + 1], I[k + 2]]
      let [x, y, z] = [middle(i, j), middle(j, l), middle(l, i)]
      const count = (x >= 0) + (y >= 0) + (z >= 0)
      if (!count) { out.push(i, j, l); continue }
      split = true
      if (count === 3) { out.push(i, x, z, x, j, y, z, y, l, x, y, z); continue }
      while (count === 1 ? x < 0 : !(x >= 0 && y >= 0)) {
        ;[i, j, l] = [j, l, i]
        ;[x, y, z] = [y, z, x]
      }
      if (count === 1) out.push(i, x, l, x, j, l)
      else if (length(i, y) < length(x, l)) out.push(x, j, y, i, x, y, i, y, l)
      else out.push(x, j, y, i, x, l, x, y, l)
    }
    I = out
    if (!split) break
  }

  const color = new Uint8Array(A.length * 4).fill(255)
  A.forEach((v, i) => color.fill(Math.round(255 * v), 4 * i, 4 * i + 3))
  const buffer = doc.getRoot().listBuffers()[0]
  prim.getAttribute('POSITION').setArray(new Float32Array(P))
  prim.getAttribute('NORMAL').setArray(new Float32Array(N))
  prim.getIndices().setArray(A.length < 65535 ? new Uint16Array(I) : new Uint32Array(I))
  prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC4').setBuffer(buffer).setNormalized(true).setArray(color))
  return A.length
}

// A dark room with a strong softbox high on the left, a weak cool fill on the
// right and a strip behind. Uncompressed Radiance RGBE.
function studio() {
  const W = 128
  const H = 64
  const lights = [
    { at: [-0.75, 0.9, 0.55], size: [0.5, 0.4], power: 16, tint: [1, 0.96, 0.9] },
    { at: [0.95, 0.35, 0.5], size: [0.35, 0.6], power: 2.2, tint: [0.85, 0.93, 1] },
    { at: [0.2, 0.5, -1], size: [0.8, 0.25], power: 6, tint: [1, 1, 1] },
  ].map((l) => {
    const c = new THREE.Vector3(...l.at).normalize()
    const u = new THREE.Vector3(c.z, 0, -c.x).normalize()
    return { ...l, c, u, v: new THREE.Vector3().crossVectors(c, u) }
  })
  const soft = (x) => Math.max(0, Math.min(1, (1.25 - x) / 0.5))
  const pixels = Buffer.alloc(W * H * 4)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const theta = (Math.PI * (y + 0.5)) / H
      const phi = (2 * Math.PI * (x + 0.5)) / W - Math.PI
      const d = new THREE.Vector3(Math.sin(theta) * Math.cos(phi), Math.cos(theta), Math.sin(theta) * Math.sin(phi))
      const rgb = Array(3).fill(d.y < 0 ? 0.21 : 0.16 + 0.22 * d.y)
      for (const { c, u, v, size, power, tint } of lights) {
        const facing = d.dot(c)
        if (facing <= 0) continue
        const k = power * soft(Math.abs(d.dot(u) / facing) / size[0]) * soft(Math.abs(d.dot(v) / facing) / size[1])
        tint.forEach((q, i) => (rgb[i] += k * q))
      }
      const e = Math.floor(Math.log2(Math.max(...rgb))) + 1
      const o = 4 * (y * W + x)
      rgb.forEach((v, i) => (pixels[o + i] = Math.min(255, (v / 2 ** e) * 256)))
      pixels[o + 3] = e + 128
    }
  }
  return Buffer.concat([Buffer.from(`#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${H} +X ${W}\n`), pixels])
}

const [out, ...inputs] = process.argv.slice(2)
if (!inputs.length) throw new Error('usage: bake-models.mjs <out-dir> <in.glb>[=name] ...')
writeFileSync(join(out, 'studio.hdr'), studio())

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
for (const input of inputs) {
  const [file, name = basename(file, '.glb')] = input.split('=')
  const doc = await io.read(file)
  const prims = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives())
  if (prims.some((p) => p.getAttribute('COLOR_0'))) throw new Error(`${file} is already baked`)
  const bvh = occluder(prims)
  let vertices = 0
  for (const prim of prims) if (!isClear(prim)) vertices += bake(doc, prim, bvh)
  for (const m of doc.getRoot().listMaterials()) {
    if (/yellow/.test(m.getName())) m.setRoughnessFactor(0.32)
    else if (m.getAlphaMode() !== 'BLEND') m.setRoughnessFactor(0.6)
  }
  for (const part of [...doc.getRoot().listNodes(), ...doc.getRoot().listMeshes()]) {
    part.setName(part.getName().replace(basename(file, '.glb'), name))
  }
  await doc.transform(quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeColor: 8 }))
  const target = join(out, `${name}.glb`)
  await io.write(target, doc)
  console.log(`${name}: ${vertices} vertices, ${(statSync(target).size / 1e6).toFixed(2)} MB`)
}
