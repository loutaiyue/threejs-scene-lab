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
    vm.runInNewContext(code, { module, exports: module.exports, URL,
        require: (id) => Object.hasOwn(imports, id) ? imports[id] : require(id), ...globals
    }, { filename })
    return module.exports
}

const Ocean = load('TidePost/Ocean.js').default

test('tide levels stay finite, converge without overshooting and freeze in reduced motion', () => {
    const ocean = new Ocean()
    assert.equal(ocean.level, -0.25)
    ocean.setHighTide(true)
    for(let frame = 0; frame < 160; frame++) {
        ocean.update(0.06, false)
        assert.ok(ocean.level >= -0.25 && ocean.level <= 0.2)
    }
    assert.equal(ocean.level, 0.2)
    assert.equal(ocean.material.uniforms.uLevel.value, ocean.level)
    assert.ok(ocean.volume.scale.y > 1)
    const elapsed = ocean.elapsed
    ocean.setHighTide(false)
    ocean.update(0.016, true)
    assert.equal(ocean.level, -0.25)
    assert.equal(ocean.elapsed, elapsed)
    assert.equal(ocean.hitTarget.position.y, ocean.level + 0.06)
    assert.equal(ocean.anchor.y, ocean.level + 0.16)
    ocean.update(NaN, false)
    assert.ok(Number.isFinite(ocean.level) && Number.isFinite(ocean.elapsed))
    ocean.setHighTide(true, true)
    assert.equal(ocean.level, 0.2)
    assert.equal(ocean.material.uniforms.uLevel.value, 0.2)
    ocean.group.traverse((object) => {
        if(object.geometry) assert.ok([...object.geometry.attributes.position.array].every(Number.isFinite))
    })
})

class Element {
    constructor() { this.events = new Map(); this.attributes = {}; this.hidden = false; this.disabled = false; this.textContent = ''; this.classes = new Set(); this.classList = { add: (value) => this.classes.add(value), remove: (value) => this.classes.delete(value) } }
    addEventListener(type, fn) { if(!this.events.has(type)) this.events.set(type, new Set()); this.events.get(type).add(fn) }
    removeEventListener(type, fn) { this.events.get(type)?.delete(fn) }
    send(type, args = {}) { for(const fn of this.events.get(type) || []) fn(args) }
    setAttribute(name, value) { this.attributes[name] = value }
    removeAttribute(name) { delete this.attributes[name] }
    focus() { this.focused = true }
    remove() { this.removed = true }
    getBoundingClientRect() { return { left: 0, top: 0, width: 1200, height: 800 } }
}

function explorationFixture() {
    const window = new Element()
    const SceneExploration = load('Shared/SceneExploration.js', { window }).default
    const entries = new Map()
    const hud = new Element()
    for(const name of ['panel', 'title', 'category', 'description', 'action', 'status']) entries.set('[data-tide-' + name + ']', new Element())
    const items = ['mail', 'beacon', 'tide'].map((id, index) => ({
        id, anchor: new THREE.Vector3(index, 2, index), meshes: new THREE.Group(),
        title: id + ' title', category: id + ' category', description: id + ' description',
        view: { radius: 12, phi: 1.1, theta: -0.6 }
    }))
    for(const item of items) {
        for(const type of ['marker', 'focus']) entries.set('[data-tide-' + type + '="' + item.id + '"]', new Element())
    }
    const summary = new Element()
    const switcher = { open: false, querySelector: () => summary }
    hud.querySelector = (selector) => selector === '.scene-switcher' ? switcher : entries.get(selector)
    const reset = new Element()
    hud.querySelectorAll = () => [reset]
    const canvas = new Element()
    const camera = new THREE.PerspectiveCamera(36, 1.5, 0.1, 200)
    camera.position.set(-20, 15, 20); camera.lookAt(0, 2, 0); camera.updateMatrixWorld()
    const focusViews = [], actions = []
    let resets = 0
    const experience = {
        targetElement: new Element(), renderer: { instance: { domElement: canvas } }, camera: { instance: camera },
        config: { width: 1200, height: 800 },
        navigation: { focusOn: (view) => focusViews.push(view), resetView: () => resets++ }
    }
    const explorer = new SceneExploration({ experience, hud, prefix: 'tide', items, onAction: (id) => actions.push(id) })
    return { explorer, experience, window, hud, canvas, items, actions, focusViews, resets: () => resets, switcher, summary }
}

test('shared scene details focus the action, adapt portrait views and return focus to navigation', () => {
    const { explorer, items, focusViews, experience, resets } = explorationFixture()
    explorer.select('mail')
    assert.equal(explorer.active.id, 'mail')
    assert.equal(explorer.title.textContent, 'mail title')
    assert.equal(explorer.panel.hidden, false)
    assert.equal(explorer.actionButton.focused, true)
    assert.notEqual(focusViews[0].target, items[0].anchor)
    experience.config.width = 390; experience.config.height = 844
    explorer.resize()
    assert.ok(focusViews.at(-1).radius > 12)
    explorer.reset()
    assert.equal(explorer.active, null)
    assert.equal(explorer.panel.hidden, true)
    assert.equal(items[0].nav.focused, true)
    assert.equal(resets(), 1)
})

test('Escape closes the scene menu before the detail, and disabled actions cannot send a second letter', () => {
    const { explorer, window, switcher, summary, actions } = explorationFixture()
    explorer.select('mail')
    explorer.actionButton.disabled = true
    explorer.actionButton.send('click')
    assert.deepEqual(actions, [])
    explorer.actionButton.disabled = false
    explorer.actionButton.send('click')
    assert.deepEqual(actions, ['mail'])
    switcher.open = true
    window.send('keydown', { key: 'Escape' })
    assert.equal(switcher.open, false)
    assert.equal(summary.focused, true)
    assert.equal(explorer.active.id, 'mail')
    window.send('keydown', { key: 'Escape' })
    assert.equal(explorer.active, null)
})

test('model taps resolve the parent item while drags, multi-touch and lost capture cancel picking', () => {
    const { explorer, experience, canvas, items } = explorationFixture()
    const mesh = new THREE.Mesh()
    items[0].meshes.add(mesh)
    explorer.raycaster.intersectObjects = () => [{ object: mesh }]
    const send = (type, x, extras = {}) => experience.targetElement.send(type, { target: canvas, pointerId: 1, clientX: x, clientY: 100, button: 0, ...extras })
    send('pointerdown', 100); send('pointerup', 100)
    assert.equal(explorer.active.id, 'mail')
    explorer.reset()
    send('pointerdown', 100); send('pointermove', 120); send('pointermove', 100); send('pointerup', 100)
    send('pointerdown', 100); send('pointerdown', 100, { pointerId: 2 }); send('pointerup', 100, { pointerId: 2 }); send('pointerup', 100)
    send('pointerdown', 100); send('lostpointercapture', 100); send('pointerup', 100)
    assert.equal(explorer.active, null)
    explorer.destroy()
    explorer.destroy()
    assert.equal(explorer.hud.removed, true)
    assert.ok([...experience.targetElement.events.values()].every((items) => items.size === 0))
})

const TidePost = load('TidePost/TidePost.js', {}, {
    '../Experience.js': class {}, '../Shared/SceneExploration.js': class {},
    '../Shared/disposeGroup.js': () => {}, './Architecture.js': class {}, './Harbor.js': class {},
    './Ocean.js': class {}, './Hud.js': () => {}
}).default

test('mail, beacon and tide actions are independent and reduced motion updates sea and boat together', () => {
    const world = Object.create(TidePost.prototype)
    const calls = []
    Object.assign(world, {
        destroyed: false, highTide: false, beaconOn: true, mailCount: 0, mailCooldown: 0,
        motionQuery: { matches: true }, summary: {},
        architecture: { sendMail: () => calls.push('mail'), update: () => {} },
        harbor: { setBeacon: (value) => calls.push(['beacon', value]), setTide: (value) => calls.push(['boat', value]), update: () => {} },
        ocean: { level: -0.25, setHighTide(value) { this.level = value ? 0.2 : -0.25 } },
        beaconLight: { intensity: 0.75 },
        exploration: { status: {}, active: { id: 'mail' }, actionButton: new Element() }
    })
    world.act('mail')
    assert.equal(world.mailCount, 1)
    assert.equal(world.mailCooldown, 0)
    assert.equal(world.highTide, false)
    world.exploration.active.id = 'beacon'
    world.act('beacon')
    assert.equal(world.beaconOn, false)
    assert.equal(world.beaconLight.intensity, 0)
    world.exploration.active.id = 'tide'
    world.act('tide')
    assert.equal(world.highTide, true)
    assert.deepEqual(calls.at(-1), ['boat', 0.2])
    assert.equal(world.beaconOn, false)
    assert.equal(world.mailCount, 1)
    world.act('tide')
    assert.equal(world.highTide, false)
    assert.deepEqual(calls.at(-1), ['boat', -0.25])
})

test('shared group disposal releases reused geometry, materials and textures only once', () => {
    const disposeGroup = load('Shared/disposeGroup.js').default
    const group = new THREE.Group(), scene = new THREE.Scene()
    const geometry = new THREE.BoxGeometry(), texture = new THREE.Texture()
    const material = new THREE.MeshBasicMaterial({ map: texture })
    const counts = { geometry: 0, material: 0, texture: 0 }
    geometry.addEventListener('dispose', () => counts.geometry++)
    material.addEventListener('dispose', () => counts.material++)
    texture.addEventListener('dispose', () => counts.texture++)
    group.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material))
    scene.add(group)
    disposeGroup(group)
    assert.deepEqual(counts, { geometry: 1, material: 1, texture: 1 })
    assert.equal(scene.children.length, 0)
})


function canvasDocument() {
    const context = new Proxy({}, { get: (target, name) => target[name] || (name === 'measureText' ? () => ({ width: 12 }) : name === 'createLinearGradient' || name === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}) })
    return { createElement: () => ({ width: 0, height: 0, getContext: () => context }) }
}

test('mail physically enters the slot, raises a flag and can be delivered again without waiting in reduced motion', () => {
    const Architecture = load('TidePost/Architecture.js', { document: canvasDocument() }).default
    const building = new Architecture()
    const original = building._letter.position.clone()
    building.sendMail()
    assert.equal(building.sending, true)
    building.update(1.1, false)
    assert.ok(building._letter.position.z < original.z)
    assert.ok(building._slotFlap.rotation.x > 0)
    building.update(2, false)
    assert.equal(building.sending, false)
    assert.equal(building.delivered, true)
    assert.equal(building.sentCount, 1)
    assert.equal(building._receipt.visible, true)
    building.sendMail(); building.update(0, true)
    assert.equal(building.sentCount, 2)
    assert.equal(building.sending, false)
    const elapsed = building._idleTime
    building.update(0, true)
    assert.equal(building._idleTime, elapsed)
    assert.ok(building.anchors.mail.toArray().every(Number.isFinite))
    building.group.traverse((object) => {
        if(object.geometry) assert.ok([...object.geometry.attributes.position.array].every(Number.isFinite))
    })
})

test('the rowboat follows bounded tides and its mooring remains finite; disabling the beacon stops its optic', () => {
    const Harbor = load('TidePost/Harbor.js').default
    const harbor = new Harbor()
    harbor.setTide(-0.25); harbor.update(0, true)
    const low = harbor._boatGroup.position.y
    harbor.setTide(0.2); harbor.update(0, true)
    assert.ok(Math.abs(harbor._boatGroup.position.y - low - 0.45) < 0.00001)
    const high = harbor._boatGroup.position.y
    harbor.setTide(NaN)
    assert.equal(harbor._boatGroup.position.y, high)
    harbor.setTide(100)
    assert.equal(harbor.tideHeight, 0.2)
    harbor.setBeacon(false)
    assert.equal(harbor.materials.optic.emissiveIntensity, 0)
    assert.equal(harbor._glowGroup.visible, false)
    const angle = harbor._optic.rotation.y
    harbor.update(0.06, false)
    assert.equal(harbor._optic.rotation.y, angle)
    harbor.setBeacon(true)
    harbor.update(0.06, false)
    assert.ok(harbor._optic.rotation.y > angle)
    harbor.group.traverse((object) => {
        if(object.geometry) assert.ok([...object.geometry.attributes.position.array].every(Number.isFinite))
    })
    assert.ok(harbor.anchors.beacon.z > 2)
    assert.ok(harbor.hitTargets.beacon.isGroup)
})

test('dynamic mooring ropes keep outward winding and expose their near side at low and high tide', () => {
    const Harbor = load('TidePost/Harbor.js').default
    const harbor = new Harbor()
    const probes = [], expected = []
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
    const face = new THREE.Vector3(), normal = new THREE.Vector3()
    assert.equal(harbor._moorings.length, 2)
    for(const tide of [-0.25, 0.2]) {
        harbor.setTide(tide)
        harbor.update(0, true)
        for(const { mesh, curve, segments, sides } of harbor._moorings) {
            const { index, attributes: { position, normal: normals } } = mesh.geometry
            assert.equal(mesh.material.side, THREE.FrontSide)
            let outwardTriangles = 0
            for(let offset = 0; offset < index.count; offset += 3) {
                const vertices = [index.getX(offset), index.getX(offset + 1), index.getX(offset + 2)]
                a.fromBufferAttribute(position, vertices[0])
                b.fromBufferAttribute(position, vertices[1]).sub(a)
                c.fromBufferAttribute(position, vertices[2]).sub(a)
                face.crossVectors(b, c).normalize()
                if(vertices.every((vertex) => face.dot(normal.fromBufferAttribute(normals, vertex)) > 0.8)) outwardTriangles++
            }
            const center = curve.getPoint(0.5).applyMatrix4(mesh.matrixWorld)
            const radial = new THREE.Vector3().fromBufferAttribute(normals, segments / 2 * (sides + 1)).transformDirection(mesh.matrixWorld)
            const ray = new THREE.Raycaster(center.clone().addScaledVector(radial, 0.1), radial.clone().negate())
            const hit = ray.intersectObject(mesh, false)[0]
            const probe = { tide, rope: mesh.name, triangles: index.count / 3, outwardTriangles, firstHit: hit ? Number(hit.distance.toFixed(3)) : null }
            probes.push(probe)
            expected.push({ ...probe, triangles: 288, outwardTriangles: 288, firstHit: 0.081 })
        }
    }
    load('Shared/disposeGroup.js').default(harbor.group)
    assert.deepEqual(probes, expected)
})

test('hidden pages preserve an unfinished delivery and thaw without skipping its cooldown', () => {
    const document = { hidden: true }
    const World = load('TidePost/TidePost.js', { document }, {
        '../Experience.js': class {}, '../Shared/SceneExploration.js': class {},
        '../Shared/disposeGroup.js': () => {}, './Architecture.js': class {}, './Harbor.js': class {},
        './Ocean.js': class {}, './Hud.js': () => {}
    }).default
    const world = Object.create(World.prototype)
    const updates = []
    Object.assign(world, {
        destroyed: false, mailCooldown: 2.7, motionQuery: { matches: false },
        experience: { time: { delta: 60 } },
        architecture: { update: (delta) => updates.push(delta) },
        ocean: { level: -0.25, update: () => {} },
        harbor: { setTide: () => {}, update: () => {} },
        exploration: { update: () => {}, active: null }, refreshActions() {}
    })
    world.update()
    assert.deepEqual(updates, [])
    assert.equal(world.mailCooldown, 2.7)
    document.hidden = false
    world.update()
    assert.deepEqual(updates, [0.06])
    assert.equal(world.mailCooldown, 2.7 - 0.06)
})
