const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const THREE = require('three')
const { transformFileSync } = require('@babel/core')

const directory = path.resolve(__dirname, '../src/Experience/ClockworkShop')
function loader() {
    const cache = new Map()
    function load(file) {
        file = path.resolve(file)
        if(cache.has(file)) return cache.get(file)
        const module = { exports: {} }
        const { code } = transformFileSync(file, { babelrc: false, configFile: false,
            presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]] })
        vm.runInNewContext(code, { module, exports: module.exports, console,
            require: id => id === 'three' ? THREE : load(path.resolve(path.dirname(file), id)) }, { filename: file })
        cache.set(file, module.exports)
        return module.exports
    }
    return name => load(path.join(directory, name + '.js'))
}

function optimizer() {
    const optimize = loader()('Craft').optimizeStaticParts
    assert.equal(typeof optimize, 'function', 'Craft must provide scene-local static geometry reuse')
    return optimize
}

test('identical immutable geometry is shared locally without changing transforms, materials or other scenes', () => {
    const optimize = optimizer()
    const root = new THREE.Group(), material = new THREE.MeshStandardMaterial()
    const first = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), material)
    const second = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), material.clone())
    second.position.set(4, 5, 6)
    const different = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), material)
    different.geometry.attributes.uv.setX(0, 0.125)
    const oldSecond = second.geometry
    let released = 0, liveReleased = 0
    oldSecond.addEventListener('dispose', () => released++)
    first.geometry.addEventListener('dispose', () => liveReleased++)
    root.add(first, second, different)
    const pose = second.position.toArray(), ownMaterial = second.material
    optimize(root, () => false)
    assert.equal(second.geometry, first.geometry, 'only identical vertex/index layouts share the buffer')
    assert.notEqual(different.geometry, first.geometry, 'UV changes are render-significant')
    assert.equal(second.material, ownMaterial)
    assert.deepEqual(second.position.toArray(), pose)
    assert.equal(released, 1, 'discarded owned geometry is released once')
    assert.equal(liveReleased, 0)
    const other = new THREE.Group(), otherPart = new THREE.Mesh(new THREE.BoxGeometry(1, 2, 3), material)
    other.add(otherPart)
    optimize(other, () => false)
    assert.notEqual(otherPart.geometry, first.geometry, 'no global cache can retain another scene geometry')
    first.rotation.z = 0.3
    assert.equal(second.rotation.z, 0, 'sharing vertex data does not join moving transforms')
})

test('explicit opaque siblings batch in their own parent space while moving and unsafe parts stay independent', () => {
    const optimize = optimizer(), root = new THREE.Group(), material = new THREE.MeshStandardMaterial()
    const parents = [new THREE.Group(), new THREE.Group()]
    parents[0].position.set(5, 2, -3); parents[0].rotation.y = 0.4
    parents[1].position.set(-3, 4, 1); parents[1].rotation.x = 0.2
    const source = []
    for(const parent of parents) {
        root.add(parent)
        for(let i = 0; i < 3; i++) {
            const part = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), material)
            part.name = 'repeated-detail'
            part.position.set(i * 1.5, i * 0.2, 0)
            part.rotation.z = i * 0.15
            part.castShadow = true; part.receiveShadow = true
            parent.add(part); part.updateMatrix()
            source.push({ part, parent, matrix: part.matrix.clone() })
        }
    }
    const excluded = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), material)
    excluded.name = 'moving-gear'
    const glass = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), new THREE.MeshBasicMaterial({ transparent: true }))
    glass.name = 'repeated-detail'
    const mirrored = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), material)
    mirrored.name = 'repeated-detail'; mirrored.scale.x = -1
    const toggled = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), material)
    toggled.name = 'repeated-detail'; toggled.visible = false
    const owner = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.4, 0.3), material)
    owner.name = 'repeated-detail'; owner.add(new THREE.Group())
    parents[0].add(excluded, glass, mirrored, toggled, owner)
    optimize(root, part => part.name === 'repeated-detail')
    const batches = []
    root.traverse(part => { if(part.isInstancedMesh) batches.push(part) })
    assert.equal(batches.length, 2, 'siblings in different parent spaces must never join')
    for(const batch of batches) {
        assert.equal(batch.count, 3)
        assert.equal(batch.frustumCulled, false, 'r130 cannot cull against only the base geometry')
        assert.equal(batch.castShadow, true); assert.equal(batch.receiveShadow, true)
        assert.notEqual(batch.material, material, 'batches own isolated r130 shader state')
        assert.ok(batch.material.color.equals(material.color))
        assert.equal(batch.material.roughness, material.roughness)
        for(let i = 0; i < batch.count; i++) {
            const actual = new THREE.Matrix4(); batch.getMatrixAt(i, actual)
            const expected = source.filter(item => item.parent === batch.parent)[i].matrix
            assert.ok(actual.elements.every((value, j) => Math.abs(value - expected.elements[j]) < 1e-6))
        }
    }
    for(const part of [excluded, glass, mirrored, toggled, owner]) assert.equal(part.parent, parents[0])
    assert.equal(source.filter(item => item.part.parent).length, 0, 'no hidden duplicate meshes are retained')
    parents[0].rotation.z += 0.3
    root.updateMatrixWorld(true)
    const batch = batches.find(item => item.parent === parents[0]), matrix = new THREE.Matrix4()
    batch.getMatrixAt(1, matrix)
    const center = new THREE.Vector3().setFromMatrixPosition(matrix).applyMatrix4(batch.matrixWorld)
    const outward = new THREE.Vector3(0, 0, 1).transformDirection(batch.matrixWorld)
    const hits = new THREE.Raycaster(center.clone().addScaledVector(outward, 3), outward.negate()).intersectObject(batch)
    assert.ok(hits.some(hit => hit.instanceId === 1), 'real r130 instance picking follows the moving parent')
})

test('the finished shop reduces mesh submissions and unique geometry while retaining every modelled part', () => {
    const load = loader(), palette = load('Materials').default()
    const models = ['Interior', 'Clock', 'Workbench'].map(name => new (load(name).default)(palette))
    const geometries = new Set()
    let meshes = 0, representedParts = 0
    for(const model of models) model.group.traverse(part => {
        if(!part.isMesh) return
        meshes++; representedParts += part.isInstancedMesh ? part.count : 1
        geometries.add(part.geometry)
    })
    assert.ok(meshes <= 650, `render submission budget: ${meshes} meshes, baseline 1124`)
    assert.ok(geometries.size <= 450, `shared geometry budget: ${geometries.size}, baseline 1049`)
    assert.equal(representedParts, 1124 - 13 + 703, 'instancing retains all authored parts, not a reduced-detail model')
    const clock = models[1], bench = models[2]
    const ticks = []
    clock.group.traverse(part => {
        if(part.isInstancedMesh && part.userData.partNames?.some(name => name.startsWith('minute-tick-'))) ticks.push(part)
    })
    assert.equal(ticks.reduce((count, part) => count + part.count, 0), 60, 'all sixty physical minute indexes remain')
    assert.ok(clock.gears.every(part => part.parent && !part.isInstancedMesh))
    assert.ok(bench.watchGears.every(part => part.parent && !part.isInstancedMesh))
    assert.ok(bench.lampGlow.parent && bench._lampBulb.parent)
    bench.setLamp(false)
    assert.equal(bench.lampGlow.visible, false); assert.equal(bench._lampBulb.visible, false)
    const crownBatch = bench.windingKnob.children.find(part => part.isInstancedMesh)
    assert.ok(crownBatch && crownBatch.parent === bench.windingKnob)
    const before = crownBatch.getWorldPosition(new THREE.Vector3())
    const rotation = bench.windingKnob.rotation.y
    bench.windWatch(); bench.update(0.04)
    assert.notEqual(bench.windingKnob.rotation.y, rotation, 'knurling stays attached to the real rotating crown')
    assert.deepEqual(crownBatch.getWorldPosition(new THREE.Vector3()).toArray(), before.toArray())
})

test('new uncolored batches isolate r130 material program state from pre-existing colored instances', () => {
    const optimize = optimizer(), root = new THREE.Group(), material = new THREE.MeshStandardMaterial({ color: 0x876543 })
    material.map = new THREE.Texture()
    const colored = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), material, 2)
    colored.setColorAt(0, new THREE.Color(0.7, 0.8, 0.9))
    colored.setColorAt(1, new THREE.Color(0.8, 0.7, 0.6))
    root.add(colored)
    for(let i = 0; i < 2; i++) {
        const detail = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.2, 0.2), material)
        detail.name = 'small-static-detail'; detail.position.x = i
        root.add(detail)
    }
    optimize(root, part => part.name === 'small-static-detail')
    const batch = root.children.find(part => part.isInstancedMesh && part !== colored)
    assert.ok(batch)
    assert.notEqual(batch.material, colored.material,
        'r130 material fast-path checks instancing but not instancingColor; a shared colored shader reads a null attribute')
    assert.equal(colored.material, material)
    assert.equal(batch.material.map, material.map, 'isolation does not download or duplicate textures')
    assert.ok(batch.material.color.equals(material.color))
    assert.equal(batch.material.roughness, material.roughness)
    assert.equal(batch.instanceColor, null, 'no artificial vertex tint is introduced')
})
