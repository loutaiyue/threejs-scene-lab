const test = require('node:test')
const assert = require('node:assert/strict')
const vm = require('node:vm')
const path = require('node:path')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

function load(relative, stubs = {}, globals = {}) {
    const filename = path.join(__dirname, '../src/Experience', relative)
    const code = transformFileSync(filename, {
        babelrc: false,
        configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
    }).code
    const module = { exports: {} }
    vm.runInNewContext(code, {
        module, exports: module.exports,
        require: (id) => Object.hasOwn(stubs, id) ? stubs[id] : require(id),
        ...globals
    }, { filename })
    return module.exports
}

const Navigation = load('Navigation.js', { './Experience.js': class {} }, {
    window: { matchMedia: () => ({ matches: true }) }
}).default

function navigation(options, width = 1440, height = 900) {
    const instance = Object.create(Navigation.prototype)
    Object.assign(instance, { options, config: { width, height }, isFocused: false })
    instance.setView()
    instance.resize()
    instance.snapView()
    return instance
}

test('room navigation keeps its original framing when scene options are absent', () => {
    const instance = navigation({})
    assert.equal(instance.initialView.spherical.radius, 38)
    assert.equal(instance.initialView.spherical.phi, Math.PI * 0.35)
    assert.equal(instance.initialView.spherical.theta, -Math.PI * 0.25)
    assert.deepEqual(instance.initialView.target.toArray(), [0, 2, 0])
    assert.equal(instance.view.spherical.limits.theta.max, 0)
    assert.equal(instance.view.spherical.limits.radius.min, 10)
})

test('observatory navigation restores its own overview after focus and portrait resize', () => {
    const instance = navigation({ radius: 27, target: [0, 1.2, 0], phi: 1.22, theta: -0.72, portraitRatio: 1.14, minRadius: 14, maxRadius: 100, thetaLimits: { min: -1.65, max: 0.1 } })
    instance.focusOn({ target: new THREE.Vector3(-3.2, 1.2, 1.5), radius: 18, phi: 1.15, theta: -0.8 })
    assert.equal(instance.isFocused, true)
    assert.equal(instance.view.spherical.smoothed.radius, 18)
    instance.config.width = 390
    instance.config.height = 844
    instance.resize()
    assert.equal(instance.view.spherical.value.radius, 18, 'resize must not interrupt a close-up')
    instance.resetView()
    assert.equal(instance.isFocused, false)
    assert.equal(instance.view.spherical.limits.radius.min, 14)
    assert.equal(instance.view.spherical.value.radius, Math.min(100, 27 * 1.14 / (390 / 844)))
    assert.equal(instance.view.spherical.value.theta, -0.72)
    assert.deepEqual(instance.view.target.smoothed.toArray(), [0, 1.2, 0])
    assert.notEqual(instance.view.target.value, instance.initialView.target)
})

test('procedural scenes start after navigation without requesting original room assets', () => {
    const defaultAssets = [{ name: 'base', items: [] }]
    const assetRequests = []
    const RoomWorld = class {}
    const Resources = class { constructor(groups) { assetRequests.push(groups) } }
    const roomOptions = load('roomScene.js', {
        './World.js': RoomWorld, './Resources.js': Resources, './assets.js': defaultAssets
    }).default
    const stubs = {
        './Utils/Time.js': class {}, './Utils/Sizes.js': class { on() {} },
        './Renderer.js': class {}, './Camera.js': class {}, './Navigation.js': class {}
    }
    const Experience = load('Experience.js', stubs).default
    class Harness extends Experience {
        setConfig() { this.config = {} }
        setStats() {}
        setDebug() {}
        setScene() { this.scene = new THREE.Scene() }
        setCamera(options) { this.cameraOptions = options }
        setRenderer() {}
        setNavigation(options) { this.navigation = options || { room: true } }
        update() {}
    }
    let initialized = false
    class ProceduralWorld {
        constructor() {
            assert.equal(Experience.instance.navigation.radius, 27)
            initialized = true
        }
    }
    const procedural = new Harness({ targetElement: {}, sceneOptions: { WorldClass: ProceduralWorld, assetGroups: [], camera: { fov: 36 }, navigation: { radius: 27 } } })
    assert.equal(initialized, true)
    assert.ok(procedural.world instanceof ProceduralWorld)
    assert.equal(procedural.cameraOptions.fov, 36)
    assert.equal(assetRequests.length, 0)
    Experience.instance = null
    const room = new Harness({ targetElement: {}, sceneOptions: roomOptions })
    assert.ok(room.world instanceof RoomWorld)
    assert.ok(room.resources instanceof Resources)
    assert.equal(room.navigation.room, true)
    assert.equal(assetRequests.length, 1)
    assert.equal(assetRequests[0], defaultAssets)
})

test('the landscape has repeatable, finite geometry and instanced ground cover', () => {
    const Terrain = load('Observatory/Terrain.js').default
    const first = new Terrain()
    const second = new Terrain()
    const firstIsland = first.group.children[0].geometry
    assert.deepEqual(firstIsland.attributes.position.array, second.group.children[0].geometry.attributes.position.array)
    assert.ok([...firstIsland.attributes.position.array, ...firstIsland.attributes.normal.array].every(Number.isFinite))
    firstIsland.computeBoundingBox()
    assert.ok(firstIsland.boundingBox.min.y < -3)
    assert.ok(firstIsland.boundingBox.max.x > 7)
    const grass = first.group.children.find((object) => object.isInstancedMesh)
    assert.equal(grass.count, 110)
    assert.ok([...grass.instanceMatrix.array].every(Number.isFinite))
    for(const terrain of [first, second]) {
        const geometries = new Set()
        const materials = new Set()
        terrain.group.traverse((object) => {
            if(object.geometry) geometries.add(object.geometry)
            if(object.material) materials.add(object.material)
        })
        geometries.forEach((geometry) => geometry.dispose())
        materials.forEach((material) => material.dispose())
    }
})

const Architecture = load('Observatory/Architecture.js').default

test('telescope and dome move together; reduced motion reaches the same pose immediately', () => {
    const architecture = new Architecture()
    const original = architecture.anchors.telescope.clone()
    assert.equal(architecture.setTarget('invalid'), false)
    assert.equal(architecture.target, 'guide')
    architecture.setTarget('moon')
    for(let frame = 0; frame < 180; frame++) architecture.update(1 / 60, false)
    assert.ok(architecture.anchors.telescope.y > original.y + 0.8)
    assert.equal(architecture.dome.rotation.y, architecture.telescopeAzimuth.rotation.y)
    architecture.setTarget('guide')
    architecture.update(0, true)
    assert.ok(architecture.anchors.telescope.distanceTo(original) < 0.00001)
    architecture.update(NaN, false)
    assert.ok(architecture.anchors.telescope.toArray().every(Number.isFinite))
})

test('turning off the path lanterns keeps the station windows warm', () => {
    const architecture = new Architecture()
    const windowColor = architecture.materials.window.color.clone()
    const windowEmission = architecture.materials.window.emissive.clone()
    const lanternEmission = architecture.materials.lamp.emissive.clone()
    architecture.setLights(false)
    assert.equal(architecture.materials.lamp.emissiveIntensity, 0)
    assert.ok(architecture.materials.window.emissiveIntensity > 0)
    assert.equal(architecture.materials.window.color.getHex(), windowColor.getHex())
    assert.equal(architecture.materials.window.emissive.getHex(), windowEmission.getHex())
    assert.ok(architecture._glows.every((object) => !object.visible))
    architecture.setLights(true)
    assert.equal(architecture.materials.lamp.emissive.getHex(), lanternEmission.getHex())
    assert.ok(architecture._glows.every((object) => object.visible))
})

test('the sky drawing and moon remain inside desktop and mobile atlas views', () => {
    const Sky = load('Observatory/Sky.js').default
    for(const [width, height] of [[1440, 900], [390, 844]]) {
        const sky = Object.create(Sky.prototype)
        sky.group = new THREE.Group()
        sky.moon = new THREE.Group()
        sky.starMaterial = { uniforms: { uPixelRatio: { value: 1 } } }
        sky.setConstellations()
        sky.resize(2, width / height)
        sky.group.updateMatrixWorld(true)
        const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 250)
        const target = new THREE.Vector3(-0.8, 3.8, -2.2)
        camera.position.setFromSpherical(new THREE.Spherical(29 * Math.max(1, 0.85 / (width / height)), 1.38, -0.65)).add(target)
        camera.lookAt(target)
        camera.updateMatrixWorld()
        const vertices = sky.constellations.children[0].geometry.attributes.position
        for(let index = 0; index < vertices.count; index++) {
            const point = new THREE.Vector3().fromBufferAttribute(vertices, index).applyMatrix4(sky.constellations.matrixWorld).project(camera)
            assert.ok(Math.abs(point.x) < 0.9, 'constellation must fit horizontally')
            assert.ok(Math.abs(point.y) < 0.8, 'constellation must fit vertically')
            assert.ok(point.z > -1 && point.z < 1)
        }
        const moon = sky.moon.position.clone().project(camera)
        assert.ok(Math.abs(moon.x) < 0.9)
        assert.ok(Math.abs(moon.y) < 0.8)
        assert.equal(sky.starMaterial.uniforms.uPixelRatio.value, 2)
    }
})

function eventSurface() {
    const callbacks = new Map()
    return {
        addEventListener(type, callback) { if(!callbacks.has(type)) callbacks.set(type, new Set()); callbacks.get(type).add(callback) },
        removeEventListener(type, callback) { callbacks.get(type)?.delete(callback) },
        send(type, properties = {}) { for(const callback of callbacks.get(type) || []) callback(properties) }
    }
}
const sceneWindow = eventSurface()
const Observatory = load('Observatory/Observatory.js', {
    '../Experience.js': class {}, '../Shared/disposeGroup.js': load('Shared/disposeGroup.js').default,
    './Architecture.js': class {}, './Terrain.js': class {}, './Sky.js': class {},
    './StarChart.js': class {}, './Hud.js': () => {}
}, { window: sceneWindow }).default

test('each observatory action changes its own scene state and remains reversible', () => {
    const controller = Object.create(Observatory.prototype)
    const calls = []
    const attributes = {}
    Object.assign(controller, {
        isMoonTarget: false, lightsOn: true, chartVisible: false,
        motionQuery: { matches: true },
        architecture: { setTarget: (target) => calls.push(target), update: (...args) => calls.push(args), setLights: (value) => calls.push(value) },
        sky: { setConstellationsVisible: (...args) => calls.push(args) },
        warmLight: { intensity: 0.65 }, status: {},
        actionButton: { setAttribute: (name, value) => { attributes[name] = value } }
    })
    controller.active = { id: 'telescope' }
    controller.act()
    assert.equal(controller.isMoonTarget, true)
    assert.equal(calls[0], 'moon')
    assert.equal(attributes['aria-pressed'], 'true')
    controller.active = { id: 'stars' }
    controller.act()
    assert.equal(controller.chartVisible, true)
    assert.deepEqual(calls.at(-1), [true, true])
    controller.active = { id: 'lantern' }
    controller.act()
    assert.equal(controller.lightsOn, false)
    assert.equal(controller.warmLight.intensity, 0)
    assert.equal(controller.chartVisible, true)
    assert.equal(controller.isMoonTarget, true)
    controller.act()
    assert.equal(controller.lightsOn, true)
    assert.equal(controller.warmLight.intensity, 0.65)
    assert.equal(controller.actionButton.textContent, '关掉引路灯')
})

test('destroying the observatory releases r130 instance buffers and shared GPU resources only once', async () => {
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
    const world = Object.create(Observatory.prototype)
    const counts = { geometry: 0, material: 0, texture: 0, instances: 0, shadow: 0, listener: 0, hud: 0 }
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
    world.destroy()
    assert.deepEqual(instanceAttributes.map((attribute) => attributes.get(attribute) === undefined), [true, true, true], 'r130 must remove instanceMatrix and instanceColor buffers')
    const expected = { geometry: 1, material: 1, texture: 1, instances: 2, shadow: 1, listener: 1, hud: 1 }
    assert.deepEqual(counts, expected)
    assert.equal(info.memory.geometries, 0)
    assert.equal(world.scene.children.length, 0)
    world.destroy()
    assert.deepEqual(counts, expected)
    assert.deepEqual(buffers.map((buffer) => deletedBuffers.filter((deleted) => deleted === buffer).length), [1, 1, 1])
})


test('model taps select the parent item, while drags, multitouch and capture loss cancel selection', () => {
    const controller = Object.create(Observatory.prototype)
    const element = eventSurface()
    element.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 })
    const canvas = {}
    const parent = new THREE.Group()
    parent.userData.observatoryItem = 'telescope'
    const mesh = new THREE.Mesh()
    parent.add(mesh)
    const selections = []
    Object.assign(controller, {
        listeners: [], pointer: new THREE.Vector2(), hitTargets: [parent],
        experience: { targetElement: element, renderer: { instance: { domElement: canvas } }, camera: {} },
        raycaster: { setFromCamera() {}, intersectObjects: () => [{ object: mesh }] },
        select: (id) => selections.push(id)
    })
    controller.setEvents()
    const send = (type, x, extras = {}) => element.send(type, { target: canvas, pointerId: 1, clientX: x, clientY: 50, button: 0, ...extras })
    send('pointerdown', 50); send('pointerup', 50)
    assert.deepEqual(selections, ['telescope'])
    selections.length = 0
    send('pointerdown', 50); send('pointermove', 70); send('pointermove', 50); send('pointerup', 50)
    send('pointerdown', 50); send('pointerdown', 50, { pointerId: 2 }); send('pointerup', 50, { pointerId: 2 }); send('pointerup', 50)
    send('pointerdown', 50); send('lostpointercapture', 50); send('pointerup', 50)
    send('pointerdown', 50, { shiftKey: true }); send('pointerup', 50)
    send('pointerdown', 50); sceneWindow.send('blur'); send('pointerup', 50)
    assert.deepEqual(selections, [])
    controller.listeners.forEach((remove) => remove())
})


test('panning from the umbrella close-up stays within the street scene bounds without jumping back', () => {
    const instance = navigation({
        radius: 27, target: [0, 1.7, 0],
        targetLimits: { x: { min: -6, max: 6 }, y: { min: 0.4, max: 8 }, z: { min: -5, max: 6 } }
    })
    instance.config.smallestSide = 390
    instance.time = { delta: 16 }
    instance.camera = { modes: { default: { instance: new THREE.PerspectiveCamera() } } }
    instance.focusOn({ target: new THREE.Vector3(4.95, 3.21, 3.32), radius: 15 })
    instance.view.pan.x = 2
    instance.update()
    assert.ok(instance.view.target.value.x > 4.8)
    assert.ok(instance.view.target.value.x <= 6)
    assert.equal(instance.view.pan.lengthSq(), 0)
})

test('greenhouse counts a completed watering once across hidden tabs and other controls', () => {
    const document = { hidden: false }
    const World = load('WinterGarden/WinterGarden.js', {
        '../Experience.js': class {}, '../Shared/SceneExploration.js': class {},
        '../Shared/disposeGroup.js': () => {}, './Architecture.js': class {}, './Landscape.js': class {},
        './Plants.js': class {}, './Snowfall.js': class {}, './Hud.js': () => {}
    }, { document }).default
    const world = Object.create(World.prototype)
    const updates = []
    const plants = {
        watering: false,
        startWatering() {
            if(this.watering) return false
            this.watering = true
            return true
        },
        update(seconds, reducedMotion) {
            updates.push([seconds, reducedMotion])
            if(reducedMotion || seconds > 0) this.watering = false
        },
        setLamp(on) { this.lamp = on }
    }
    const architecture = { setVent(open) { this.open = open }, update() {} }
    Object.assign(world, {
        lampOn: true, ventOpen: false, wateredCount: 0, plants, architecture,
        motionQuery: { matches: false }, experience: { time: { delta: 50 } },
        interiorLighting: { visible: true },
        hud: { classList: { toggle() {} } }, exploration: { update() {} },
        snowfall: { update() {} }, refreshActions() {}
    })
    world.act('water')
    world.act('water')
    document.hidden = true
    world.update()
    assert.equal(world.wateredCount, 0)
    assert.equal(plants.watering, true)
    assert.deepEqual(updates, [])
    document.hidden = false
    world.act('lamp')
    world.act('vent')
    assert.equal(plants.lamp, false)
    assert.equal(world.interiorLighting.visible, false)
    assert.equal(architecture.open, true)
    assert.equal(plants.watering, true)
    world.update()
    world.update()
    assert.equal(world.wateredCount, 1)
    world.motionQuery.matches = true
    world.act('water')
    assert.deepEqual(updates.at(-1), [0, true])
    assert.equal(plants.watering, false)
    world.update()
    assert.equal(world.wateredCount, 2)
})
