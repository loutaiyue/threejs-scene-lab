const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

const shopRoot = path.resolve(__dirname, '../src/Experience/ClockworkShop')

// The only seam is the parent's not-yet-created Craft helper. Every object,
// matrix, geometry, bounding box and the Clock implementation itself is real.
function craftFallback() {
    function mesh(parent, name, geometry, material, position) {
        const result = new THREE.Mesh(geometry, material)
        result.name = name
        if(position) result.position.fromArray(position)
        parent.add(result)
        return result
    }
    return {
        box: (p, n, dimensions, xyz, m) => mesh(p, n, new THREE.BoxGeometry(...dimensions), m, xyz),
        rod(p, n, a, b, radius, m) {
            const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b)
            const result = mesh(p, n, new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 10), m)
            result.position.copy(start).add(end).multiplyScalar(0.5)
            result.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), end.sub(start).normalize())
            return result
        },
        tube: (p, n, points, radius, m, closed = false) => mesh(p, n,
            new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(a => new THREE.Vector3(...a)), closed), 32, radius, 7, closed), m),
        lathe: (p, n, profile, xyz, m, segments = 32) => mesh(p, n,
            new THREE.LatheGeometry(profile.map(a => new THREE.Vector2(...a)), segments), m, xyz),
        gear(p, n, radius, depth, teeth, m, xyz) {
            const shape = new THREE.Shape()
            for(let i = 0; i < teeth * 4; i++) {
                const angle = i / (teeth * 4) * Math.PI * 2
                const r = radius * (i % 4 < 2 ? 1 : 0.86)
                if(i === 0) shape.moveTo(Math.cos(angle) * r, Math.sin(angle) * r)
                else shape.lineTo(Math.cos(angle) * r, Math.sin(angle) * r)
            }
            shape.closePath()
            const hole = new THREE.Path()
            hole.absarc(0, 0, radius * 0.25, 0, Math.PI * 2, true)
            shape.holes.push(hole)
            return mesh(p, n, new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), m, xyz)
        }
    }
}

function loadClock(globals = {}) {
    const cache = new Map()
    function load(filename) {
        filename = path.resolve(filename)
        assert.ok(filename.startsWith(shopRoot + path.sep), 'loader stays inside ClockworkShop')
        if(cache.has(filename)) return cache.get(filename).exports
        const code = transformFileSync(filename, {
            babelrc: false, configFile: false,
            presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
        }).code
        const module = { exports: {} }
        cache.set(filename, module)
        vm.runInNewContext(code, {
            module, exports: module.exports, console, ...globals,
            require(id) {
                if(id === 'three') return THREE
                assert.ok(id.startsWith('.'), `unexpected external dependency: ${id}`)
                const target = path.resolve(path.dirname(filename), id.endsWith('.js') ? id : id + '.js')
                if(target === path.join(shopRoot, 'Craft.js') && !fs.existsSync(target)) return craftFallback()
                return load(target)
            }
        }, { filename })
        return module.exports
    }
    return load(path.join(shopRoot, 'Clock.js')).default
}

function materials() {
    const colors = { wood: 0x5d3526, woodDark: 0x2c1815, woodLight: 0x8a5838,
        brass: 0xb5954c, brassDark: 0x68512b, steel: 0x858e91, ivory: 0xe8ddbe,
        ink: 0x221b17, green: 0x365b4d, felt: 0x273c32, glass: 0xc2d3c5,
        light: 0xffd69b, paper: 0xcbbd91, leather: 0x563826 }
    return Object.fromEntries(Object.entries(colors).map(([name, color]) => [name,
        new THREE.MeshStandardMaterial({ name, color, metalness: /brass|steel/.test(name) ? 0.75 : 0,
            roughness: name === 'glass' ? 0.12 : 0.45,
            transparent: name === 'glass', opacity: name === 'glass' ? 0.12 : 1 })]))
}

function createClock(globals) {
    const palette = materials()
    const snapshots = Object.fromEntries(Object.entries(palette).map(([name, m]) => [name, JSON.stringify(m.toJSON())]))
    const Clock = loadClock(globals)
    const clock = new Clock(palette)
    return { Clock, clock, palette, snapshots }
}

function allObjects(root) {
    const result = []
    root.traverse(object => result.push(object))
    return result
}

function finiteScene(root) {
    root.updateMatrixWorld(true)
    root.traverse(object => {
        assert.ok(object.matrixWorld.elements.every(Number.isFinite), `${object.name}: finite matrix`)
        const positions = object.geometry?.getAttribute('position')
        if(positions) assert.ok(Array.from(positions.array).every(Number.isFinite), `${object.name}: finite vertices`)
        if(object.isInstancedMesh) assert.ok(Array.from(object.instanceMatrix.array).every(Number.isFinite), `${object.name}: finite instances`)
    })
}

test('heritage clock is a floor-origin, sculpted furniture object with real apertures and a finished right side', () => {
    const { clock, palette, snapshots } = createClock()
    assert.equal(clock.group.name, 'heritage-pendulum-clock')
    assert.ok(clock.group instanceof THREE.Group)
    assert.ok(clock.pendulum instanceof THREE.Group)
    assert.equal(clock.running, true)
    assert.equal(clock.elapsed, 0)
    assert.deepEqual(clock.anchor.toArray(), [0, 2.6, 0.43])
    assert.equal(typeof clock.update, 'function')
    assert.equal(typeof clock.toggleRunning, 'function')
    const objects = allObjects(clock.group)
    assert.equal(objects.filter(o => o.isLight || o.isCamera).length, 0)
    assert.equal(objects.filter(o => o.geometry?.type === 'SphereGeometry').length, 0, 'no ball-stack detailing')
    assert.ok(objects.filter(o => o.geometry?.type === 'ExtrudeGeometry').length >= 24, 'custom extruded joinery')
    assert.ok(objects.filter(o => o.geometry?.type === 'LatheGeometry').length >= 16, 'turned feet, capitals and finials')
    assert.ok(objects.filter(o => o.geometry?.type === 'TubeGeometry').length >= 15, 'curved inlays and filigree')
    const rim = clock.group.getObjectByName('dial-bezel-outer')
    assert.ok(rim?.isMesh)
    assert.ok(rim.geometry.parameters.options.depth >= 0.025, 'bezel has tangible axial thickness')
    assert.ok(rim.geometry.parameters.shapes.holes.length, 'bezel is annular, not a solid disk')
    for(const name of ['swan-neck-pediment-left', 'swan-neck-pediment-right', 'right-trunk-recessed-panel',
        'right-hood-access-panel', 'pendulum-window-glass', 'pendulum-bob', 'roman-XII',
        'hour-hand', 'minute-hand', 'second-hand', 'left-weight', 'right-weight', 'left-weight-chain', 'right-weight-chain']) {
        assert.ok(clock.group.getObjectByName(name), `${name} exists without document/canvas`)
    }
    const ticks = objects.find(o => o.isInstancedMesh && o.userData.partNames?.includes('minute-tick-59'))
    assert.ok(ticks, 'the last physical minute index survives batching without document/canvas')
    const lastTick = new THREE.Matrix4()
    ticks.getMatrixAt(ticks.userData.partNames.indexOf('minute-tick-59'), lastTick)
    assert.ok(Math.abs(lastTick.elements[12] - Math.sin(Math.PI * 2 * 59 / 60) * 0.407) < 1e-6)
    assert.ok(Math.abs(lastTick.elements[13] - (2.865 + Math.cos(Math.PI * 2 * 59 / 60) * 0.407)) < 1e-6)
    assert.ok(objects.filter(o => o.isMesh && o.material?.transparent).every(o => !o.castShadow),
        'transparent clock glazing must not cast an opaque shadow over its mechanism')
    assert.ok(clock.gears.length >= 4)
    assert.ok(clock.gears.every(o => o instanceof THREE.Object3D && clock.group.getObjectById(o.id)))
    assert.ok(clock.hitTargets.length >= 3)
    assert.ok(clock.hitTargets.every(o => o.isMesh && clock.group.getObjectById(o.id)))
    // r130 Box3.setFromObject ignores instance matrices; measure the actual parts.
    const bounds = new THREE.Box3(), instance = new THREE.Matrix4(), world = new THREE.Matrix4()
    clock.group.updateMatrixWorld(true)
    clock.group.traverse(object => {
        if(!object.geometry) return
        object.geometry.computeBoundingBox()
        for(let i = 0; i < (object.isInstancedMesh ? object.count : 1); i++) {
            if(object.isInstancedMesh) { object.getMatrixAt(i, instance); world.multiplyMatrices(object.matrixWorld, instance) }
            else world.copy(object.matrixWorld)
            bounds.union(object.geometry.boundingBox.clone().applyMatrix4(world))
        }
    })
    const size = bounds.getSize(new THREE.Vector3())
    assert.ok(Math.abs(bounds.min.y) <= 0.012, `feet rest at zero: ${bounds.min.y}`)
    assert.ok(size.x >= 1.3 && size.x <= 1.55, `width ${size.x}`)
    assert.ok(size.y >= 3.6 && size.y <= 3.85, `height ${size.y}`)
    assert.ok(size.z >= 0.5 && size.z <= 0.79, `depth ${size.z}`)
    for(const [name, m] of Object.entries(palette)) assert.equal(JSON.stringify(m.toJSON()), snapshots[name], `${name} is not mutated`)
    finiteScene(clock.group)
})

test('clock mechanism advances its real hands, pendulum and geared wheels only while running', () => {
    const { clock } = createClock()
    const initial = [clock.hourHand.rotation.z, clock.minuteHand.rotation.z, clock.secondHand.rotation.z]
    clock.update(0.04)
    assert.equal(clock.elapsed, 0.04)
    assert.notEqual(clock.pendulum.rotation.z, 0, 'the physical bob must swing, not only a status label')
    for(const [index, hand] of [clock.hourHand, clock.minuteHand, clock.secondHand].entries())
        assert.notEqual(hand.rotation.z, initial[index])
    assert.ok(clock.gears.every(wheel => Math.sign(wheel.rotation.z) === Math.sign(wheel.userData.angularSpeed)))
    const pose = () => [clock.elapsed, clock.pendulum.rotation.z, clock.hourHand.rotation.z,
        clock.minuteHand.rotation.z, clock.secondHand.rotation.z, ...clock.gears.map(wheel => wheel.rotation.z)]
    const running = pose()
    assert.equal(clock.toggleRunning(), false)
    clock.update(0.04)
    assert.deepEqual(pose(), running, 'pausing freezes the complete mechanism at its current pose')
    assert.equal(clock.toggleRunning(), true)
    clock.update(0.04, true)
    for(const value of [NaN, Infinity, -Infinity, -1, 0, undefined, '0.04']) clock.update(value)
    assert.deepEqual(pose(), running, 'reduced motion and invalid time never advance any mechanism')
    clock.update(10)
    assert.ok(Math.abs(clock.elapsed - 0.1) < 1e-12, 'large deltas are clamped to 60ms')
    assert.notDeepEqual(pose(), running, 'resume continues from the frozen phase')
    finiteScene(clock.group)
})
