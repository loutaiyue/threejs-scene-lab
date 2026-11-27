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
        require: (name) => Object.hasOwn(imports, name) ? imports[name] : require(name), ...globals
    }, { filename })
    return module.exports
}

const context = new Proxy({}, {
    get: (object, key) => object[key] || (key === 'measureText' ? () => ({ width: 12 }) :
        key === 'createLinearGradient' || key === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {})
})
const document = { createElement: () => ({ width: 0, height: 0, getContext: () => context }) }
const Architecture = load('WinterGarden/Architecture.js', {}, { document }).default
const utilities = load('../../node_modules/three/examples/jsm/utils/BufferGeometryUtils.js')
const Plants = load('WinterGarden/Plants.js', { 'three/examples/jsm/utils/BufferGeometryUtils.js': utilities }).default
const Landscape = load('WinterGarden/Landscape.js').default
const Snowfall = load('WinterGarden/Snowfall.js').default
const disposeGroup = load('Shared/disposeGroup.js').default

function assertFiniteGeometry(group) {
    group.updateMatrixWorld(true)
    group.traverse((object) => {
        assert.ok(object.matrixWorld.elements.every(Number.isFinite), object.name)
        if(object.geometry) assert.ok([...object.geometry.getAttribute('position').array].every(Number.isFinite), object.name)
    })
}

test('roof vent lifts out of its glazing plane, reverses without overshooting and remains pickable', () => {
    const building = new Architecture()
    assertFiniteGeometry(building.group)
    const moving = building.hitTargets.vent.find((mesh) => mesh.name === 'vent-amber-brass-pull')
    assert.ok(moving)
    const closed = moving.getWorldPosition(new THREE.Vector3())
    building.setVent(true)
    building.update(1 / 60)
    const mid = moving.getWorldPosition(new THREE.Vector3())
    assert.ok(mid.y > closed.y)
    building.update(0, true)
    const open = moving.getWorldPosition(new THREE.Vector3())
    assert.ok(open.y - closed.y > 0.9)
    assert.ok(mid.y < open.y)
    building.setVent(false)
    building.update(NaN)
    assert.ok(moving.getWorldPosition(new THREE.Vector3()).distanceTo(open) < 1e-9)
    building.update(0, true)
    assert.ok(moving.getWorldPosition(new THREE.Vector3()).distanceTo(closed) < 1e-9)
    const cameraPosition = new THREE.Vector3().setFromSpherical(new THREE.Spherical(25.2, 1.17, -0.68)).add(new THREE.Vector3(0, 0.75, 0.3))
    const ray = new THREE.Raycaster(cameraPosition, closed.clone().sub(cameraPosition).normalize())
    assert.ok(ray.intersectObjects(building.hitTargets.vent, true).length)
    assert.ok(building.anchors.vent.toArray().every(Number.isFinite))
})

test('watering can returns to its bench, wets the tray and supports repeat or reduced-motion pours', () => {
    const plants = new Plants()
    assertFiniteGeometry(plants.group)
    const can = plants._can.position.clone()
    const dry = plants._wetSoil.color.clone()
    assert.equal(plants.startWatering(), true)
    assert.equal(plants.startWatering(), false)
    plants.update(0.78)
    assert.ok(plants._can.position.y > can.y)
    assert.ok(plants._drops.count > 0)
    const waterTime = plants._elapsed
    plants.setLamp(false)
    assert.equal(plants.watering, true)
    assert.equal(plants._elapsed, waterTime)
    assert.ok(plants._lampMaterials.every((material) => material.emissiveIntensity === 0))
    plants.update(2)
    assert.equal(plants.watering, false)
    assert.ok(plants._can.position.distanceTo(can) < 1e-9)
    assert.equal(plants._drops.visible, false)
    assert.notEqual(plants._wetSoil.color.getHex(), dry.getHex())
    assert.equal(plants.startWatering(), true)
    plants.update(0, true)
    assert.equal(plants.watering, false)
    assert.ok(plants._can.position.distanceTo(can) < 1e-9)
    assert.ok(plants.lightPositions.length === 2)
    assert.ok(plants.hitTargets.water.length > 0 && plants.hitTargets.lamp.length > 0)
    assertFiniteGeometry(plants.group)
})

test('snowy landscape is repeatable and snowfall holds its time and updates pixel ratio correctly', () => {
    const landscape = new Landscape()
    const other = new Landscape()
    assertFiniteGeometry(landscape.group)
    const pine = landscape.group.getObjectByName('pine-boughs')
    assert.deepEqual(pine.instanceMatrix.array, other.group.getObjectByName('pine-boughs').instanceMatrix.array)
    const snow = new Snowfall(2)
    const sameSnow = new Snowfall(1)
    assertFiniteGeometry(snow.group)
    assert.deepEqual(snow.group.geometry.getAttribute('position').array, sameSnow.group.geometry.getAttribute('position').array)
    snow.update(0.5, false)
    assert.equal(snow.material.uniforms.uTime.value, 0.5)
    snow.update(10, true)
    assert.equal(snow.material.uniforms.uTime.value, 0.5)
    assert.equal(snow.material.uniforms.uOpacity.value, 0.42)
    snow.resize(1.5)
    assert.equal(snow.material.uniforms.uPixelRatio.value, 1.5)
})

test('cleanup releases instanced GPU buffers, geometry, materials and textures exactly once', () => {
    const root = new THREE.Group()
    const building = new Architecture()
    const plants = new Plants()
    root.add(building.group, plants.group, new Landscape().group, new Snowfall(1).group)
    const counts = new Map()
    root.traverse((object) => {
        const resources = [object.isInstancedMesh ? object : null, object.geometry,
            ...(Array.isArray(object.material) ? object.material : [object.material])].filter(Boolean)
        if(object.material && !Array.isArray(object.material))
            for(const value of Object.values(object.material)) if(value?.isTexture) resources.push(value)
        for(const resource of resources) {
            if(counts.has(resource)) continue
            counts.set(resource, 0)
            resource.addEventListener('dispose', () => counts.set(resource, counts.get(resource) + 1))
        }
    })
    disposeGroup(root)
    assert.ok(counts.size > 25)
    for(const [resource, count] of counts) assert.equal(count, 1, resource.name || resource.type || resource.uuid)
})

test('greenhouse registry stays asset-free and preserves scene URL context alongside other scenes', () => {
    const registry = load('scenes.js', {
        './Observatory/Observatory.js': class {}, './RecordStore/RecordStore.js': class {},
        './TidePost/TidePost.js': class {}, './WinterGarden/WinterGarden.js': class {},
        './MapleStation/MapleStation.js': class {},
        './ClockworkShop/ClockworkShop.js': class {}
    })
    assert.equal(registry.scenes.greenhouse.options, registry.winterGardenScene)
    assert.equal(registry.winterGardenScene.assetGroups.length, 0)
    const switcher = load('Shared/SceneSwitcher.js', { './scene-switcher.css': {} })
    assert.equal(switcher.sceneUrl('greenhouse', 'http://localhost:8080/sub/?theme=warm&scene=tide#debug'), '/sub/?theme=warm&scene=greenhouse#debug')
    assert.equal(switcher.sceneUrl('room', 'http://localhost:8080/sub/?scene=greenhouse&theme=warm#debug'), '/sub/?theme=warm#debug')
})
