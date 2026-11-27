import * as THREE from 'three'

/** Small modelling vocabulary, with real bevels, open profiles and curved joinery. */
export function mesh(parent, name, geometry, material, position = [0, 0, 0])
{
    const object = new THREE.Mesh(geometry, material)
    object.name = name
    object.position.set(...position)
    object.castShadow = !material.transparent
    object.receiveShadow = true
    parent.add(object)
    return object
}

export function box(parent, name, size, position, material, bevel = 0.03)
{
    const [w, h, d] = size
    const b = Math.max(0, Math.min(bevel, w * 0.22, h * 0.22, d * 0.22))
    let geometry
    if(b < 0.003) geometry = new THREE.BoxGeometry(w, h, d)
    else
    {
        const shape = new THREE.Shape()
        const x = w * 0.5 - b, y = h * 0.5 - b
        shape.moveTo(-x, -y); shape.lineTo(x, -y); shape.lineTo(x, y); shape.lineTo(-x, y); shape.closePath()
        geometry = new THREE.ExtrudeGeometry(shape, { depth: d - b * 2, steps: 1,
            bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 2, curveSegments: 1 })
        geometry.translate(0, 0, -(d - b * 2) * 0.5)
    }
    return mesh(parent, name, geometry, material, position)
}

export function rod(parent, name, a, b, radius, material)
{
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
    const direction = end.clone().sub(start)
    const object = mesh(parent, name, new THREE.CylinderGeometry(radius, radius, direction.length(), 12), material)
    object.position.copy(start).add(end).multiplyScalar(0.5)
    if(direction.lengthSq()) object.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize())
    return object
}

export function tube(parent, name, points, radius, material, closed = false)
{
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, 'centripetal')
    return mesh(parent, name, new THREE.TubeGeometry(curve, Math.max(20, points.length * 8), radius, 7, closed), material)
}

export function lathe(parent, name, profile, position, material, segments = 32)
{
    return mesh(parent, name, new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), segments), material, position)
}

export function gear(parent, name, radius, depth, teeth, material, position)
{
    const shape = new THREE.Shape()
    for(let tooth = 0; tooth < teeth; tooth++)
    {
        for(let step = 0; step < 4; step++)
        {
            const angle = (tooth + step / 4) / teeth * Math.PI * 2
            const r = radius * (step === 0 || step === 3 ? 0.83 : 1)
            const x = Math.cos(angle) * r, y = Math.sin(angle) * r
            if(tooth === 0 && step === 0) shape.moveTo(x, y)
            else shape.lineTo(x, y)
        }
    }
    shape.closePath()
    const hole = new THREE.Path()
    hole.absarc(0, 0, radius * 0.2, 0, Math.PI * 2, true)
    shape.holes.push(hole)
    const geometry = new THREE.ExtrudeGeometry(shape, { depth, steps: 1, bevelEnabled: true,
        bevelSize: Math.min(0.004, depth / 6), bevelThickness: Math.min(0.004, depth / 6), bevelSegments: 1, curveSegments: 12 })
    geometry.translate(0, 0, -depth / 2)
    return mesh(parent, name, geometry, material, position)
}

/** Compile only completed models: their vertex buffers stay immutable afterward. */
export function optimizeStaticParts(root, shouldBatch)
{
    const buckets = new Map(), discarded = new Set()
    root.traverse((part) =>
    {
        const geometry = part.geometry
        if(!part.isMesh || !geometry || Object.keys(geometry.morphAttributes).length) return
        const attributes = Object.entries(geometry.attributes).sort(([a], [b]) => a.localeCompare(b))
        if(geometry.index) attributes.push(['index', geometry.index])
        if(attributes.some(([, a]) => a.isInterleavedBufferAttribute || a.isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage)) return
        const key = JSON.stringify([geometry.type, geometry.groups, geometry.drawRange,
            attributes.map(([name, a]) => [name, a.array.constructor.name, a.itemSize, a.normalized, a.count])])
        const candidates = buckets.get(key) || []
        const existing = candidates.find((candidate) => attributes.every(([name, a]) =>
        {
            const other = name === 'index' ? candidate.index : candidate.attributes[name]
            return a.array === other.array || a.array.every((value, i) => value === other.array[i])
        }))
        if(existing && existing !== geometry)
        {
            part.geometry = existing
            discarded.add(geometry)
        }
        else if(!existing)
        {
            candidates.push(geometry)
            buckets.set(key, candidates)
        }
    })
    discarded.forEach((geometry) => geometry.dispose())

    const parents = new Map(), batchMaterials = new Map()
    root.traverse((part) =>
    {
        if(!part.isMesh || part.isInstancedMesh || !part.parent || !shouldBatch(part)) return
        if(!part.visible || part.children.length || Array.isArray(part.material) || part.material.transparent ||
            Object.keys(part.userData).length || part.customDepthMaterial || part.customDistanceMaterial) return
        if(part.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
            part.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return
        if(part.matrixAutoUpdate) part.updateMatrix()
        if(!(part.matrix.determinant() > 0)) return // r130 instances cannot mirror winding.
        const key = [part.geometry.uuid, part.material.uuid, part.castShadow, part.receiveShadow,
            part.layers.mask, part.renderOrder].join(':')
        if(!parents.has(part.parent)) parents.set(part.parent, new Map())
        const groups = parents.get(part.parent)
        if(!groups.has(key)) groups.set(key, [])
        groups.get(key).push(part)
    })
    for(const [parent, groups] of parents)
    {
        for(const parts of groups.values())
        {
            if(parts.length < 2) continue
            const first = parts[0]
            // r130's material fast-path does not detect instancingColor changes.
            // Isolate new uncolored batches; clone the finish, not its textures.
            if(!batchMaterials.has(first.material)) batchMaterials.set(first.material, first.material.clone())
            const batch = new THREE.InstancedMesh(first.geometry, batchMaterials.get(first.material), parts.length)
            batch.name = `static:${first.name}`
            batch.userData.partNames = parts.map((part) => part.name)
            batch.castShadow = first.castShadow; batch.receiveShadow = first.receiveShadow
            batch.layers.mask = first.layers.mask; batch.renderOrder = first.renderOrder
            // r130 tests only the untransformed base geometry when culling instances.
            batch.frustumCulled = false
            parts.forEach((part, i) => { batch.setMatrixAt(i, part.matrix); parent.remove(part) })
            batch.instanceMatrix.needsUpdate = true
            parent.add(batch)
        }
    }
}

export function canvasTexture(width, height, draw)
{
    if(typeof document === 'undefined' || !document.createElement) return null
    const canvas = document.createElement('canvas')
    canvas.width = width; canvas.height = height
    const context = canvas.getContext('2d')
    if(!context) return null
    draw(context, width, height)
    const texture = new THREE.CanvasTexture(canvas)
    texture.encoding = THREE.sRGBEncoding
    texture.anisotropy = 4
    return texture
}

export function textPlane(parent, name, text, width, height, position, options = {})
{
    const { color = '#ead9b4', background = 'transparent', font = 'Georgia', fontSize = 48 } = options
    const map = canvasTexture(1024, 256, (context, w, h) =>
    {
        if(background !== 'transparent') { context.fillStyle = background; context.fillRect(0, 0, w, h) }
        context.fillStyle = color; context.textAlign = 'center'; context.textBaseline = 'middle'
        context.font = `${fontSize * 2}px ${font}`
        context.fillText(text, w / 2, h / 2, w * 0.92)
    })
    const material = new THREE.MeshBasicMaterial({ map, color: map ? 0xffffff : color,
        transparent: background === 'transparent', depthWrite: background !== 'transparent', side: THREE.DoubleSide, toneMapped: false })
    return mesh(parent, name, new THREE.PlaneGeometry(width, height), material, position)
}
