const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const path = require('node:path')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

function load(relative, imports = {}, globals = {}) {
    const filename = path.join(__dirname, '../src/Experience', relative)
    const code = transformFileSync(filename, {
        babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
    }).code
    const module = { exports: {} }
    vm.runInNewContext(code, {
        module, exports: module.exports, URL,
        require: (name) => Object.hasOwn(imports, name) ? imports[name] : require(name),
        ...globals
    }, { filename })
    return module.exports
}

const context = new Proxy({}, {
    get: (object, key) => object[key] || (key === 'measureText' ? () => ({ width: 12 }) :
        key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {})
})
const document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) }

function assertFiniteGeometry(group) {
    group.updateMatrixWorld(true)
    group.traverse((object) => {
        assert.ok(object.matrixWorld.elements.every(Number.isFinite), object.name)
        if(object.geometry) {
            const position = object.geometry.getAttribute('position')
            if(position) assert.ok([...position.array].every(Number.isFinite), object.name)
            for(const material of Array.isArray(object.material) ? object.material : [object.material]) {
                if(material?.vertexColors) assert.ok(object.geometry.getAttribute('color'), `${object.name}: missing vertex colors darken instance colors`)
            }
        }
        if(object.isInstancedMesh) assert.ok([...object.instanceMatrix.array].every(Number.isFinite), object.name)
    })
}

function worldVertices(group, visit) {
    group.updateWorldMatrix(true, true)
    const matrix = new THREE.Matrix4(), vertex = new THREE.Vector3()
    group.traverse((object) => {
        if(!object.geometry?.attributes.position) return
        const positions = object.geometry.attributes.position
        for(let instance = 0; instance < (object.isInstancedMesh ? object.count : 1); instance++) {
            if(object.isInstancedMesh) {
                object.getMatrixAt(instance, matrix)
                matrix.premultiply(object.matrixWorld)
            }
            else matrix.copy(object.matrixWorld)
            for(let index = 0; index < positions.count; index++) {
                vertex.fromBufferAttribute(positions, index).applyMatrix4(matrix)
                visit(vertex, object, instance)
            }
        }
    })
}

function ellipseRadius([x, z], axes = [6.8, 4.6]) {
    return Math.hypot(x / axes[0], z / axes[1])
}

test('board fronts swap in actual rays and reverse repeatedly within the closed-open range', () => {
    const Station = load('MapleStation/Station.js', {}, { document }).default
    const station = new Station()
    const origin = new THREE.Vector3(1, 2.2, 8)
    const target = station.boardPivot.getWorldPosition(new THREE.Vector3())
    const ray = new THREE.Raycaster(origin, target.clone().sub(origin).normalize())
    const faces = [station.boardMesh, station.boardBackMesh]
    assert.equal(ray.intersectObjects(faces)[0].object, station.boardMesh)
    station.setBoard(true)
    station.update(0, true)
    assert.equal(ray.intersectObjects(faces)[0].object, station.boardBackMesh)
    for(const invalid of [NaN, Infinity, -Infinity, -0.1, null, '1', {}, []]) {
        station.setBoard(false)
        station.update(invalid, true)
        assert.equal(station.boardAngle, Math.PI)
    }
    for(let pass = 0; pass < 8; pass++) {
        const was = station.boardAngle
        station.setBoard(pass % 2 === 1)
        station.update(0.11)
        assert.ok(station.boardAngle >= 0 && station.boardAngle <= Math.PI)
        assert.ok(pass % 2 ? station.boardAngle > was : station.boardAngle < was)
        assert.equal(station.boardPivot.rotation.y, station.boardAngle)
        worldVertices(station.group, (vertex, object) => {
            if(object.name.includes('island')) return
            assert.ok(ellipseRadius([vertex.x, vertex.z]) <= 0.65 + 1e-6, object.name)
        })
    }
    station.setBoard(false)
    station.update(Number.MAX_VALUE)
    assert.equal(station.boardAngle, 0)
    assertFiniteGeometry(station.group)
})

test('maple resources including textures and r130 instance buffers dispose exactly once', () => {
    const Station = load('MapleStation/Station.js', {}, { document }).default
    const Landscape = load('MapleStation/Landscape.js').default
    const disposeGroup = load('Shared/disposeGroup.js').default
    const root = new THREE.Group()
    root.add(new Station().group, new Landscape().group)
    new THREE.Scene().add(root)
    const counts = new Map()
    root.traverse((object) => {
        const materials = Array.isArray(object.material) ? object.material : object.material ? [object.material] : []
        const resources = [object.isInstancedMesh ? object : null, object.geometry, ...materials].filter(Boolean)
        for(const material of materials)
            for(const value of Object.values(material)) if(value?.isTexture) resources.push(value)
        for(const resource of resources) {
            if(counts.has(resource)) continue
            counts.set(resource, 0)
            resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1))
        }
    })
    disposeGroup(root)
    assert.equal(root.parent, null)
    assert.ok(counts.size > 50)
    for(const [resource, count] of counts) assert.equal(count, 1, resource.name || resource.type)
})

test('island moss really ends at y=-0.1 with a 19-by-14 footprint and a locally faded shadow', () => {
    const Landscape = load('MapleStation/Landscape.js').default
    const landscape = new Landscape()
    const moss = new THREE.Box3().setFromObject(landscape.group.getObjectByName('muted-sage-moss-island'))
    const bottom = new THREE.Box3().setFromObject(landscape.group.getObjectByName('dark-petrol-island-footing'))
    assert.ok(Math.abs(moss.max.y + 0.1) < 1e-6, `moss top ${moss.max.y}`)
    assert.ok(Math.abs(bottom.min.y + 1.1) < 1e-6, `island base ${bottom.min.y}`)
    assert.ok(Math.abs(moss.getSize(new THREE.Vector3()).x - 19) < 1e-5)
    assert.ok(Math.abs(moss.getSize(new THREE.Vector3()).z - 14) < 1e-5)
    const shadow = landscape.group.getObjectByName('groundpatch-soft-shadow').material
    assert.equal(shadow.transparent, true)
    assert.equal(shadow.depthWrite, false)
    assert.ok(shadow.isShaderMaterial && shadow.fragmentShader.includes('smoothstep'))
})

test('every actual landscape and station vertex remains clear of the reserved ellipse corridor', () => {
    const Landscape = load('MapleStation/Landscape.js').default
    const Station = load('MapleStation/Station.js', {}, { document }).default
    const landscape = new Landscape()
    const station = new Station()
    for(const group of [landscape.group, station.group]) worldVertices(group, (vertex, object) => {
        if(object.name.includes('island') || object.name === 'groundpatch-soft-shadow') return
        const radius = ellipseRadius([vertex.x, vertex.z])
        assert.ok(radius <= 0.65 + 1e-6 || radius >= 1.45 - 1e-6, `${object.name}: ${radius}`)
    })
    let treeTop = 0
    worldVertices(landscape.group, (vertex, object) => {
        if(object.name === 'autumn-crown-layers') treeTop = Math.max(treeTop, vertex.y)
    })
    assert.ok(treeTop > 4.8 && treeTop <= 5.2 + 1e-6, `tree top ${treeTop}`)
})

test('station lamps switch their own bulbs and ground pools but never the ticket window', () => {
    const Station = load('MapleStation/Station.js', {}, { document }).default
    const station = new Station()
    const window = station.group.getObjectByName('ticket-booth-window')
    const intensity = window.material.emissiveIntensity
    const windowColor = window.material.emissive.clone()
    assert.equal(station.lampsOn, true)
    assert.ok(station._lampMaterials.every((material) => material.emissiveIntensity > 0))
    station.setLamps(false)
    assert.equal(station.lampsOn, false)
    assert.ok(station._lampMaterials.every((material) => material.emissiveIntensity === 0))
    assert.ok(station._lampGlows.every((glow) => glow.visible === false))
    assert.equal(window.material.emissiveIntensity, intensity)
    assert.ok(window.material.emissive.equals(windowColor))
    station.setLamps(true)
    assert.equal(station.lampsOn, true)
    assert.ok(station._lampMaterials.every((material) => material.emissiveIntensity > 0))
    assert.ok(station._lampGlows.every((glow) => glow.visible === true))
    assert.equal(window.material.emissiveIntensity, intensity)
})


test('station timetable board rotates to its target without overshooting and honors reduced motion', () => {
    const Station = load('MapleStation/Station.js', {}, { document }).default
    const station = new Station()
    station.setBoard(true)
    station.update(1 / 60)
    assert.ok(station.boardAngle > 0 && station.boardAngle < Math.PI)
    assert.equal(station.boardPivot.rotation.y, station.boardAngle)
    const mid = station.boardAngle
    station.update(0, true)
    assert.equal(station.boardOpen, true)
    assert.equal(station.boardAngle, Math.PI)
    assert.ok(mid < station.boardAngle)
    const open = station.boardAngle
    station.setBoard(false)
    station.update(NaN)
    assert.equal(station.boardAngle, open)
    station.update(Infinity)
    assert.equal(station.boardAngle, open)
    station.update(-0.2)
    assert.equal(station.boardAngle, open)
    station.update(0, true)
    assert.equal(station.boardAngle, 0)
    assert.equal(station.boardPivot.rotation.y, 0)
})

test('Maple Station constructs finite pickable architecture with separate front and back canvas faces', () => {
    const Station = load('MapleStation/Station.js', {}, { document }).default
    const station = new Station()
    assertFiniteGeometry(station.group)
    assert.equal(station.group.name, 'maple-valley-station')
    assert.equal(station.boardAngle, 0)
    assert.equal(station.boardOpen, false)
    assert.equal(station.lightPositions.length, 2)
    assert.ok(station.lightPositions.every((point) => point.isVector3 && point.toArray().every(Number.isFinite)))
    assert.ok(station.hitTargets.lamp.length >= 2)
    assert.ok(station.hitTargets.board.length >= 2)
    assert.ok(station.anchors.lamp.isVector3 && station.anchors.lamp.toArray().every(Number.isFinite))
    assert.ok(station.anchors.board.isVector3 && station.anchors.board.toArray().every(Number.isFinite))
    assert.ok(station.boardPivot && station.boardMesh && station.boardBackMesh)
    assert.ok(station.boardMesh.material.map.isCanvasTexture)
    assert.ok(station.boardBackMesh.material.map.isCanvasTexture)
    assert.notEqual(station.boardMesh.material.map, station.boardBackMesh.material.map)
    assert.equal(station.boardMesh.material.side, THREE.FrontSide)
    assert.equal(station.boardBackMesh.material.side, THREE.FrontSide)
    assert.equal(station.boardBackMesh.rotation.y, Math.PI)
    assert.ok(station.group.getObjectByName('platform-brick-pavers').isInstancedMesh)
    assert.ok(station.group.getObjectByName('standing-seam-roof-panels').isInstancedMesh)
    assert.ok(station.group.getObjectByName('bench-wood-slats').isInstancedMesh)
    const point = station.boardMesh.getWorldPosition(new THREE.Vector3())
    const camera = new THREE.Vector3().setFromSpherical(new THREE.Spherical(25.2, 1.13, -0.68))
        .add(new THREE.Vector3(0, 1, 0))
    assert.ok(new THREE.Raycaster(camera, point.clone().sub(camera).normalize())
        .intersectObjects(station.hitTargets.board, true).length)
    const lampPoint = station.lightPositions[0]
    assert.ok(new THREE.Raycaster(camera, lampPoint.clone().sub(camera).normalize())
        .intersectObjects(station.hitTargets.lamp, true).length)
})

test('every platform paving-brick corner is supported by the chamfered stone slab', () => {
    const Station = load('MapleStation/Station.js', {}, { document }).default
    const station = new Station()
    const slab = station.group.getObjectByName('dressed-stone-platform')
    const ray = new THREE.Raycaster(new THREE.Vector3(), new THREE.Vector3(0, -1, 0))
    const checked = new Set()
    worldVertices(station.group, (vertex, object) => {
        if(object.name !== 'platform-brick-pavers') return
        const key = `${vertex.x.toFixed(6)},${vertex.z.toFixed(6)}`
        if(checked.has(key)) return
        checked.add(key)
        ray.ray.origin.set(vertex.x, 1, vertex.z)
        assert.ok(ray.intersectObject(slab).length, `unsupported platform corner ${key}`)
    })
    assert.ok(checked.size > 100)
})

test('stone forecourt path is visible beside the platform and is seated on the island surface', () => {
    const Landscape = load('MapleStation/Landscape.js').default
    const landscape = new Landscape()
    assert.ok(landscape.group.userData.layout.path.some((point) => point.x < -2.6 && point.z > 1))
    const pathMesh = landscape.group.getObjectByName('station-stone-path')
    const matrix = new THREE.Matrix4(), position = new THREE.Vector3(), scale = new THREE.Vector3(), rotation = new THREE.Quaternion()
    for(let index = 0; index < pathMesh.count; index++) {
        pathMesh.getMatrixAt(index, matrix)
        matrix.decompose(position, rotation, scale)
        assert.ok(position.y - scale.y / 2 <= -0.1 + 1e-6, `floating path slab ${index}`)
    }
})

test('autumn trees include folded maple leaf fringes and upright sparse miscanthus details', () => {
    const Landscape = load('MapleStation/Landscape.js').default
    const landscape = new Landscape()
    const fringe = landscape.group.getObjectByName('maple-leaf-fringe')
    assert.ok(fringe?.isInstancedMesh && fringe.count >= 60)
    assert.ok(fringe.geometry.getAttribute('position').count >= 30)
    assert.ok(fringe.instanceColor)
    const heads = landscape.group.getObjectByName('miscanthus-feather-heads')
    assert.ok(heads?.isInstancedMesh && heads.count >= 9)
    assertFiniteGeometry(landscape.group)
})

test('Maple landscape is seeded, layered, and keeps static sites out of the tram safety band', () => {
    const Landscape = load('MapleStation/Landscape.js').default
    const landscape = new Landscape()
    const other = new Landscape()
    assertFiniteGeometry(landscape.group)
    assert.equal(landscape.group.name, 'maple-valley-landscape')
    assert.equal(landscape.group.userData.layout.island.width, 19)
    assert.equal(landscape.group.userData.layout.island.depth, 14)
    assert.ok(landscape.group.userData.layout.island.topY <= -0.1 + 1e-9)

    const layout = landscape.group.userData.layout
    assert.ok(layout.treeSites.length >= 3)
    assert.ok(new Set(layout.treeSites.map((site) => site.height)).size >= 3)
    assert.ok(layout.treeSites.some((site) => site.x === -3.6 && site.z === -1.6 && site.height === 5.2))
    assert.ok(layout.treeSites.some((site) => site.x === 3.6 && site.z === -1.6))
    layout.treeSites.forEach((site) => assert.ok(ellipseRadius([site.x, site.z]) <= 0.65 + 1e-9))
    layout.staticSites.forEach((site) => {
        const radius = ellipseRadius([site.x, site.z])
        assert.ok(radius <= 0.65 + 1e-9 || radius >= 1.45 - 1e-9, `${site.name}: ${radius}`)
    })
    layout.path.forEach((point) => assert.ok(ellipseRadius([point.x, point.z]) <= 0.65 + 1e-9))
    assert.ok(layout.platform.frontEdgeZ <= 2.8 + 1e-9)

    const crown = landscape.group.getObjectByName('autumn-crown-layers')
    const leaves = landscape.group.getObjectByName('ground-leaf-dots')
    assert.ok(crown && crown.isInstancedMesh)
    assert.ok(leaves && leaves.isInstancedMesh)
    assert.deepEqual(crown.instanceMatrix.array, other.group.getObjectByName('autumn-crown-layers').instanceMatrix.array)
    assert.deepEqual(leaves.instanceMatrix.array, other.group.getObjectByName('ground-leaf-dots').instanceMatrix.array)
    assert.ok(landscape.group.getObjectByName('maple-tree-1'))
    assert.ok(landscape.group.getObjectByName('maple-tree-2'))
    assert.ok(landscape.group.getObjectByName('ginkgo-tree-3'))
})
