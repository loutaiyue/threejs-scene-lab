const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

function load(relative, globals = {}, imports = {}) {
    const filename = path.join(__dirname, '../src/Experience', relative)
    const code = transformFileSync(filename, {
        babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
    }).code
    const module = { exports: {} }
    vm.runInNewContext(code, {
        module, exports: module.exports, URL,
        require: (id) => Object.hasOwn(imports, id) ? imports[id] : require(id), ...globals
    }, { filename })
    return module.exports
}

function surface() {
    const callbacks = new Map()
    return {
        hidden: false,
        addEventListener(type, callback) { if(!callbacks.has(type)) callbacks.set(type, new Set()); callbacks.get(type).add(callback) },
        removeEventListener(type, callback) { callbacks.get(type)?.delete(callback) },
        send(type) { for(const callback of callbacks.get(type) || []) callback() },
        listenerCount() { return [...callbacks.values()].reduce((total, items) => total + items.size, 0) }
    }
}

function deferred() {
    let resolve, reject
    const promise = new Promise((yes, no) => { resolve = yes; reject = no })
    return { promise, resolve, reject }
}

function audioFixture(onResume) {
    const contexts = []
    const intervals = new Map()
    const timeouts = new Map()
    let timerId = 0
    const document = surface()
    class Parameter {
        constructor() { this.value = 0 }
        cancelAndHoldAtTime() {}
        cancelScheduledValues() {}
        setValueAtTime(value) { this.value = value }
        linearRampToValueAtTime(value) { this.value = value }
        exponentialRampToValueAtTime(value) { this.value = value }
    }
    class Node {
        constructor() { this.gain = new Parameter(); this.frequency = new Parameter(); this.Q = new Parameter() }
        connect() {}
        disconnect() { this.disconnected = true }
        start() { this.started = true }
        stop() { this.stopped = true }
    }
    class Context {
        constructor() {
            this.state = 'suspended'; this.currentTime = 0; this.sampleRate = 32
            this.destination = {}; this.nodes = []; contexts.push(this)
        }
        node() { const node = new Node(); this.nodes.push(node); return node }
        createGain() { return this.node() }
        createBiquadFilter() { return this.node() }
        createOscillator() { return this.node() }
        createBufferSource() { return this.node() }
        createBuffer(channels, length) { return { getChannelData: () => new Float32Array(length) } }
        async resume() { if(onResume) await onResume(); this.state = 'running' }
        async suspend() { this.state = 'suspended' }
        async close() { this.state = 'closed' }
    }
    const VinylSound = load('RecordStore/VinylSound.js', {
        document, window: { AudioContext: Context },
        setInterval: (fn) => { const id = ++timerId; intervals.set(id, fn); return id },
        clearInterval: (id) => intervals.delete(id),
        setTimeout: (fn) => { const id = ++timerId; timeouts.set(id, fn); return id },
        clearTimeout: (id) => timeouts.delete(id)
    }).default
    const sound = new VinylSound()
    const flushPause = () => { const work = [...timeouts.values()]; timeouts.clear(); work.forEach((fn) => fn()) }
    return { sound, contexts, intervals, timeouts, document, flushPause }
}

test('vinyl audio is silent and uninitialized until a gesture, and closes every node on destroy', async () => {
    const { sound, contexts, intervals, timeouts, document } = audioFixture()
    assert.equal(sound.playing, false)
    assert.equal(contexts.length, 0)
    assert.equal(await sound.toggle(), true)
    assert.equal(contexts.length, 1)
    assert.equal(intervals.size, 1)
    assert.ok(sound.voices.size > 0)
    assert.equal(sound.master.gain.value, 0.08)
    const nodes = contexts[0].nodes
    sound.destroy()
    assert.equal(contexts[0].state, 'closed')
    assert.ok(nodes.every((node) => node.disconnected))
    assert.equal(intervals.size, 0)
    assert.equal(timeouts.size, 0)
    assert.equal(document.listenerCount(), 0)
})

test('muting while audio resume is pending cannot restart the record', async () => {
    const pending = deferred()
    const { sound, intervals, flushPause } = audioFixture(() => pending.promise)
    const playing = sound.toggle()
    assert.equal(await sound.toggle(), false)
    pending.resolve()
    assert.equal(await playing, false)
    flushPause()
    assert.equal(sound.playing, false)
    assert.equal(intervals.size, 0)
    assert.equal(sound.master.gain.value, 0)
    sound.destroy()
})

test('an older resume rejection cannot cancel a newer vinyl play request', async () => {
    const resumes = []
    const { sound, intervals } = audioFixture(() => { const pending = deferred(); resumes.push(pending); return pending.promise })
    const first = sound.toggle()
    await sound.toggle()
    const latest = sound.toggle()
    resumes[1].resolve()
    assert.equal(await latest, true)
    resumes[0].reject(new Error('old request'))
    assert.equal(await first, true)
    assert.equal(sound.playing, true)
    assert.equal(sound.error, '')
    assert.equal(intervals.size, 1)
    sound.destroy()
})

test('audio rejection is recoverable and destroying during resume invalidates playback', async () => {
    let rejectNext = true
    const { sound, contexts } = audioFixture(() => rejectNext ? Promise.reject(new Error('blocked')) : Promise.resolve())
    assert.equal(await sound.toggle(), false)
    assert.equal(sound.playing, false)
    assert.ok(sound.error.length > 0)
    assert.equal(contexts[0].state, 'closed')
    rejectNext = false
    assert.equal(await sound.toggle(), true)
    assert.equal(sound.error, '')
    sound.destroy()
    const pending = deferred()
    const fixture = audioFixture(() => pending.promise)
    const play = fixture.sound.toggle()
    fixture.sound.destroy()
    pending.resolve()
    await play
    assert.equal(fixture.sound.playing, false)
    assert.equal(fixture.intervals.size, 0)
    assert.equal(fixture.sound.nodes.size, 0)
})

test('hidden pages pause the scheduler and muted pages never restart it on return', async () => {
    const { sound, document, intervals, flushPause } = audioFixture()
    await sound.toggle()
    document.hidden = true
    document.send('visibilitychange')
    flushPause()
    assert.equal(sound.context.state, 'suspended')
    assert.equal(intervals.size, 0)
    assert.equal(sound.playing, true)
    document.hidden = false
    document.send('visibilitychange')
    await Promise.resolve(); await Promise.resolve(); await Promise.resolve()
    assert.equal(intervals.size, 1)
    await sound.toggle()
    flushPause()
    document.hidden = true; document.send('visibilitychange')
    document.hidden = false; document.send('visibilitychange')
    await Promise.resolve(); await Promise.resolve()
    assert.equal(sound.playing, false)
    assert.equal(intervals.size, 0)
    sound.destroy()
})

test('rain stays outside the shop and awning, fades off, and freezes with reduced motion', () => {
    const Rain = load('RecordStore/Rain.js').default
    const rain = new Rain()
    const points = rain.group.children[0].geometry.attributes.position
    assert.ok([...points.array].every(Number.isFinite))
    for(let index = 0; index < points.count; index += 2) {
        const x = points.getX(index), z = points.getZ(index)
        assert.ok(x <= -4.2 || x >= 4.2 || z <= -2.6 || z >= 3.7)
    }
    rain.update(0.06, false)
    const elapsed = rain.elapsed
    rain.update(0.06, true)
    assert.equal(rain.elapsed, elapsed)
    rain.setEnabled(false)
    for(let index = 0; index < 65; index++) rain.update(0.06, false)
    assert.equal(rain.group.visible, false)
    assert.equal(rain.amount, 0)
    assert.ok(rain.ripples.every((ring) => ring.material.opacity === 0))
    rain.setEnabled(true, true)
    assert.equal(rain.group.visible, true)
    assert.equal(rain.amount, 1)
    assert.equal(rain.material.uniforms.uAmount.value, 1)
})

test('scene links preserve other parameters and debug fragments when moving between scenes', () => {
    const { sceneUrl } = load('Shared/SceneSwitcher.js', {}, { './scene-switcher.css': {} })
    const original = 'http://localhost:8080/?theme=warm&scene=records#debug'
    assert.equal(sceneUrl('observatory', original), '/?theme=warm&scene=observatory#debug')
    assert.equal(sceneUrl('room', original), '/?theme=warm#debug')
    assert.equal(sceneUrl('records', 'http://localhost:8080/'), '/?scene=records')
    assert.equal(sceneUrl('tide', original), '/?theme=warm&scene=tide#debug')
    assert.equal(sceneUrl('greenhouse', original), '/?theme=warm&scene=greenhouse#debug')
})


function canvasDocument() {
    const context = new Proxy({}, { get: (target, name) => target[name] || (name === 'measureText' ? () => ({ width: 12 }) : name === 'createLinearGradient' || name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}) })
    return { createElement: () => ({ width: 0, height: 0, getContext: () => context }) }
}

test('the city block has a stable umbrella hit target and uses instancing for paving', () => {
    const Street = load('RecordStore/Street.js', { document: canvasDocument() }).default
    const street = new Street()
    street.group.updateMatrixWorld(true)
    assert.ok(street.hitTargets.rain.isGroup)
    assert.ok(street.anchors.rain.toArray().every(Number.isFinite))
    assert.ok(street.anchors.rain.y > 2)
    let batches = 0
    street.group.traverse((object) => {
        if(object.geometry) {
            const geometry = object.geometry
            assert.ok([...geometry.attributes.position.array].every(Number.isFinite))
        }
        if(object.isInstancedMesh) {
            batches++
            assert.ok([...object.instanceMatrix.array].every(Number.isFinite))
        }
    })
    assert.ok(batches > 0)
})

const RecordStore = load('RecordStore/RecordStore.js', {}, {
    '../Experience.js': class {}, '../Shared/disposeGroup.js': load('Shared/disposeGroup.js').default,
    './Architecture.js': class {}, './Street.js': class {},
    './Rain.js': class {}, './VinylSound.js': class {}, './Hud.js': () => {}
}).default

function controllerFixture() {
    const world = Object.create(RecordStore.prototype)
    const attributes = {}
    const calls = []
    Object.assign(world, {
        destroyed: false, actionVersion: 0, signOn: true, raining: true,
        motionQuery: { matches: true }, status: {}, weatherLabel: {},
        sound: { playing: false, error: '', async toggle() { this.playing = !this.playing; return this.playing } },
        architecture: { setPlaying: (value) => calls.push(['playing', value]), setSign: (value) => calls.push(['sign', value]) },
        rain: { setEnabled: (...args) => calls.push(['rain', ...args]) },
        signLight: { intensity: 0.65 },
        actionButton: { setAttribute: (name, value) => { attributes[name] = value } }
    })
    return { world, calls, attributes }
}

test('destroying the record store releases r130 instance buffers and shared GPU resources only once', async () => {
    const [{ WebGLObjects }, { WebGLAttributes }, { WebGLGeometries }] = await Promise.all([
        import('three/src/renderers/webgl/WebGLObjects.js'),
        import('three/src/renderers/webgl/WebGLAttributes.js'),
        import('three/src/renderers/webgl/WebGLGeometries.js')
    ])
    const deletedBuffers = []
    const gl = {
        ARRAY_BUFFER: 0x8892, FLOAT: 0x1406,
        createBuffer: () => ({}), bindBuffer() {}, bufferData() {},
        deleteBuffer: (buffer) => deletedBuffers.push(buffer)
    }
    const info = { render: { frame: 1 }, memory: { geometries: 0 } }
    const attributes = WebGLAttributes(gl, { isWebGL2: false })
    const geometries = WebGLGeometries(gl, attributes, info, { releaseStatesOfGeometry() {} })
    const objects = WebGLObjects(gl, geometries, attributes, info)
    const world = Object.create(RecordStore.prototype)
    const counts = { geometry: 0, material: 0, texture: 0, instances: 0, shadow: 0, listener: 0, hud: 0, sound: 0 }
    world.actionVersion = 0
    world.root = new THREE.Group()
    world.scene = new THREE.Scene()
    world.scene.add(world.root)
    const geometry = new THREE.BoxGeometry()
    const texture = new THREE.Texture()
    const material = new THREE.MeshBasicMaterial({ map: texture })
    geometry.addEventListener('dispose', () => counts.geometry++)
    texture.addEventListener('dispose', () => counts.texture++)
    material.addEventListener('dispose', () => counts.material++)
    const batches = [new THREE.InstancedMesh(geometry, material, 2), new THREE.InstancedMesh(geometry, [material, material], 1)]
    batches[0].setColorAt(0, new THREE.Color('red'))
    for(const batch of batches) {
        batch.addEventListener('dispose', () => counts.instances++)
        objects.update(batch)
    }
    const instanceAttributes = batches.flatMap((batch) => [batch.instanceMatrix, batch.instanceColor]).filter(Boolean)
    const buffers = instanceAttributes.map((attribute) => attributes.get(attribute).buffer)
    const light = new THREE.DirectionalLight()
    light.shadow.map = new THREE.WebGLRenderTarget(1, 1)
    light.shadow.map.addEventListener('dispose', () => counts.shadow++)
    world.root.add(new THREE.Mesh(geometry, material), ...batches, light)
    world.hud = { remove: () => counts.hud++ }
    world.listeners = [() => counts.listener++]
    world.sound = { destroy: () => counts.sound++ }
    world.destroy()
    assert.deepEqual(instanceAttributes.map((attribute) => attributes.get(attribute) === undefined), [true, true, true], 'r130 must remove instanceMatrix and instanceColor buffers')
    const expected = { geometry: 1, material: 1, texture: 1, instances: 2, shadow: 1, listener: 1, hud: 1, sound: 1 }
    assert.deepEqual(counts, expected)
    assert.equal(info.memory.geometries, 0)
    assert.equal(world.scene.children.length, 0)
    world.destroy()
    assert.deepEqual(counts, expected)
    assert.equal(world.actionVersion, 1)
    assert.deepEqual(buffers.map((buffer) => deletedBuffers.filter((deleted) => deleted === buffer).length), [1, 1, 1])
})

test('record shop actions keep playback, neon and rainfall independent and reversible', async () => {
    const { world, calls, attributes } = controllerFixture()
    world.active = { id: 'record' }
    await world.act()
    assert.equal(world.sound.playing, true)
    assert.ok(calls.some(([kind, value]) => kind === 'playing' && value))
    world.active = { id: 'sign' }
    await world.act()
    assert.equal(world.signOn, false)
    assert.equal(world.signLight.intensity, 0)
    assert.equal(world.sound.playing, true)
    world.active = { id: 'rain' }
    await world.act()
    assert.equal(world.raining, false)
    assert.equal(world.signOn, false)
    assert.equal(world.sound.playing, true)
    assert.deepEqual(calls.at(-1), ['rain', false, true])
    assert.equal(attributes['aria-pressed'], 'false')
    assert.equal(world.weatherLabel.textContent, '雨歇 · 唱片播放中')
    await world.act()
    assert.equal(world.raining, true)
})

test('an asynchronous record start cannot overwrite a newer detail selection', async () => {
    const { world } = controllerFixture()
    const pending = deferred()
    world.sound.toggle = () => pending.promise
    world.active = { id: 'record' }
    const action = world.act()
    world.active = { id: 'sign' }
    world.status.textContent = 'new selection'
    world.actionVersion++
    pending.resolve(true)
    await action
    assert.equal(world.status.textContent, 'new selection')
})


test('storefront animation moves the physical record and tonearm while neon preserves the window light', async () => {
    const utils = await import('three/examples/jsm/utils/BufferGeometryUtils.js')
    const Architecture = load('RecordStore/Architecture.js', { document: canvasDocument() }, {
        'three/examples/jsm/utils/BufferGeometryUtils.js': utils
    }).default
    const building = new Architecture()
    const windowLight = building.materials.window.emissiveIntensity
    const pausedRotation = building._vinyl.rotation.y
    building.setPlaying(true)
    for(let index = 0; index < 100; index++) building.update(0.016, false)
    assert.ok(building._vinyl.rotation.y !== pausedRotation)
    assert.ok(building._armProgress > 0.99)
    const playingRotation = building._vinyl.rotation.y
    building.update(1, true)
    assert.equal(building._vinyl.rotation.y, playingRotation)
    building.setPlaying(false)
    building.update(0, true)
    assert.equal(building._armProgress, 0)
    building.setSign(false)
    assert.equal(building.materials.window.emissiveIntensity, windowLight)
    assert.ok(building._signEmissions.every((entry) => entry.material.emissiveIntensity === 0))
    assert.ok(building._signHalos.every((halo) => !halo.visible))
    building.setSign(true)
    assert.ok(building._signEmissions.every((entry) => entry.material.emissiveIntensity > 0))
    assert.ok(building.hitTargets.record.isGroup && building.hitTargets.sign.isGroup)
    assert.ok(building.anchors.record.toArray().every(Number.isFinite))
    assert.ok(building.anchors.sign.y > building.anchors.record.y)
})
