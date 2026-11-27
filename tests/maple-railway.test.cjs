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

const Railway = load('MapleStation/Railway.js', {}, { document }).default

function finiteVector(vector) {
    return vector.toArray().every(Number.isFinite)
}

test('railway samples close on the specified ellipse and return a unit forward tangent', () => {
    const railway = new Railway()
    const start = railway.sample(0)
    const finish = railway.sample(1)
    const expected = new THREE.Vector3(6.8 * Math.sin(-0.60), 0.14, 4.6 * Math.cos(-0.60))
    assert.ok(start.position.distanceTo(expected) < 1e-9)
    assert.ok(start.position.distanceTo(finish.position) < 1e-9)
    assert.ok(start.tangent.distanceTo(finish.tangent) < 1e-9)
    assert.equal(start.position.y, 0.14)
    assert.ok(finiteVector(start.position) && finiteVector(start.tangent))
    assert.ok(Math.abs(start.tangent.length() - 1) < 1e-9)
})

test('tram starts idle with pickable finite geometry and moves its doors, wheels and anchor on a trip', () => {
    const Tram = load('MapleStation/Tram.js', {}, { document }).default
    const railway = new Railway()
    const tram = new Tram(railway)
    assert.equal(tram.running, false)
    assert.equal(tram.tripCount, 0)
    assert.equal(tram.hitTarget, tram.group)
    assert.ok(tram.anchor instanceof THREE.Vector3)
    assertFiniteGroup(tram.group)

    const leftDoor = tram.group.getObjectByName('maple-tram-left-sliding-door')
    const wheel = tram.group.getObjectByName('maple-tram-wheel-front-left')
    assert.ok(leftDoor && wheel)
    const openDoor = leftDoor.position.clone()
    const wheelRotation = wheel.rotation.x
    const start = tram.group.position.clone()
    assert.equal(tram.depart(), true)
    assert.equal(tram.depart(), false)
    tram.update(0.3)
    assert.equal(tram.running, true)
    assert.ok(leftDoor.position.distanceTo(openDoor) > 1e-5)
    assert.ok(tram.group.position.distanceTo(start) < 1e-9)
    tram.update(1.2)
    assert.notEqual(wheel.rotation.x, wheelRotation)
    assert.ok(tram.group.position.distanceTo(start) > 1e-5)
    assert.ok(tram.anchor.distanceTo(new THREE.Vector3(tram.group.position.x, tram.group.position.y + 1.8, tram.group.position.z)) < 1e-9)
    tram.update(NaN)
    tram.update(-2)
    assertFiniteGroup(tram.group)
})

test('rails keep constant local-normal gauge with finite forward derivatives and a 0.14 contact plane', () => {
    const railway = new Railway()
    for(const progress of [-4.125, -1, -0.37, 0, 0.127, 0.25, 0.66, 0.999, 1, 13.2]) {
        const sample = railway.sample(progress)
        const numerical = railway.sample(progress + 1e-6).position.sub(railway.sample(progress - 1e-6).position).normalize()
        assert.ok(sample.tangent.dot(numerical) > 0.99999999)
        const outer = railway.railCurves.outer.getPoint(progress)
        const inner = railway.railCurves.inner.getPoint(progress)
        const offset = outer.clone().sub(inner)
        assert.ok(Math.abs(offset.length() - 0.92) < 1e-9)
        assert.ok(Math.abs(offset.dot(sample.tangent)) < 1e-9)
        assert.ok(outer.clone().add(inner).multiplyScalar(0.5).distanceTo(sample.position) < 1e-9)
        const railForward = railway.railCurves.outer.getPoint(progress + 1e-6).sub(railway.railCurves.outer.getPoint(progress - 1e-6)).normalize()
        assert.ok(railway.railCurves.outer.getTangent(progress).dot(railForward) > 0.99999999)
    }
    for(const invalid of [NaN, Infinity, -Infinity, undefined, null, '0.2']) {
        const sample = railway.sample(invalid)
        assert.ok(finiteVector(sample.position) && finiteVector(sample.tangent))
    }
    for(const curve of Object.values(railway.railCurves)) {
        assert.ok(curve.getPoint(0).distanceTo(curve.getPoint(1)) < 1e-9)
        for(const progress of [0, 0.125, 0.25, 0.5, 0.75]) {
            const position = curve.getPoint(progress)
            const ray = new THREE.Raycaster(position.clone().add(new THREE.Vector3(0, 1, 0)), new THREE.Vector3(0, -1, 0))
            const hits = ray.intersectObjects(railway.rails, true)
            assert.ok(hits.length > 0, 'FrontSide rail top must face upward')
            assert.ok(Math.abs(hits[0].point.y - 0.14) < 1e-6, 'wheel contact must be exactly y=0.14')
        }
    }
    assertFiniteGroup(railway.group)
    const sleepers = railway.group.getObjectByName('maple-station-instanced-sleepers')
    const matrix = new THREE.Matrix4()
    sleepers.getMatrixAt(0, matrix)
    assert.ok(Math.abs(new THREE.Vector3().setFromMatrixPosition(matrix).y - 0.015) < 1e-8)
    assert.ok(sleepers.isInstancedMesh && sleepers.count > 60)
})

test('all four rolling wheels stay supported by the actual rail heads throughout the loop', () => {
    const Tram = load('MapleStation/Tram.js', {}, { document }).default
    const railway = new Railway(), tram = new Tram(railway)
    const down = new THREE.Vector3(0, -1, 0)
    for(let step = 0; step <= 96; step++) {
        const progress = step / 96
        tram._pose(progress)
        for(const wheel of tram.wheels) {
            const center = wheel.getWorldPosition(new THREE.Vector3())
            const hits = new THREE.Raycaster(center.clone().add(new THREE.Vector3(0, 1, 0)), down)
                .intersectObjects(railway.rails, true)
            assert.ok(hits.length > 0, `${wheel.name} has no rail support at progress ${progress}`)
            assert.ok(Math.abs(hits[0].point.y - railway.railY) < 1e-6, 'support must be the rail head, not its foot')
            assert.ok(Math.abs(center.y - 0.22 - hits[0].point.y) < 1e-6, 'wheel bottom must meet the rail head')
        }
    }
})

test('a full trip closes before moving, eases, opens at the exact dock and is repeatable', () => {
    const Tram = load('MapleStation/Tram.js', {}, { document }).default
    const tram = new Tram(new Railway())
    const dock = tram.group.position.clone(), orientation = tram.group.quaternion.clone()
    const openDoors = tram._doors.map((door) => door.position.clone())
    tram.depart()
    tram.update(0.65)
    assert.equal(tram.doorOpenness, 0)
    assert.ok(tram.group.position.distanceTo(dock) < 1e-9)
    tram.update(0.1)
    const departureDistance = tram.group.position.distanceTo(dock)
    assert.ok(departureDistance > 0 && departureDistance < 0.002)
    tram.update(5.25)
    assert.ok(tram.group.position.distanceTo(dock) > 7)
    const forward = new THREE.Vector3(0, 0, 1).applyQuaternion(tram.group.quaternion)
    assert.ok(forward.dot(tram.railway.sample(tram.progress).tangent) > 0.99999999)
    tram.update(5.35)
    assert.ok(tram.group.position.distanceTo(dock) < 1e-9)
    assert.equal(tram.doorOpenness, 0)
    assert.equal(tram.running, true)
    tram.update(0.65)
    assert.equal(tram.running, false)
    assert.equal(tram.tripCount, 1)
    assert.ok(tram.group.position.distanceTo(dock) < 1e-9)
    assert.ok(tram.group.quaternion.angleTo(orientation) < 1e-7)
    tram._doors.forEach((door, index) => assert.ok(door.position.distanceTo(openDoors[index]) < 1e-9))
    tram.update(500)
    assert.equal(tram.tripCount, 1)
    assert.equal(tram.depart(), true)
    tram.update(500)
    assert.equal(tram.tripCount, 2)
    assert.equal(tram.running, false)
    assert.ok(tram.group.position.distanceTo(dock) < 1e-9)
})

test('invalid deltas cannot advance a trip and reduced motion completes exactly once without animation', () => {
    const Tram = load('MapleStation/Tram.js', {}, { document }).default
    const tram = new Tram(new Railway()), dock = tram.group.position.clone()
    const anchor = tram.anchor
    tram.update()
    tram.depart()
    tram.update(2)
    const position = tram.group.position.clone(), door = tram.doorOpenness, elapsed = tram._elapsed
    for(const delta of [NaN, Infinity, -Infinity, -0.1, null, '1', {}, []]) tram.update(delta)
    assert.ok(tram.group.position.distanceTo(position) < 1e-12)
    assert.equal(tram._elapsed, elapsed)
    assert.equal(tram.doorOpenness, door)
    tram.update(0, true)
    assert.equal(tram.tripCount, 1)
    assert.equal(tram.running, false)
    assert.equal(tram.doorOpenness, 1)
    assert.equal(tram.anchor, anchor, 'anchor identity must stay stable for the HUD')
    assert.ok(tram.group.position.distanceTo(dock) < 1e-9)
    tram.update(0, true)
    assert.equal(tram.tripCount, 1)
    tram.depart()
    tram.update(0, true)
    assert.equal(tram.tripCount, 2)
    const parent = new THREE.Group()
    parent.position.set(2, 3, 4)
    parent.rotation.y = 0.4
    parent.add(tram.group)
    tram.update(0)
    const expected = tram.group.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 1.8, 0))
    assert.ok(tram.anchor.distanceTo(expected) < 1e-9)
    assertFiniteGroup(tram.group)
})

test('trip timing is independent of frame partition and extreme finite deltas remain finite', () => {
    const Tram = load('MapleStation/Tram.js', {}, { document }).default
    const railway = new Railway(), a = new Tram(railway), b = new Tram(railway)
    a.depart(); b.depart()
    a.update(5.5)
    for(let frame = 0; frame < 330; frame++) b.update(1 / 60)
    assert.ok(a.group.position.distanceTo(b.group.position) < 1e-10)
    assert.ok(a._wheels[0].rotation.x - b._wheels[0].rotation.x < 1e-9)
    a.update(Number.MAX_VALUE)
    a.depart()
    a.update(Number.MAX_VALUE)
    assert.equal(a.tripCount, 2)
    assertFiniteGroup(a.group)
})

test('the detailed 06 coach fits its corridor, stays pickable and batches the repeated structure', () => {
    const Tram = load('MapleStation/Tram.js', {}, { document }).default
    const railway = new Railway(), tram = new Tram(railway)
    const bounds = localBounds(tram.group), size = bounds.getSize(new THREE.Vector3())
    assert.ok(size.x <= 1.35 + 1e-5, 'coach width exceeds the reserved corridor: ' + size.x)
    assert.ok(size.z <= 3.4 + 1e-5, 'coach is too long: ' + size.z)
    assert.ok(size.y <= 2.7 + 1e-5, 'coach is too tall: ' + size.y)
    assert.ok(size.x > 1.2 && size.z > 3.2 && size.y > 2.6)
    const lights = [], textures = [], instanced = []
    tram.group.traverse((object) => {
        if(object.isLight) lights.push(object)
        if(object.isInstancedMesh) instanced.push(object)
        if(object.material?.map) textures.push(object.material.map)
    })
    assert.ok(lights.length >= 2 && lights.every((light) => light.intensity > 0))
    assert.ok(textures.some((texture) => texture.isCanvasTexture && texture.encoding === THREE.sRGBEncoding))
    assert.ok(instanced.length > 8)
    assert.ok(drawCalls(railway.group) + drawCalls(tram.group) < 180)
    const target = tram.anchor.clone(), eye = target.clone().add(new THREE.Vector3(-6, 3, 7))
    const ray = new THREE.Raycaster(eye, target.sub(eye).normalize())
    assert.ok(ray.intersectObject(tram.hitTarget, true).some((hit) => hit.object.isMesh), 'real child geometry must be raycastable')
    assertFiniteGroup(tram.group)
})

test('the loop has a supported ballast bed and the rail seam keeps matching outward normals', () => {
    const railway = new Railway()
    const bed = railway.group.getObjectByName('maple-station-continuous-ballast-bed')
    assert.ok(bed, 'sleepers must not float above the island top at y=-0.1')
    const middle = railway.sample(0.331).position
    const hits = new THREE.Raycaster(middle.clone().setY(1), new THREE.Vector3(0, -1, 0)).intersectObject(bed)
    assert.ok(hits.length && Math.abs(hits[0].point.y + 0.02) < 1e-6)
    for(const rail of railway.rails) {
        const geometry = rail.geometry, normal = geometry.attributes.normal, position = geometry.attributes.position
        const rings = position.count / 12
        for(let edge = 0; edge < 12; edge++) for(let vertex = 0; vertex < 2; vertex++) {
            const start = edge * rings + vertex, end = (edge + 1) * rings - 2 + vertex
            const startNormal = new THREE.Vector3().fromBufferAttribute(normal, start)
            const endNormal = new THREE.Vector3().fromBufferAttribute(normal, end)
            assert.ok(startNormal.dot(endNormal) > 0.9999999, 'a specular seam must not appear at the closed join')
            assert.ok(new THREE.Vector3().fromBufferAttribute(position, start).distanceTo(new THREE.Vector3().fromBufferAttribute(position, end)) < 1e-7)
        }
    }
})

function localBounds(group) {
    group.updateWorldMatrix(true, true)
    const inverse = group.matrixWorld.clone().invert(), bounds = new THREE.Box3()
    const instance = new THREE.Matrix4()
    group.traverse((object) => {
        if(!object.geometry) return
        object.geometry.computeBoundingBox()
        const local = new THREE.Matrix4().multiplyMatrices(inverse, object.matrixWorld)
        if(object.isInstancedMesh) for(let index = 0; index < object.count; index++) {
            object.getMatrixAt(index, instance)
            bounds.union(object.geometry.boundingBox.clone().applyMatrix4(local.clone().multiply(instance)))
        }
        else bounds.union(object.geometry.boundingBox.clone().applyMatrix4(local))
    })
    return bounds
}

function drawCalls(group) {
    let count = 0
    group.traverse((object) => {
        if(object.isMesh && object.visible)
            count += Array.isArray(object.material) ? object.geometry.groups.length : 1
    })
    return count
}

function assertFiniteGroup(group) {
    group.updateMatrixWorld(true)
    group.traverse((object) => {
        assert.ok(object.matrixWorld.elements.every(Number.isFinite), object.name)
        if(object.geometry?.attributes?.position)
            assert.ok([...object.geometry.attributes.position.array].every(Number.isFinite), object.name)
        if(object.isInstancedMesh)
            assert.ok([...object.instanceMatrix.array].every(Number.isFinite), object.name)
    })
}
