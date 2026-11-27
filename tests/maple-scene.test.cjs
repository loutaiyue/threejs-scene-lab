const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

function load(relative, imports = {}, globals = {}) {
    const filename = path.join(__dirname, '../src/Experience', relative)
    const code = transformFileSync(filename, {
        babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
    }).code
    const module = { exports: {} }
    vm.runInNewContext(code, { module, exports: module.exports, URL,
        require: (id) => Object.hasOwn(imports, id) ? imports[id] : require(id), ...globals
    }, { filename })
    return module.exports
}

function fixture() {
    const document = { hidden: false, body: {} }
    document.activeElement = document.body
    const window = { matchMedia: () => ({ matches: false }) }
    const disposeGroup = load('Shared/disposeGroup.js').default
    const MapleStation = load('MapleStation/MapleStation.js', {
        '../Experience.js': class {}, '../Shared/SceneExploration.js': class {},
        '../Shared/disposeGroup.js': disposeGroup, './Railway.js': class {}, './Tram.js': class {},
        './Station.js': class {}, './Landscape.js': class {}, './Hud.js': () => {}
    }, { document, window }).default
    const calls = []
    const actionButton = {
        disabled: false, textContent: '', attributes: {},
        setAttribute(name, value) { this.attributes[name] = value },
        removeAttribute(name) { delete this.attributes[name] },
        focus() { document.activeElement = this }
    }
    const world = Object.create(MapleStation.prototype)
    Object.assign(world, {
        destroyed: false, lampsOn: true, boardOpen: false, motionQuery: { matches: false },
        summary: { textContent: '' }, root: new THREE.Group(),
        lampLighting: new THREE.Group(),
        experience: { time: { delta: 16 }, navigation: { focusOn: () => {} } },
        hud: { classList: { toggle: () => {} } },
        station: {
            setLamps: (value) => calls.push(['lamps', value]),
            setBoard: (value) => calls.push(['board', value]),
            update: (delta, reduced) => calls.push(['station-update', delta, reduced])
        },
        tram: {
            running: false, tripCount: 0,
            depart() { if(this.running) return false; this.running = true; calls.push('depart'); return true },
            update(delta, reduced) {
                calls.push(['tram-update', delta, reduced])
                if(this.running && (reduced || delta >= 0.06)) { this.running = false; this.tripCount++ }
            }
        },
        exploration: {
            active: { id: 'tram' }, actionButton, status: { textContent: '' },
            update: () => calls.push('markers'), resize: () => calls.push('resize'),
            destroy: () => calls.push('exploration-destroy')
        }
    })
    return { world, calls, document, actionButton }
}

test('maple station departure, lamps and route board are independent and reversible', () => {
    const { world, calls, actionButton } = fixture()
    world.act('tram')
    assert.equal(world.tram.running, true)
    assert.equal(actionButton.disabled, true)
    world.act('tram')
    assert.equal(calls.filter((value) => value === 'depart').length, 1)
    world.exploration.active = { id: 'lamp' }
    world.act('lamp')
    assert.equal(world.lampsOn, false)
    assert.equal(world.lampLighting.visible, false)
    assert.equal(world.tram.running, true)
    assert.equal(world.boardOpen, false)
    assert.equal(actionButton.disabled, false)
    assert.equal(actionButton.attributes['aria-pressed'], 'false')
    world.exploration.active = { id: 'board' }
    world.act('board')
    assert.equal(world.boardOpen, true)
    assert.equal(world.tram.running, true)
    world.act('board')
    world.exploration.active = { id: 'lamp' }
    world.act('lamp')
    assert.equal(world.boardOpen, false)
    assert.equal(world.lampsOn, true)
    assert.equal(world.lampLighting.visible, true)
})

test('hidden pages preserve a journey and returning completes it once without stealing focus', () => {
    const { world, calls, document, actionButton } = fixture()
    document.activeElement = actionButton
    world.act('tram')
    document.activeElement = document.body
    const initialUpdates = calls.filter((value) => Array.isArray(value) && value[0] === 'tram-update').length
    document.hidden = true
    world.experience.time.delta = 8000
    world.update()
    assert.equal(world.tram.running, true)
    assert.equal(world.tram.tripCount, 0)
    assert.equal(calls.filter((value) => Array.isArray(value) && value[0] === 'tram-update').length, initialUpdates)
    document.hidden = false
    world.update()
    assert.equal(world.tram.running, false)
    assert.equal(world.tram.tripCount, 1)
    assert.equal(actionButton.disabled, false)
    assert.equal(document.activeElement, actionButton)
    world.update()
    assert.equal(world.tram.tripCount, 1)
    world.act('tram')
    const otherButton = {}
    document.activeElement = otherButton
    world.update()
    assert.equal(document.activeElement, otherButton)
    assert.equal(world.tram.tripCount, 2)
    world.resize()
    assert.ok(calls.includes('resize'))
})

test('journey completion does not invent focus when the action was not focused at departure', () => {
    const { world, document } = fixture()
    assert.equal(document.activeElement, document.body)
    world.act('tram')
    world.experience.time.delta = 60
    world.update()
    assert.equal(world.tram.tripCount, 1)
    assert.equal(document.activeElement, document.body)
})

test('reduced motion finishes immediately, invalid delta is inert, and cleanup is idempotent', () => {
    const { world, calls, document } = fixture()
    world.motionQuery.matches = true
    world.act('tram')
    assert.equal(world.tram.running, false)
    assert.equal(world.tram.tripCount, 1)
    assert.equal(world.exploration.actionButton.disabled, false)
    world.exploration.active = { id: 'board' }
    world.act('board')
    assert.ok(calls.some((entry) => Array.isArray(entry) && entry[0] === 'station-update' && entry[2] === true))
    world.experience.time.delta = NaN
    world.update()
    assert.ok(calls.some((entry) => Array.isArray(entry) && entry[0] === 'tram-update' && entry[1] === 0))
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial(), 2)
    world.root.add(mesh)
    new THREE.Scene().add(world.root)
    let instances = 0, geometry = 0, material = 0
    mesh.addEventListener('dispose', () => instances++)
    mesh.geometry.addEventListener('dispose', () => geometry++)
    mesh.material.addEventListener('dispose', () => material++)
    world.destroy()
    world.destroy()
    assert.equal(instances, 1)
    assert.equal(geometry, 1)
    assert.equal(material, 1)
    assert.equal(world.root.parent, null)
    assert.equal(calls.filter((value) => value === 'exploration-destroy').length, 1)
    const length = calls.length
    world.update()
    world.resize()
    world.act('lamp')
    assert.equal(calls.length, length)
    assert.equal(document.activeElement, document.body)
})

test('procedural maple world constructs shared exploration without requesting room assets', () => {
    const scene = new THREE.Scene()
    const experience = {
        scene, config: { width: 1365, height: 900 }, time: { delta: 16 },
        renderer: { instance: { shadowMap: {} } },
        targetElement: { appendChild(element) { this.child = element } }
    }
    const document = { body: {}, activeElement: {} }
    const summary = { textContent: '' }
    const hud = { querySelector: () => summary, classList: { toggle() {} } }
    const groupClass = class { constructor() { this.group = new THREE.Group() } }
    class Tram extends groupClass {
        constructor(railway) { super(); this.railway = railway; this.anchor = new THREE.Vector3(-3, 2, 4); this.hitTarget = this.group; this.running = false; this.tripCount = 0 }
    }
    class Station extends groupClass {
        constructor() {
            super(); this.anchors = { lamp: new THREE.Vector3(2, 3, 2), board: new THREE.Vector3(-1, 2, 1) }
            this.hitTargets = { lamp: new THREE.Group(), board: new THREE.Group() }
            this.lightPositions = [new THREE.Vector3(2, 3, 2), new THREE.Vector3(-2, 3, 2)]
        }
    }
    class Exploration {
        constructor(options) { Object.assign(this, options); this.active = null; this.listened = [] }
        listen(...args) { this.listened.push(args) }
    }
    const MapleStation = load('MapleStation/MapleStation.js', {
        '../Experience.js': class { constructor() { return experience } },
        '../Shared/SceneExploration.js': Exploration, '../Shared/disposeGroup.js': () => {},
        './Railway.js': groupClass, './Tram.js': Tram, './Station.js': Station, './Landscape.js': groupClass,
        './Hud.js': () => hud
    }, { document, window: { matchMedia: () => ({ matches: false }) } }).default
    const world = new MapleStation()
    assert.equal(experience.targetElement.child, hud)
    assert.equal(world.root.parent, scene)
    assert.equal(world.tram.railway, world.railway)
    assert.equal(world.exploration.prefix, 'maple')
    assert.deepEqual(Array.from(world.exploration.items, (item) => item.id), ['tram', 'lamp', 'board'])
    assert.equal(world.exploration.items[0].anchor, world.tram.anchor)
    assert.equal(world.lampLighting.children.filter((child) => child.isPointLight).length, 2)
    assert.equal(experience.renderer.instance.shadowMap.enabled, true)
    assert.equal(world.destroyed, false)
    assert.equal(world.lampsOn, true)
    assert.equal(world.boardOpen, false)
})
