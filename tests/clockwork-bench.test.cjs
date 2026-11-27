const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

// Geometry, static compilation, math, raycasting and materials all use real r130.
function loadShopModule(name, globals = {}) {
    const directory = path.join(__dirname, '../src/Experience/ClockworkShop')
    const cache = new Map()
    function load(filename) {
        filename = path.resolve(filename)
        assert.ok(filename.startsWith(directory + path.sep), 'loader stays inside the shop')
        if(cache.has(filename)) return cache.get(filename)
        const { code } = transformFileSync(filename, {
            babelrc: false, configFile: false,
            presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
        })
        const module = { exports: {} }
        vm.runInNewContext(code, {
            module, exports: module.exports,
            require(id) {
                if(id === 'three') return THREE
                assert.ok(id.startsWith('.'), `Unexpected dependency: ${id}`)
                return load(path.resolve(path.dirname(filename), id))
            },
            ...globals
        }, { filename })
        cache.set(filename, module.exports)
        return module.exports
    }
    return load(path.join(directory, name + '.js'))
}

function loadWorkbench(globals) { return loadShopModule('Workbench', globals).default }
function loadShopMaterials(globals) { return loadShopModule('Materials', globals).default() }

function materials() {
    const colors = {
        wood: 0x69402a, woodDark: 0x302019, woodLight: 0x9a6841,
        brass: 0xb89550, brassDark: 0x695130, steel: 0x99a6a9,
        ivory: 0xe2d7b6, ink: 0x18272b, green: 0x1c463d,
        felt: 0x294b43, glass: 0xc4ddd7, light: 0xffdca2,
        paper: 0xc9bd9b, leather: 0x58382b
    }
    return Object.fromEntries(Object.entries(colors).map(([key, color]) => [key,
        new THREE.MeshStandardMaterial({ color, roughness: 0.62,
            metalness: ['brass', 'brassDark', 'steel'].includes(key) ? 0.65 : 0,
            transparent: key === 'glass', opacity: key === 'glass' ? 0.28 : 1 })]))
}

function fixture(globals) {
    const shared = materials()
    const Bench = loadWorkbench(globals)
    return { bench: new Bench(shared), shared }
}

function bounds(object) {
    object.updateWorldMatrix(true, true)
    return new THREE.Box3().setFromObject(object)
}

function assertFinite(root) {
    root.updateMatrixWorld(true)
    root.traverse((object) => {
        assert.ok(object.matrixWorld.elements.every(Number.isFinite), object.name)
        const positions = object.geometry?.getAttribute('position')
        if(positions) assert.ok(positions.array.every(Number.isFinite), `${object.name}: finite vertices`)
    })
}

test('walnut carcass has a chamfered 1.2m top, paneled drawers, curved hardware and supported knee space', () => {
    const { bench } = fixture()
    assert.equal(bench.group.name, 'watchmakers-workbench')
    assert.deepEqual(bench.group.position.toArray(), [0, 0, 0], 'parent owns the placement offset')
    const top = bounds(bench.group.getObjectByName('walnut-worktop'))
    assert.ok(Math.abs(top.max.y - 1.2) < 1e-5)
    assert.ok(Math.abs(top.max.x - 2.05) < 1e-5 && Math.abs(top.min.x + 2.05) < 1e-5)
    assert.ok(Math.abs(top.max.z - 0.78) < 1e-5 && Math.abs(top.min.z + 0.78) < 1e-5)
    assert.equal(bench.group.getObjectByName('walnut-worktop').geometry.type, 'ExtrudeGeometry')
    for(const side of ['left', 'right']) {
        for(let row = 0; row < 3; row++) {
            const drawer = bench.group.getObjectByName(`${side}-drawer-${row}`)
            assert.ok(drawer?.getObjectByName('raised-panel'))
            assert.ok(drawer.getObjectByName('brass-label-frame'))
            assert.equal(drawer.getObjectByName('bow-pull').geometry.type, 'TubeGeometry')
        }
        assert.ok(bench.group.getObjectByName(`${side}-tool-hooks`))
    }
    for(const name of ['rear-stretcher', 'left-foot-rail', 'right-foot-rail']) assert.ok(bench.group.getObjectByName(name))
    const ray = new THREE.Raycaster(new THREE.Vector3(0, 0.6, 2), new THREE.Vector3(0, 0, -1), 0, 1.65)
    bench.group.updateMatrixWorld(true)
    assert.equal(ray.intersectObject(bench.group, true).length, 0, 'front center stays clear for stool and knees')
    assertFinite(bench.group)
})

test('large open pocket movement has pickable toothed wheels, an open lid, jeweled screws and a real crown', () => {
    const { bench } = fixture()
    const watch = bench.watchRoot
    assert.ok(watch?.isGroup)
    assert.ok(bench.hitTargets.watch.includes(watch))
    assert.ok(bench.watchGears.length >= 4)
    for(const gear of bench.watchGears) {
        assert.ok(gear.isMesh && gear.geometry.type === 'ExtrudeGeometry', gear.name)
        assert.ok(gear.geometry.parameters.shapes.holes.length >= 3, 'spokes are cut through, not painted on')
        assert.ok(watch.getObjectById(gear.id))
    }
    assert.ok(watch.getObjectByName('case-bezel'))
    assert.ok(watch.getObjectByName('blued-screw-0'))
    assert.ok(watch.getObjectByName('balance-wheel'))
    assert.ok(watch.getObjectByName('open-hunter-lid'))
    assert.ok(bench.windingKnob?.isObject3D)
    assert.equal(bench.windingKnob.getObjectByName('crown-body')?.geometry.type, 'LatheGeometry')
    watch.updateWorldMatrix(true, true)
    const crownTarget = bench.windingKnob.getWorldPosition(new THREE.Vector3())
    const viewDirection = new THREE.Vector3().setFromSpherical(new THREE.Spherical(1, 0.72, 0.42))
    const crownHit = new THREE.Raycaster(crownTarget.clone().addScaledVector(viewDirection, 4), viewDirection.negate())
        .intersectObject(watch, true)[0]
    assert.ok(crownHit && bench.windingKnob.getObjectById(crownHit.object.id), 'visible crown is not hidden behind the case from the watch view')
    const caseSize = bounds(watch.getObjectByName('case-bezel')).getSize(new THREE.Vector3())
    assert.ok(caseSize.x >= 0.65, `watch diameter ${caseSize.x}`)
    assert.deepEqual(bench.anchors.watch.toArray(), [0.6, 1.4, 0])
    bench.group.updateMatrixWorld(true)
    const origin = new THREE.Vector3(0.6, 3, 2)
    const target = watch.getWorldPosition(new THREE.Vector3())
    const hits = new THREE.Raycaster(origin, target.sub(origin).normalize()).intersectObjects(bench.hitTargets.watch, true)
    assert.ok(hits.length > 0, 'hit targets are visible geometry, not a proxy box')
    assertFinite(bench.group)
})

test('winding rejects overlap, moves real gears and crown, completes once and can restart', () => {
    const { bench } = fixture()
    assert.equal(bench.windWatch(), true)
    const gear = bench.watchGears[0]
    const gearBefore = gear.rotation.z
    const crownBefore = bench.windingKnob.quaternion.clone()
    bench.update(0.05)
    assert.notEqual(gear.rotation.z, gearBefore)
    assert.ok(crownBefore.angleTo(bench.windingKnob.quaternion) > 0.01)
    assert.equal(bench.windWatch(), false)
    // The second request must not restart the elapsed time.
    for(let i = 0; i < 38; i++) bench.update(0.05)
    assert.equal(bench.winding, true)
    assert.equal(bench.repairs, 0)
    bench.update(0.05)
    assert.equal(bench.winding, false)
    assert.equal(bench.repairs, 1)
    for(let i = 0; i < 100; i++) bench.update(0.06)
    assert.equal(bench.repairs, 1)
    assert.equal(bench.windWatch(), true)
    for(let i = 0; i < 40; i++) bench.update(0.05)
    assert.equal(bench.repairs, 2)
})

test('invalid time is ignored, oversized deltas are clamped and reduced motion finishes once', () => {
    const { bench } = fixture()
    bench.windWatch()
    const before = bench.watchGears.map((gear) => gear.rotation.z)
    for(const invalid of [NaN, Infinity, -Infinity, -0.1, undefined, null, '1', {}, []]) bench.update(invalid, true)
    assert.equal(bench.repairs, 0)
    assert.equal(bench.winding, true)
    assert.deepEqual(bench.watchGears.map((gear) => gear.rotation.z), before)
    bench.update(10000)
    assert.equal(bench.winding, true, 'a suspended frame cannot finish the repair')
    assert.notEqual(bench.watchGears[0].rotation.z, before[0])
    bench.update(0, true)
    assert.equal(bench.winding, false)
    assert.equal(bench.repairs, 1)
    bench.update(0.01, true)
    assert.equal(bench.repairs, 1)
    bench.windWatch()
    bench.update(0, true)
    assert.equal(bench.repairs, 2)
})

test('articulated enamel lamp aims at the movement and switches only its own real light and liner', () => {
    const shared = materials()
    const before = Object.fromEntries(Object.entries(shared).map(([key, material]) => [key, JSON.stringify(material.toJSON())]))
    const Bench = loadWorkbench()
    const bench = new Bench(shared)
    const otherLight = new THREE.PointLight(0x97b9df, 0.7)
    bench.group.add(otherLight)
    assert.ok(bench.lampRoot?.isGroup)
    assert.ok(bench.hitTargets.lamp.includes(bench.lampRoot))
    assert.ok(bench.lightSource?.isLight)
    assert.equal(bench.lightSource.castShadow, false)
    assert.ok(bench.lampGlow?.isMesh)
    assert.ok(!Object.values(shared).includes(bench.lampGlow.material), 'emissive liner is independently owned')
    assert.ok(bench.lampGlow.material.emissiveIntensity > 0)
    for(const name of ['enamel-base', 'lower-double-arm', 'upper-double-arm', 'elbow-pivot', 'bent-enamel-shade', 'cloth-braided-cable'])
        assert.ok(bench.lampRoot.getObjectByName(name), name)
    const head = bench.lampRoot.getObjectByName('lamp-head')
    bench.group.updateMatrixWorld(true)
    assert.ok(head.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(-0.85, 2.25, -0.1)) < 1e-6)
    const target = bench.lightSource.target.getWorldPosition(new THREE.Vector3())
    assert.ok(target.distanceTo(bench.watchRoot.getWorldPosition(new THREE.Vector3())) < 0.15)
    assert.deepEqual(bench.anchors.lamp.toArray(), [-0.85, 2.15, -0.1])
    const shop = new THREE.Group()
    shop.position.set(2, 0.3, -1)
    shop.rotation.y = 0.4
    bench.group.position.set(0.05, 0, 0.05) // ClockworkShop owns this placement.
    shop.add(bench.group)
    shop.updateMatrixWorld(true)
    const movementPosition = bench.watchRoot.getWorldPosition(new THREE.Vector3())
    const lightTarget = bench.lightSource.target.getWorldPosition(new THREE.Vector3())
    assert.ok(lightTarget.distanceTo(movementPosition) < 1e-6, 'attached target follows the parent placement')
    const shadeMouth = head.localToWorld(new THREE.Vector3(0, -0.12, 0))
    assert.ok(bench.lightSource.getWorldPosition(new THREE.Vector3()).distanceTo(shadeMouth) < 1e-6, 'light source is at the shade mouth, not the scene origin')
    const lightDirection = lightTarget.sub(bench.lightSource.getWorldPosition(new THREE.Vector3())).normalize()
    const shadeDirection = new THREE.Vector3(0, -1, 0).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion()))
    assert.ok(lightDirection.dot(shadeDirection) > 1 - 1e-6, 'spotlight stays aligned with the visible shade')
    bench.windWatch()
    assert.equal(bench.setLamp(false), false)
    assert.equal(bench.lampOn, false)
    assert.equal(bench.lightSource.visible, false)
    assert.equal(bench.lampGlow.visible, false)
    assert.equal(bench.lampGlow.material.emissiveIntensity, 0)
    assert.equal(bench.repairs, 0)
    assert.equal(bench.winding, true)
    assert.equal(otherLight.visible, true)
    assert.equal(otherLight.intensity, 0.7)
    assert.equal(bench.setLamp(true), true)
    assert.equal(bench.lightSource.visible, true)
    assert.equal(bench.lampGlow.visible, true)
    assert.ok(bench.lampGlow.material.emissiveIntensity > 0)
    assert.equal(bench.repairs, 0)
    bench.update(0, true)
    assert.equal(bench.repairs, 1)
    for(const [key, material] of Object.entries(shared)) assert.equal(JSON.stringify(material.toJSON()), before[key], key)
    assertFinite(bench.group)
})

test('lamp accepts the MeshBasicMaterial light palette supplied by ClockworkShop without mutating it', () => {
    const shared = materials()
    shared.light = new THREE.MeshBasicMaterial({ color: 0xffd58b })
    const before = JSON.stringify(shared.light.toJSON())
    const Bench = loadWorkbench()
    const bench = new Bench(shared)
    assert.ok(bench.lampGlow.material.isMeshStandardMaterial, 'the shade owns an emissive-capable liner')
    assert.ok(bench.lampGlow.material.emissiveIntensity > 0)
    assert.equal(bench.setLamp(false), false)
    assert.equal(bench.lightSource.visible, false)
    assert.equal(bench.setLamp(true), true)
    assert.equal(bench.lightSource.visible, true)
    assert.equal(JSON.stringify(shared.light.toJSON()), before, 'the shared basic material is untouched')
})

test('real canvas-textured shop palette constructs the workbench and switches its lamp without missing material fields', () => {
    const canvases = []
    let drawingCalls = 0
    // Only the 2D drawing surface is a test double. Craft, Materials, CanvasTexture,
    // MeshBasicMaterial and the Workbench constructor are the actual production code.
    const context = Object.fromEntries(['fillRect', 'beginPath', 'moveTo', 'lineTo', 'bezierCurveTo',
        'stroke', 'ellipse', 'arc', 'fillText', 'strokeRect', 'closePath', 'fill']
        .map((name) => [name, () => { drawingCalls++ }]))
    const document = {
        createElement(tag) {
            assert.equal(tag, 'canvas')
            const canvas = { width: 0, height: 0, getContext(type) { assert.equal(type, '2d'); return context } }
            canvases.push(canvas)
            return canvas
        }
    }
    const shared = loadShopMaterials({ document })
    assert.equal(canvases.length, 4, 'the real wood, plaster, plan and rug draw branches ran')
    assert.ok(drawingCalls > 1000)
    for(const key of ['wood', 'wall', 'paper', 'rug']) assert.ok(shared[key].map instanceof THREE.CanvasTexture, key)
    assert.equal(shared.light.isMeshBasicMaterial, true)
    assert.equal(shared.light.emissive, undefined, 'do not add a fake emissive field to hide the production crash')
    const originalLight = JSON.stringify(shared.light.toJSON())
    const Bench = loadWorkbench({ document })
    const bench = new Bench(shared)
    assert.equal(bench.group.getObjectByName('repair-drawing-sheet')?.material, shared.paper)
    assert.equal(bench.lampGlow.material.isMeshStandardMaterial, true)
    assert.notEqual(bench.lampGlow.material, shared.light)
    assert.equal(bench.setLamp(false), false)
    assert.equal(bench.lightSource.visible, false)
    assert.equal(bench.setLamp(true), true)
    assert.equal(bench.lightSource.visible, true)
    assert.equal(JSON.stringify(shared.light.toJSON()), originalLight)
    assert.equal(canvases.length, 4, 'Workbench reuses the shared maps and does not require another canvas')
    assertFinite(bench.group)
})

test('handled magnifier has a curved transparent lens, an open metal bezel and a turned handle resting above its pad', () => {
    const { bench, shared } = fixture()
    const magnifier = bench.group.getObjectByName('handled-magnifier')
    assert.ok(magnifier?.isGroup, 'the magnifier is a real assembled tool')
    const lens = magnifier.getObjectByName('optical-lens')
    const bezel = magnifier.getObjectByName('magnifier-brass-bezel')
    const handle = magnifier.getObjectByName('turned-walnut-handle')
    assert.equal(lens?.geometry.type, 'LatheGeometry', 'the lens has a convex cross-section, not a painted disk')
    assert.equal(bezel?.geometry.type, 'TorusGeometry', 'the bezel leaves a real optical aperture')
    assert.equal(handle?.geometry.type, 'LatheGeometry')
    assert.equal(handle.material, shared.woodDark)
    assert.equal(lens.material.transparent, true)
    assert.ok(lens.material.opacity > 0 && lens.material.opacity < 0.7)
    const glass = bounds(lens)
    const size = glass.getSize(new THREE.Vector3())
    assert.ok(size.x > 0.2 && size.y < 0.04, 'a thin, bench-scale lens lies flat on the work surface')
    const pad = bounds(bench.group.getObjectByName('small-leather-pad'))
    const tool = bounds(magnifier)
    assert.ok(tool.min.x >= pad.min.x && tool.max.x <= pad.max.x)
    assert.ok(tool.min.z >= pad.min.z && tool.max.z <= pad.max.z)
    assert.ok(tool.min.y >= pad.max.y - 0.002 && tool.min.y < pad.max.y + 0.02, 'the handle rests on, not through or above, the pad')
    const center = lens.getWorldPosition(new THREE.Vector3())
    const ray = new THREE.Raycaster(center.clone().add(new THREE.Vector3(0, 1, 0)), new THREE.Vector3(0, -1, 0))
    assert.ok(ray.intersectObject(lens).length > 0, 'the optical aperture contains real glass geometry')
    assert.equal(ray.intersectObject(bezel).length, 0, 'the metal rim does not fill the lens opening')
})

// Accessories have dedicated work zones rather than overlapping random props.
test('precision tools, graduated plans, glass, oils and parts occupy separated work zones without a canvas', () => {
    const { bench, shared } = fixture()
    for(const name of ['handled-magnifier', 'optical-lens', 'watchmakers-eye-loupe', 'steel-tweezers',
        'drilled-screwdriver-rack', 'gear-parts-tray', 'disassembled-parts', 'brass-oil-cup',
        'glass-medicine-bottle', 'repair-drawing-sheet', 'small-leather-pad', 'folded-cloth-corner'])
        assert.ok(bench.group.getObjectByName(name), name)
    const sheet = bench.group.getObjectByName('repair-drawing-sheet')
    assert.ok(sheet.material === shared.paper, 'paper material is the safe browserless fallback')
    const graduations = []
    bench.group.traverse((object) => { if(object.name.startsWith('ruler-tick-')) graduations.push(object) })
    assert.ok(graduations.length >= 20)
    const rack = bench.group.getObjectByName('drilled-screwdriver-rack')
    assert.ok(rack.geometry.parameters.shapes.holes.length >= 5)
    const tips = new Set()
    bench.group.traverse((object) => { if(object.userData.driverTip) tips.add(object.userData.driverTip) })
    assert.ok(tips.size >= 3, 'flat, cross and needle tools have different actual tip geometry')
    const lens = bench.group.getObjectByName('optical-lens')
    assert.equal(lens.material.transparent, true)
    assert.ok(lens.material.opacity > 0 && lens.material.opacity < 0.7)
    assert.equal(bench.group.getObjectByName('brass-oil-cup').geometry.type, 'LatheGeometry')
    const zones = ['inclined-work-pad', 'drilled-screwdriver-rack', 'gear-parts-tray', 'small-leather-pad', 'repair-drawing']
    const boxes = zones.map((name) => bounds(bench.group.getObjectByName(name)))
    for(let i = 0; i < boxes.length; i++) for(let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j]
        const overlapX = Math.min(a.max.x, b.max.x) - Math.max(a.min.x, b.min.x)
        const overlapZ = Math.min(a.max.z, b.max.z) - Math.max(a.min.z, b.min.z)
        assert.ok(overlapX <= 0 || overlapZ <= 0, `${zones[i]} overlaps ${zones[j]}`)
    }
    assertFinite(bench.group)
})
