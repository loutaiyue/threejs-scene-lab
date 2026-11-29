const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')

function load(relative, imports = {}, globals = {}) {
    const filename = path.resolve(__dirname, '../src', relative)
    const { code } = transformFileSync(filename, { babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]] })
    const module = { exports: {} }
    vm.runInNewContext(code, { module, exports: module.exports, URL, URLSearchParams, console,
        require: id => Object.hasOwn(imports, id) ? imports[id]() : require(id), ...globals }, { filename })
    return module.exports
}

const modules = {
    observatory: './Observatory/Observatory.js', records: './RecordStore/RecordStore.js',
    tide: './TidePost/TidePost.js', greenhouse: './WinterGarden/WinterGarden.js',
    maple: './MapleStation/MapleStation.js', clockwork: './ClockworkShop/ClockworkShop.js'
}
function registry() {
    const requests = [], classes = {}, imports = {}
    for(const [id, module] of Object.entries(modules)) {
        classes[id] = class {}
        imports[module] = () => { requests.push(id); return classes[id] }
    }
    const roomOptions = { WorldClass: class Room {}, ResourcesClass: class Resources {}, assetGroups: [{ name: 'base' }] }
    imports['./roomScene.js'] = () => { requests.push('room'); return { __esModule: true, default: roomOptions } }
    return { ...load('Experience/scenes.js', imports), requests, classes, roomOptions }
}

test('reading scene metadata does not evaluate any world and loading one route evaluates only its world', async () => {
    const r = registry()
    assert.deepEqual(r.requests, [], 'scene code must not be pulled into the initial registry')
    assert.deepEqual(Object.keys(r.scenes), Object.keys(modules))
    const selected = await r.loadSceneOptions(r.scenes.clockwork)
    assert.deepEqual(r.requests, ['clockwork'])
    assert.equal(selected.WorldClass, r.classes.clockwork)
    assert.equal(selected.assetGroups.length, 0)
    assert.equal(selected.navigation.radius, 19.2)
    assert.equal(Object.hasOwn(r.scenes.clockwork.options, 'WorldClass'), false, 'registry remains lazy after loading')
})

test('each registered world resolves its original options without fetching any other scene', async () => {
    for(const id of Object.keys(modules)) {
        const r = registry(), original = r.scenes[id].options
        const options = await r.loadSceneOptions(r.scenes[id])
        assert.deepEqual(r.requests, [id])
        assert.equal(options.WorldClass, r.classes[id])
        assert.equal(options.camera, original.camera)
        assert.equal(options.navigation, original.navigation)
        assert.equal(options.assetGroups, original.assetGroups)
    }
    const r = registry()
    assert.equal(await r.loadSceneOptions(undefined), r.roomOptions)
    assert.deepEqual(r.requests, ['room'])
})

test('the lazy room module owns the original room world, asset manifest and model loaders', () => {
    const World = class {}, Resources = class {}, assets = [{ name: 'base', items: [] }]
    const options = load('Experience/roomScene.js', {
        './World.js': () => World, './Resources.js': () => Resources, './assets.js': () => assets
    }).default
    assert.equal(options.WorldClass, World)
    assert.equal(options.ResourcesClass, Resources)
    assert.equal(options.assetGroups, assets)
})

test('Experience initializes from resolved scene dependencies without eagerly importing the original room', () => {
    const eager = [], imports = { three: () => ({}) }
    for(const id of ['./Utils/Time.js', './Utils/Sizes.js', './Utils/Stats.js', './Renderer.js', './Camera.js', './Navigation.js'])
        imports[id] = () => class { on() {} }
    for(const id of ['./World.js', './Resources.js', './assets.js'])
        imports[id] = () => { eager.push(id); return class {} }
    for(const id of ['./Utils/Stats.js', 'tweakpane'])
        imports[id] = () => { eager.push(id); return { Pane: class {} } }
    const Experience = load('Experience/Experience.js', imports).default
    assert.deepEqual(eager, [], 'core cannot statically reach room assets or debug-only tools')
    const order = [], assets = [{ name: 'base' }]
    class Resources { constructor(groups) { assert.equal(groups, assets); order.push('resources') } }
    class World { constructor() { order.push('world'); assert.ok(Experience.instance.navigation) } }
    class Harness extends Experience {
        setConfig() { this.config = { debug: false } }
        setScene() {}
        setCamera() {}
        setRenderer() {}
        setNavigation() { this.navigation = {}; order.push('navigation') }
        update() {}
    }
    const experience = new Harness({ targetElement: {}, sceneOptions: { WorldClass: World, ResourcesClass: Resources, assetGroups: assets } })
    assert.ok(experience.world instanceof World)
    assert.ok(experience.resources instanceof Resources)
    assert.deepEqual(order, ['resources', 'navigation', 'world'])
    assert.equal(new Experience(), experience, 'model constructors still retrieve the already initialized singleton')
})

test('debug dependencies are fetched only for an explicit debug route', async () => {
    const requests = []
    const tools = await load('Experience/debugTools.js', {
        tweakpane: () => { requests.push('tweakpane'); return { Pane: class Pane {} } },
        './Utils/Stats.js': () => { requests.push('stats'); return { __esModule: true, default: class Stats {} } },
        'three/examples/jsm/controls/OrbitControls.js': () => { requests.push('orbit'); return { OrbitControls: class OrbitControls {} } }
    })
    assert.equal(await tools.loadDebugTools(false), null)
    assert.deepEqual(requests, [])
    const loaded = await tools.loadDebugTools(true)
    assert.equal(typeof loaded.Pane, 'function')
    assert.equal(typeof loaded.Stats, 'function')
    assert.equal(typeof loaded.OrbitControls, 'function')
    assert.deepEqual(requests.sort(), ['orbit', 'stats', 'tweakpane'])
})

test('entry bootstrap resolves scene and optional debug chunks before constructing Experience', async () => {
    const calls = [], debugCalls = [], elements = new Map([
        ['.experience', { attributes: {}, setAttribute(name, value) { this.attributes[name] = value }, removeAttribute(name) { delete this.attributes[name] } }],
        ['.explorer', { hidden: false }], ['.credits', { hidden: false }]
    ])
    const document = { querySelector(selector) { return elements.get(selector) || { href: '' } } }
    const window = { location: { search: '?scene=clockwork', hash: '#debug' } }
    const scene = { title: 'Clock', label: 'Clock scene', options: { marker: true } }
    const sceneOptions = { WorldClass: class World {}, assetGroups: [], marker: true }
    const Experience = class { constructor(options) { calls.push(options) } }
    load('script.js', {
        './style.css': () => ({}), './Experience/Experience.js': () => Experience,
        './Experience/scenes.js': () => ({
            scenes: { clockwork: scene },
            loadSceneOptions: async selected => { assert.equal(selected, scene); return sceneOptions }
        }),
        './Experience/debugTools.js': () => ({
            loadDebugTools: async enabled => { debugCalls.push(enabled); return enabled ? { Pane: class Pane {}, Stats: class Stats {} } : null }
        }),
        './Experience/Shared/SceneSwitcher.js': () => ({ sceneUrl: id => '?scene=' + id })
    }, { document, window, console })
    assert.equal(calls.length, 0, 'async startup must not construct before route code resolves')
    const experience = await window.experienceReady
    assert.equal(experience, window.experience)
    assert.equal(calls.length, 1)
    assert.equal(calls[0].sceneOptions.debugTools.Pane.name, 'Pane')
    assert.deepEqual(debugCalls, [true])
    assert.equal(elements.get('.experience').attributes['aria-busy'], undefined)
})

for(const [label, initialHash, pendingHash, debugEnabled] of [
    ['ignores #debug added while the world is loading', '', '#debug', false],
    ['retains initial #debug removed while the world is loading', '#debug', '', true],
    ['keeps debug disabled with a stable empty hash', '', '', false],
    ['keeps debug enabled with a stable #debug hash', '#debug', '#debug', true]
]) {
    test(`entry bootstrap ${label}`, async () => {
        const errors = [], requests = [], created = { stats: [], panes: [] }
        const target = {
            attributes: {}, children: [],
            setAttribute(name, value) { this.attributes[name] = value },
            removeAttribute(name) { delete this.attributes[name] },
            appendChild(child) { this.children.push(child) },
            getBoundingClientRect() { return { width: 800, height: 600 } }
        }
        const elements = new Map([['.experience', target], ['.explorer', {}], ['.credits', {}]])
        const document = { querySelector: selector => elements.get(selector) }
        const window = {
            location: { search: '?scene=clockwork', hash: initialHash },
            devicePixelRatio: 1, innerHeight: 600, requestAnimationFrame() {}
        }
        const globals = { document, window, console: { error: (...args) => errors.push(args) } }
        class LifecycleStub { on() {} update() {} }
        class Renderer extends LifecycleStub { constructor() { super(); this.instance = { domElement: {} } } }
        class World { update() {} }
        class Stats {
            constructor(active) { this.active = active; created.stats.push(this) }
            update() {}
        }
        class Pane {
            constructor() { this.containerElem_ = { style: {} }; created.panes.push(this) }
        }
        const Experience = load('Experience/Experience.js', {
            './Utils/Time.js': () => LifecycleStub, './Utils/Sizes.js': () => LifecycleStub,
            './Renderer.js': () => Renderer, './Camera.js': () => LifecycleStub, './Navigation.js': () => LifecycleStub
        }, globals).default
        const debugTools = load('Experience/debugTools.js', {
            tweakpane: () => { requests.push('tweakpane'); return { Pane } },
            './Utils/Stats.js': () => { requests.push('stats'); return { __esModule: true, default: Stats } },
            'three/examples/jsm/controls/OrbitControls.js': () => { requests.push('orbit'); return { OrbitControls: class {} } }
        }, globals)
        const sceneRegistry = load('Experience/scenes.js')
        let resolveWorld, worldLoads = 0
        const pendingWorld = new Promise(resolve => { resolveWorld = resolve })
        sceneRegistry.scenes.clockwork.options.loadWorld = () => { worldLoads++; return pendingWorld }
        load('script.js', {
            './style.css': () => ({}), './Experience/Experience.js': () => Experience,
            './Experience/scenes.js': () => sceneRegistry,
            './Experience/debugTools.js': () => debugTools,
            './Experience/Shared/SceneSwitcher.js': () => ({ sceneUrl: id => '?scene=' + id })
        }, globals)

        assert.equal(worldLoads, 1, 'the real scene loader must be waiting on its world')
        assert.equal(Experience.instance, undefined, 'Experience must not be constructed while the world is pending')
        assert.equal(target.attributes['data-scene-state'], 'loading')
        assert.equal(target.attributes['aria-busy'], 'true')
        window.location.hash = pendingHash
        resolveWorld({ default: World })

        const experience = await window.experienceReady
        assert.deepEqual(errors, [], 'startup must not log an error after a hash change')
        assert.ok(experience instanceof Experience, 'readiness must resolve to the real Experience instance')
        assert.equal(experience, window.experience)
        assert.equal(experience, Experience.instance)
        assert.equal(target.attributes['data-scene-state'], 'ready')
        assert.equal(target.attributes['aria-busy'], undefined)
        assert.ok(experience.world instanceof World)
        assert.equal(experience.config.width, 800)
        assert.equal(experience.config.debug, debugEnabled, 'debug must follow the initial hash, not the hash after world loading')
        assert.deepEqual(requests.sort(), debugEnabled ? ['orbit', 'stats', 'tweakpane'] : [])
        assert.equal(created.stats.length, debugEnabled ? 1 : 0)
        assert.equal(created.panes.length, debugEnabled ? 1 : 0)
        assert.equal(experience.stats, created.stats[0])
        assert.equal(experience.debug, created.panes[0])
        if(debugEnabled) {
            assert.equal(experience.stats.active, true)
            assert.equal(experience.debug.containerElem_.style.width, '320px')
        } else {
            assert.equal(experience.debugTools, null)
        }
    })
}

test('entry bootstrap reports a failed route without an unhandled rejection', async () => {
    const target = { attributes: {}, textContent: '', setAttribute(name, value) { this.attributes[name] = value }, removeAttribute() {} }
    const elements = new Map([['.experience', target], ['.explorer', { hidden: false }], ['.credits', { hidden: false }]])
    const document = { querySelector(selector) { return elements.get(selector) || { href: '' } } }
    const errors = [], window = { location: { search: '?scene=clockwork', hash: '' } }
    load('script.js', {
        './style.css': () => ({}), './Experience/Experience.js': () => class { constructor() { throw new Error('should not construct') } },
        './Experience/scenes.js': () => ({ scenes: { clockwork: { title: 'Clock', label: 'Clock', options: {} } }, loadSceneOptions: async () => { throw new Error('chunk unavailable') } }),
        './Experience/debugTools.js': () => ({ loadDebugTools: async () => null }),
        './Experience/Shared/SceneSwitcher.js': () => ({ sceneUrl: id => '?scene=' + id })
    }, { document, window, console: { error: (...args) => errors.push(args) } })
    assert.equal(await window.experienceReady, null)
    assert.equal(target.attributes['data-scene-state'], 'error')
    assert.match(target.textContent, /无法打开/)
    assert.equal(errors.length, 1)
})
