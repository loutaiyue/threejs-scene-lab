const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

// Execute the application's real methods without requiring WebGL or a browser.
const compiled = new Map()
function loadClass(name, globals = {}, imports = {}) {
    if (!compiled.has(name)) {
        const filename = path.join(__dirname, '../src/Experience', `${name}.js`)
        compiled.set(name, transformFileSync(filename, {
            babelrc: false,
            configFile: false,
            presets: [[require.resolve('@babel/preset-env'), {
                targets: { node: 'current' }, modules: 'commonjs'
            }]]
        }).code)
    }
    const module = { exports: {} }
    vm.runInNewContext(compiled.get(name), {
        module,
        exports: module.exports,
        require: (id) => imports[id] || (id === './Experience.js' ? class Experience {} : require(id)),
        ...globals
    }, { filename: `${name}.js` })
    return module.exports.default
}

function deferred() {
    let resolve, reject
    const promise = new Promise((yes, no) => { resolve = yes; reject = no })
    return { promise, resolve, reject }
}

class Element extends EventTarget {
    constructor(document) {
        super()
        this.document = document
        this.hidden = false
        this.disabled = false
        this.textContent = ''
        this.dataset = {}
        this.attributes = {}
        this.children = []
        const classes = new Set()
        this.classList = {
            add: (name) => classes.add(name),
            remove: (name) => classes.delete(name),
            toggle: (name, enabled) => enabled ? classes.add(name) : classes.delete(name)
        }
    }
    get disabled() { return this._disabled }
    set disabled(value) {
        this._disabled = value
        if (value && this.document?.activeElement === this)
            this.document.activeElement = this.document.body
    }
    focus() {
        if (this.disabled) return
        this.document.activeElement = this
        this.document.dispatchEvent(new Event('focusin'))
    }
    contains(element) { return this === element || this.children.includes(element) }
    matches() { return true }
    setAttribute(name, value) { this.attributes[name] = value }
}

function gestureFixture() {
    const window = new EventTarget()
    const Exploration = loadClass('Exploration', { window })
    const exploration = Object.create(Exploration.prototype)
    exploration.element = new Element()
    exploration.gesture = null
    exploration.pointers = new Set()
    exploration.listeners = []
    const selected = []
    const item = { id: 'coffee' }
    exploration.pick = () => item
    exploration.select = (value) => selected.push(value)
    exploration.setEvents()
    function send(type, values = {}) {
        const event = new Event(type)
        Object.assign(event, {
            pointerId: 1, pointerType: 'mouse', button: 0,
            clientX: 50, clientY: 50, ctrlKey: false, shiftKey: false,
            ...values
        })
        exploration.element.dispatchEvent(event)
    }
    return { exploration, window, selected, item, send }
}

test('a tap selects, but a drag returning to its starting point does not', () => {
    const { send, selected, item } = gestureFixture()
    send('pointerdown')
    send('pointerup', { clientX: 53 })
    assert.deepEqual(selected, [item])

    send('pointerdown')
    send('pointermove', { clientX: 80 })
    send('pointermove', { clientX: 50 })
    send('pointerup')
    assert.equal(selected.length, 1)
})

test('a second touch cancels selection even when neither touch moves', () => {
    const { send, selected, exploration } = gestureFixture()
    send('pointerdown', { pointerType: 'touch' })
    send('pointerdown', { pointerId: 2, pointerType: 'touch' })
    send('pointerup', { pointerId: 2, pointerType: 'touch' })
    send('pointerup', { pointerType: 'touch' })
    assert.equal(selected.length, 0)
    assert.equal(exploration.pointers.size, 0)

    send('pointerdown', { pointerType: 'touch' })
    send('pointerup', { pointerType: 'touch' })
    assert.equal(selected.length, 1)
})

test('cancelled capture, window blur, and pan gestures never select an object', () => {
    const { send, selected, window } = gestureFixture()
    for (const interruption of ['pointercancel', 'lostpointercapture', 'blur']) {
        send('pointerdown')
        if (interruption === 'blur') window.dispatchEvent(new Event('blur'))
        else send(interruption)
        send('pointerup')
    }
    for (const modifiers of [{ button: 2 }, { ctrlKey: true }, { shiftKey: true }]) {
        send('pointerdown', modifiers)
        send('pointerup', modifiers)
    }
    assert.equal(selected.length, 0)
})

const Screen = loadClass('Screen')
function makeScreen(play = async function () { this.paused = false }) {
    const screen = Object.create(Screen.prototype)
    screen.destroyed = false
    screen.playbackRequest = 0
    screen.wantsPlayback = false
    screen.model = {
        element: {
            paused: true,
            play,
            pause() { this.paused = true }
        }
    }
    return screen
}

test('a rejected video play is handled and can be retried by the user', async () => {
    const screen = makeScreen(async () => { throw new Error('Autoplay blocked') })
    assert.equal(await screen.play(), false)
    assert.equal(screen.wantsPlayback, false)
    screen.model.element.play = async function () { this.paused = false }
    assert.equal(await screen.togglePlayback(), true)
    assert.equal(await screen.togglePlayback(), false)
    assert.equal(screen.model.element.paused, true)
})

test('an older rejected play does not cancel a newer playback request', async () => {
    const first = deferred()
    const second = deferred()
    let calls = 0
    const screen = makeScreen(() => (++calls === 1 ? first.promise : second.promise))
    const oldPlay = screen.play()
    screen.pause()
    const newPlay = screen.play()
    first.reject(new Error('Old play interrupted'))
    await oldPlay
    assert.equal(screen.wantsPlayback, true)
    screen.model.element.paused = false
    second.resolve()
    assert.equal(await newPlay, true)
})

function uiFixture(pcScreen = makeScreen(), macScreen = makeScreen()) {
    const document = new EventTarget()
    document.activeElement = null
    const window = new EventTarget()
    const elements = new Map()
    document.querySelector = (selector) => {
        if (!elements.has(selector)) elements.set(selector, new Element(document))
        return elements.get(selector)
    }
    document.querySelectorAll = () => []
    document.body = new Element(document)
    const Exploration = loadClass('Exploration', { document, window })
    const exploration = Object.create(Exploration.prototype)
    Object.assign(exploration, {
        world: { pcScreen, macScreen },
        experience: { config: { width: 1200, height: 800 } },
        navigation: { focusOn() {}, resetView() {} },
        panel: new Element(document),
        actionButton: new Element(document),
        status: new Element(document),
        discovery: new Element(document),
        element: new Element(document),
        listeners: [],
        pointers: new Set(),
        active: null,
        selectionVersion: 0,
        visited: new Set()
    })
    exploration.panel.children.push(exploration.actionButton)
    exploration.items = ['screen', 'coffee', 'chair'].map((id) => ({
        id,
        title: id,
        category: id,
        description: id,
        button: new Element(document),
        view: { target: new THREE.Vector3(), radius: 12 }
    }))
    exploration.navButtons = exploration.items.map(({ id }) => {
        const button = new Element(document)
        button.dataset.object = id
        return button
    })
    return { exploration, document, window, pcScreen, macScreen }
}

test('opening a hotspot moves focus to the action, and closing returns it to its nav button', () => {
    const { exploration, document } = uiFixture()
    exploration.items[1].button.focus()
    exploration.select(exploration.items[1])
    assert.equal(document.activeElement, exploration.actionButton)
    assert.equal(exploration.panel.hidden, false)
    exploration.reset()
    assert.equal(document.activeElement, exploration.navButtons[1])
    assert.equal(exploration.panel.hidden, true)
})

test('room resize reframes the active close-up without repeating selection side effects', () => {
    const imports = Object.fromEntries([
        'Baked', 'GoogleLeds', 'LoupedeckButtons', 'CoffeeSteam', 'TopChair',
        'ElgatoLight', 'BouncingLogo', 'Screen', 'Exploration', 'Ambience',
        'RoomEnvironment', 'Fireflies'
    ].map((name) => [`./${name}.js`, class {}]))
    const World = loadClass('World', {}, imports)
    const world = Object.create(World.prototype)
    world.resize() // Resources may still be loading.

    const { exploration, document } = uiFixture()
    world.exploration = exploration
    const views = []
    exploration.navigation.focusOn = (view) => views.push(view)
    const screen = exploration.items[0]
    screen.view.target.set(0.3, 3.1, -4)
    exploration.navButtons[0].focus()
    exploration.select(screen)
    assert.equal(views.at(-1).radius, 12)
    assert.equal(views.at(-1).target.y, 3.1)

    exploration.status.textContent = 'Playback is pending'
    exploration.actionButton.disabled = true
    exploration.navButtons[2].focus()
    const version = exploration.selectionVersion
    const returnFocus = exploration.returnFocus
    const visited = [...exploration.visited]
    Object.assign(exploration.experience.config, { width: 390, height: 844 })
    world.resize()
    assert.equal(views.at(-1).radius, 21.6)
    assert.ok(Math.abs(views.at(-1).target.y - 2.4) < 1e-12)
    assert.equal(exploration.active, screen)
    assert.equal(exploration.selectionVersion, version)
    assert.deepEqual([...exploration.visited], visited)
    assert.equal(exploration.status.textContent, 'Playback is pending')
    assert.equal(exploration.actionButton.disabled, true)
    assert.equal(document.activeElement, exploration.navButtons[2])
    assert.equal(exploration.returnFocus, returnFocus)
    assert.equal(exploration.panel.hidden, false)
    assert.equal(screen.view.radius, 12)
    assert.equal(screen.view.target.y, 3.1)

    world.resize()
    assert.equal(views.at(-1).radius, 21.6)
    Object.assign(exploration.experience.config, { width: 1200, height: 800 })
    world.resize()
    assert.equal(views.at(-1).radius, 12)
    assert.equal(views.at(-1).target.y, 3.1)

    exploration.reset()
    const count = views.length
    world.resize()
    assert.equal(views.length, count)
    assert.equal(exploration.panel.hidden, true)
    assert.equal(exploration.active, null)
})

test('clicking a lamp toggles it without moving the camera or changing exploration progress', () => {
    const { exploration } = uiFixture()
    let lightOn = true
    exploration.navigation.focusOn = () => { throw new Error('Lamp must not move the camera') }
    const lamp = { activate() { lightOn = !lightOn } }
    exploration.select(lamp)
    assert.equal(lightOn, false)
    assert.equal(exploration.active, null)
    assert.equal(exploration.visited.size, 0)
    exploration.select(lamp)
    assert.equal(lightOn, true)
})

test('the reward unlocks only after discovering every object; revisits do not count twice', () => {
    const { exploration } = uiFixture()
    let unlocked = false
    exploration.world.fireflies = { unlock() { unlocked = true } }
    exploration.select(exploration.items[0])
    exploration.select(exploration.items[0])
    exploration.select(exploration.items[1])
    assert.equal(unlocked, false)
    exploration.select(exploration.items[2])
    assert.equal(unlocked, true)
    assert.equal(exploration.visited.size, 3)
})

test('the screen action plays and pauses both screens together', async () => {
    const { exploration, pcScreen, macScreen } = uiFixture()
    exploration.navButtons[0].focus()
    exploration.select(exploration.items[0])
    await exploration.act()
    assert.equal(pcScreen.model.element.paused, false)
    assert.equal(macScreen.model.element.paused, false)
    assert.equal(exploration.actionButton.disabled, false)
    await exploration.act()
    assert.equal(pcScreen.model.element.paused, true)
    assert.equal(macScreen.model.element.paused, true)
})

test('a completed screen action restores its displaced focus so Escape returns to navigation', async () => {
    const pending = deferred()
    const screen = makeScreen(async function () { await pending.promise; this.paused = false })
    const { exploration, document, window } = uiFixture(screen)
    exploration.setEvents()
    exploration.navButtons[0].focus()
    exploration.select(exploration.items[0])
    const action = exploration.act()
    assert.equal(exploration.actionButton.disabled, true)
    assert.equal(document.activeElement, document.body)
    pending.resolve()
    await action
    assert.equal(exploration.actionButton.disabled, false)
    assert.equal(document.activeElement, exploration.actionButton)
    const escape = new Event('keydown')
    escape.key = 'Escape'
    window.dispatchEvent(escape)
    assert.equal(exploration.active, null)
    assert.equal(document.activeElement, exploration.navButtons[0])
})

test('a pending screen action never takes focus back after the user moves it', async () => {
    for (const returnToBody of [false, true]) {
        const pending = deferred()
        const { exploration, document } = uiFixture(makeScreen(() => pending.promise))
        exploration.navButtons[0].focus()
        exploration.select(exploration.items[0])
        const action = exploration.act()
        exploration.navButtons[1].focus()
        if (returnToBody) document.body.focus()
        const focus = document.activeElement
        pending.resolve()
        await action
        assert.equal(document.activeElement, focus)
        assert.equal(exploration.actionButton.disabled, false)
    }
})

test('an obsolete screen action never restores focus after a newer selection', async () => {
    const pending = deferred()
    const { exploration, document } = uiFixture(makeScreen(() => pending.promise))
    exploration.navButtons[0].focus()
    exploration.select(exploration.items[0])
    const action = exploration.act()
    exploration.reset()
    exploration.select(exploration.items[0])
    document.body.focus()
    pending.resolve()
    await action
    assert.equal(document.activeElement, document.body)
    assert.equal(exploration.actionButton.disabled, false)
})

test('video rejection leaves the action usable and reports the failed playback', async () => {
    const blocked = () => { throw new Error('Playback blocked') }
    const { exploration } = uiFixture(makeScreen(blocked), makeScreen(blocked))
    exploration.navButtons[0].focus()
    exploration.select(exploration.items[0])
    await exploration.act()
    assert.equal(exploration.actionButton.disabled, false)
    assert.match(exploration.status.textContent, /无法播放/)
    assert.match(exploration.actionButton.textContent, /继续播放/)
})

test('a pending screen action cannot overwrite a newer selection of the same screen', async () => {
    const pending = deferred()
    const screen = makeScreen(() => pending.promise)
    const { exploration } = uiFixture(screen, makeScreen())
    exploration.navButtons[0].focus()
    exploration.select(exploration.items[0])
    const action = exploration.act()
    assert.equal(exploration.actionButton.disabled, true)
    exploration.reset()
    exploration.select(exploration.items[0])
    const currentStatus = exploration.status.textContent
    pending.reject(new Error('Playback blocked'))
    await action
    assert.equal(exploration.status.textContent, currentStatus)
    assert.equal(exploration.actionButton.disabled, false)
})
