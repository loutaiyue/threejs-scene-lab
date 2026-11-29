const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

const compiled = new Map()
function load(relative, imports = {}, globals = {}) {
    const filename = path.resolve(__dirname, '../src/Experience', relative)
    if(!compiled.has(filename)) compiled.set(filename, transformFileSync(filename, { babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]] }).code)
    const module = { exports: {} }
    const context = vm.isContext(globals) ? globals : vm.createContext({ console, ...globals })
    const factory = vm.runInContext('(function(module, exports, require) {\n' + compiled.get(filename) + '\n})', context, { filename })
    factory(module, module.exports, id => Object.hasOwn(imports, id) ? imports[id] : require(id))
    return module.exports.default
}

function resourceFixture(groups) {
    const requests = [], decoders = [], revoked = [], images = []
    class Draco {
        constructor() { this.workerSourceURL = 'blob:room-decoder'; this.disposals = 0; decoders.push(this) }
        setDecoderPath(value) { this.path = value }
        setDecoderConfig(value) { this.config = value }
        setWorkerLimit(value) { this.limit = value }
        dispose() { this.disposals++ }
    }
    class GLTF {
        setDRACOLoader(value) { this.decoder = value }
        load(source, success, progress, failure) { requests.push({ source, success, failure }) }
    }
    class ImageStub extends EventTarget { constructor() { super(); images.push(this) } }
    const context = vm.createContext({ console, Image: ImageStub, URL: { revokeObjectURL: url => revoked.push(url) } })
    const EventEmitter = load('Utils/EventEmitter.js', {}, context)
    const Loader = load('Utils/Loader.js', { './EventEmitter.js': EventEmitter,
        'three/examples/jsm/loaders/GLTFLoader.js': { GLTFLoader: GLTF },
        'three/examples/jsm/loaders/DRACOLoader.js': { DRACOLoader: Draco }
    }, context)
    const Resources = load('Resources.js', { './Utils/Loader.js': Loader, './Utils/EventEmitter.js': EventEmitter }, context)
    const resources = new Resources(groups)
    return { resources, loader: resources.loader, requests, decoders, revoked, images, Loader, context }
}
const model = name => ({ name, source: '/assets/' + name + '.glb' })

test('all resource groups finish before the shared two-worker decoder is released exactly once', () => {
    const f = resourceFixture([{ name: 'one', items: [model('one')] }, { name: 'two', items: [model('two')] }])
    const groups = [], ready = []
    f.resources.on('groupEnd', group => groups.push(group.name))
    f.resources.on('end', () => ready.push(true))
    assert.equal(f.decoders[0].limit, 2)
    assert.equal(f.decoders[0].config.type, 'js')
    f.requests[0].success({ scene: new THREE.Scene() })
    assert.deepEqual(groups, ['one'])
    assert.equal(f.decoders[0].disposals, 0)
    assert.equal(f.requests[1].source, '/assets/two.glb')
    f.requests[1].success({ scene: new THREE.Scene() })
    assert.deepEqual(groups, ['one', 'two'])
    assert.deepEqual(ready, [true])
    assert.equal(f.decoders[0].disposals, 1)
    assert.deepEqual(f.revoked, ['blob:room-decoder'])
    f.resources.destroy(); f.resources.destroy()
    assert.equal(f.decoders[0].disposals, 1)
})

test('a failed model cannot publish a partially loaded world and still releases its workers', () => {
    const f = resourceFixture([{ name: 'base', items: [model('broken'), model('good')] }])
    const errors = [], groups = []
    f.resources.on('error', (resource, error) => errors.push([resource.name, error.message]))
    f.resources.on('groupEnd', () => groups.push(true))
    f.requests[0].failure(new Error('Missing model'))
    assert.equal(f.decoders[0].disposals, 0)
    f.requests[1].success({ scene: new THREE.Scene() })
    assert.deepEqual(errors, [['broken', 'Missing model']])
    assert.deepEqual(groups, [])
    assert.equal(f.resources.items.broken, undefined)
    assert.equal(f.decoders[0].disposals, 1)
})

test('destroying during model parsing waits for in-flight work and suppresses late resource callbacks', () => {
    const f = resourceFixture([{ name: 'base', items: [model('one'), model('two')] }])
    let callbacks = 0
    f.resources.on('groupEnd', () => callbacks++)
    f.resources.destroy(); f.resources.destroy()
    assert.equal(f.decoders[0].disposals, 0)
    f.requests[0].success({ scene: new THREE.Scene() })
    f.requests[1].failure(new Error('Late error'))
    f.requests[1].success({ scene: new THREE.Scene() })
    assert.equal(callbacks, 0)
    assert.equal(Object.keys(f.resources.items).length, 0)
    assert.equal(Object.keys(f.loader.items).length, 0)
    assert.equal(f.decoders[0].disposals, 1)
    assert.equal(f.revoked.length, 1)
})

test('image errors release decoders without creating an invalid texture', () => {
    const f = resourceFixture([{ name: 'base', items: [{ name: 'map', source: '/assets/map.jpg', type: 'texture' }] }])
    let failed = 0
    f.resources.on('error', () => failed++)
    f.images[0].dispatchEvent(new Event('error'))
    assert.equal(failed, 1)
    assert.equal(f.resources.items.map, undefined)
    assert.equal(f.decoders[0].disposals, 1)
})

function screenFixture({ hidden = false, play } = {}) {
    const document = new EventTarget()
    document.hidden = hidden
    const video = { paused: true, plays: 0, pauses: 0, loads: 0,
        async play() { this.plays++; if(play) await play(); this.paused = false },
        pause() { this.pauses++; this.paused = true }, removeAttribute() {}, load() { this.loads++ } }
    document.createElement = () => video
    const experience = { scene: new THREE.Scene(), resources: {} }
    const Screen = load('Screen.js', { './Experience.js': class { constructor() { return experience } } }, { document })
    const screen = new Screen(new THREE.Mesh(new THREE.PlaneGeometry(), new THREE.MeshBasicMaterial()), '/screen.mp4')
    const visibility = value => { document.hidden = value; document.dispatchEvent(new Event('visibilitychange')) }
    return { screen, video, visibility, document }
}

test('hidden video pauses decoding and only resumes playback that the user still wants', async () => {
    const f = screenFixture()
    await Promise.resolve()
    assert.equal(f.video.paused, false)
    f.visibility(true)
    assert.equal(f.video.paused, true)
    assert.equal(f.screen.wantsPlayback, true)
    f.visibility(false); await Promise.resolve()
    assert.equal(f.video.paused, false)
    f.screen.pause()
    const plays = f.video.plays
    f.visibility(true); f.visibility(false); await Promise.resolve()
    assert.equal(f.video.plays, plays)
    assert.equal(f.video.paused, true)
    f.screen.destroy()
})

test('a room opened in a background tab does not start video until visible', async () => {
    const f = screenFixture({ hidden: true })
    assert.equal(f.video.plays, 0)
    assert.equal(f.video.autoplay, false)
    f.visibility(false); await Promise.resolve()
    assert.equal(f.video.plays, 1)
    assert.equal(f.video.paused, false)
    f.screen.destroy()
})

test('a pending play cannot restart a hidden or destroyed video and disposal is idempotent', async () => {
    let resolve
    const pending = new Promise(done => { resolve = done })
    const f = screenFixture({ play: () => pending })
    let textureDisposals = 0, materialDisposals = 0
    f.screen.model.texture.addEventListener('dispose', () => textureDisposals++)
    f.screen.model.material.addEventListener('dispose', () => materialDisposals++)
    f.visibility(true)
    resolve(); await pending; await Promise.resolve(); await Promise.resolve()
    assert.equal(f.video.paused, true)
    assert.equal(f.screen.wantsPlayback, true)
    f.screen.destroy(); f.screen.destroy()
    f.visibility(false); await Promise.resolve()
    assert.equal(f.video.paused, true)
    assert.equal(f.video.plays, 1)
    assert.equal(f.video.loads, 1)
    assert.equal(textureDisposals, 1)
    assert.equal(materialDisposals, 1)
})

test('resolving play after destruction cannot resurrect the media element', async () => {
    let resolve
    const pending = new Promise(done => { resolve = done })
    const f = screenFixture({ play: () => pending })
    f.screen.destroy()
    resolve(); await pending; await Promise.resolve(); await Promise.resolve()
    assert.equal(f.video.paused, true)
    assert.equal(f.screen.wantsPlayback, false)
})

test('normal cameras allocate no debug controls while debug cameras resize and dispose safely', () => {
    const controls = []
    class OrbitControls { constructor() { this.updates = 0; this.disposals = 0; controls.push(this) } update() { this.updates++ } dispose() { this.disposals++ } }
    const experience = { config: { width: 1280, height: 720, debug: false }, scene: new THREE.Scene(), debugTools: { OrbitControls } }
    const Camera = load('Camera.js', { './Experience.js': class { constructor() { return experience } } })
    const normal = new Camera()
    normal.update(); normal.resize(); normal.destroy(); normal.destroy()
    assert.equal(controls.length, 0)
    assert.equal(normal.modes.debug, undefined)
    experience.config.debug = true
    const debug = new Camera()
    debug.update(); debug.resize(); debug.destroy(); debug.destroy()
    assert.equal(controls.length, 1)
    assert.equal(controls[0].disposals, 1)
    assert.equal(debug.modes.debug.instance.aspect, 1280 / 720)
})

test('direct rendering preserves antialiasing and pixel ratio without allocating a composer', () => {
    const calls = []
    class WebGLRenderer {
        constructor(options) { calls.push(['renderer', options]); this.domElement = { style: {} }; this.renderLists = { dispose: () => calls.push('lists-dispose') } }
        setClearColor() {} setSize(w, h) { calls.push(['size', w, h]) } setPixelRatio(value) { calls.push(['ratio', value]) }
        getContext() { return {} } render() { calls.push('render') } dispose() { calls.push('renderer-dispose') }
    }
    const experience = { config: { width: 800, height: 600, pixelRatio: 2 }, scene: {}, camera: { instance: {} } }
    const Renderer = load('Renderer.js', { three: { ...THREE, WebGLRenderer }, './Experience.js': class { constructor() { return experience } } })
    const renderer = new Renderer()
    renderer.update(); renderer.resize(); renderer.destroy(); renderer.destroy(); renderer.update()
    assert.equal(calls[0][1].antialias, true)
    assert.ok(calls.some(call => Array.isArray(call) && call[0] === 'ratio' && call[1] === 2))
    assert.equal(calls.filter(call => call === 'render').length, 1)
    assert.equal(calls.filter(call => call === 'renderer-dispose').length, 1)
    assert.equal(renderer.postProcess, undefined)
    assert.equal(renderer.instance.outputEncoding, THREE.sRGBEncoding)
})

test('room teardown stops both screen owners and releases resources once even while loading', () => {
    const f = resourceFixture([{ name: 'base', items: [model('room')] }])
    const imports = Object.fromEntries(['Baked', 'GoogleLeds', 'LoupedeckButtons', 'CoffeeSteam', 'TopChair',
        'ElgatoLight', 'BouncingLogo', 'Screen', 'Exploration', 'Ambience', 'RoomEnvironment', 'Fireflies']
        .map(name => ['./' + name + '.js', class {}]))
    imports['./Experience.js'] = class { constructor() { return { resources: f.resources } } }
    const World = load('World.js', imports, f.context)
    const world = new World()
    let screens = 0
    world.pcScreen = { destroy: () => screens++ }
    world.macScreen = { destroy: () => screens++ }
    world.destroy(); world.destroy(); world.update(); world.resize()
    f.requests[0].success({ scene: new THREE.Scene() })
    assert.equal(screens, 2)
    assert.equal(f.resources.destroyed, true)
    assert.equal(f.decoders[0].disposals, 1)
    assert.equal(world.baked, undefined, 'late group completion must not reconstruct a destroyed room')
})

test('resource failures stop rendering and expose a retry message instead of an endless loading state', () => {
    let onError, stopped = 0, disposed = 0
    const errors = []
    const Experience = load('Experience.js', { './Utils/Time.js': class {}, './Utils/Sizes.js': class {},
        './Renderer.js': class {}, './Camera.js': class {}, './Navigation.js': class {}
    }, { console: { error: (...args) => errors.push(args) } })
    const experience = Object.create(Experience.prototype)
    experience.time = { stop: () => stopped++ }
    experience.renderer = { destroy: () => disposed++ }
    experience.targetElement = { attributes: { 'aria-busy': 'true' },
        setAttribute(name, value) { this.attributes[name] = value }, removeAttribute(name) { delete this.attributes[name] } }
    experience.setResources([], class { on(event, callback) { assert.equal(event, 'error'); onError = callback } })
    onError(model('broken'), new Error('Missing model'))
    experience.update()
    assert.equal(stopped, 1)
    assert.equal(disposed, 1)
    assert.equal(errors.length, 1)
    assert.equal(experience.targetElement.attributes['data-scene-state'], 'error')
    assert.equal(experience.targetElement.attributes['aria-busy'], undefined)
    assert.match(experience.targetElement.textContent, /刷新/)
})
