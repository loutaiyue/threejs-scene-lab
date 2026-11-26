const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')

function load(name, globals = {}, imports = {}) {
    const source = transformFileSync(path.join(__dirname, '../src/Experience', `${name}.js`), {
        babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
    }).code
    const module = { exports: {} }
    vm.runInNewContext(source, {
        module, exports: module.exports,
        require: (id) => imports[id] || require(id), ...globals
    })
    return module.exports
}

function deferred() {
    let resolve, reject
    const promise = new Promise((yes, no) => { resolve = yes; reject = no })
    return { promise, resolve, reject }
}

function audioFixture(resume) {
    const contexts = []
    class Parameter {
        constructor() { this.value = 0 }
        cancelAndHoldAtTime() {}
        setTargetAtTime(value) { this.value = value }
    }
    class Node {
        constructor() { this.gain = new Parameter(); this.frequency = new Parameter() }
        connect() {}
        disconnect() { this.disconnected = true }
        start() { this.started = true }
        stop() { this.stopped = true }
    }
    class Context {
        constructor() {
            this.state = 'suspended'
            this.currentTime = 0
            this.sampleRate = 32
            this.destination = {}
            this.nodes = []
            contexts.push(this)
        }
        node() { const node = new Node(); this.nodes.push(node); return node }
        createGain() { return this.node() }
        createBufferSource() { return this.node() }
        createBiquadFilter() { return this.node() }
        createOscillator() { return this.node() }
        createBuffer(channels, length) {
            return { numberOfChannels: channels, getChannelData: () => new Float32Array(length) }
        }
        async resume() { if (resume) await resume(); this.state = 'running' }
        async suspend() { this.state = 'suspended' }
        async close() { this.state = 'closed' }
    }
    const Soundscape = load('Soundscape').default
    let notifications = 0
    const sound = new Soundscape({ AudioContext: Context, onChange() { notifications++ } })
    return { sound, contexts, notifications: () => notifications }
}

test('audio stays uninitialized until a gesture, and muted weather/volume changes never enable it', async () => {
    const { sound, contexts } = audioFixture()
    sound.setMix('rain', 0.6)
    assert.equal(contexts.length, 0)
    assert.equal(sound.enabled, false)
    assert.equal(await sound.toggle(), true)
    assert.equal(sound.master.gain.value, 0.6)
    assert.ok(sound.rainGain.gain.value > 0)
    assert.equal(sound.windGain.gain.value, 0.015)
    await sound.toggle()
    sound.setMix('snow', 0.4)
    assert.equal(sound.master.gain.value, 0)
    assert.equal(sound.rainGain.gain.value, 0)
    assert.ok(sound.windGain.gain.value > 0)
    await sound.toggle()
    sound.setMix('clear', 0)
    assert.equal(sound.enabled, true)
    assert.equal(sound.master.gain.value, 0)
    assert.equal(contexts.length, 1)
    sound.destroy()
})

test('cancelling a pending resume cannot turn sound back on later', async () => {
    const pending = deferred()
    const { sound } = audioFixture(() => pending.promise)
    const play = sound.toggle()
    assert.equal(sound.pending, true)
    assert.equal(sound.master.gain.value, 0)
    await sound.toggle()
    pending.resolve()
    assert.equal(await play, false)
    assert.equal(sound.enabled, false)
    assert.equal(sound.pending, false)
    assert.equal(sound.master.gain.value, 0)
    sound.destroy()
})

test('an older resume rejection cannot disable a newer request', async () => {
    const first = deferred()
    const second = deferred()
    let calls = 0
    const { sound } = audioFixture(() => (++calls === 1 ? first.promise : second.promise))
    const oldPlay = sound.toggle()
    await sound.toggle()
    const newPlay = sound.toggle()
    first.reject(new Error('Old request blocked'))
    await oldPlay
    assert.equal(sound.enabled, true)
    second.resolve()
    assert.equal(await newPlay, true)
    assert.equal(sound.failed, false)
    assert.equal(sound.master.gain.value, 0.35)
    sound.destroy()
})

test('a rejected audio context cleans up and leaves the next gesture usable', async () => {
    let blocked = true
    const { sound, contexts } = audioFixture(() => { if (blocked) throw new Error('Blocked') })
    assert.equal(await sound.toggle(), false)
    assert.equal(sound.failed, true)
    assert.equal(sound.enabled, false)
    assert.equal(contexts[0].state, 'closed')
    assert.ok(contexts[0].nodes.every((node) => node.disconnected))
    blocked = false
    assert.equal(await sound.toggle(), true)
    assert.equal(contexts.length, 2)
    sound.destroy()
})

test('hidden tabs suspend sound; returning resumes only if the user left it enabled', async () => {
    const { sound, contexts } = audioFixture()
    await sound.toggle()
    sound.setHidden(true)
    assert.equal(contexts[0].state, 'suspended')
    assert.equal(sound.master.gain.value, 0)
    sound.setHidden(false)
    await Promise.resolve()
    assert.equal(contexts[0].state, 'running')
    assert.equal(sound.master.gain.value, 0.35)
    sound.setHidden(true)
    await sound.toggle()
    sound.setHidden(false)
    assert.equal(contexts[0].state, 'suspended')
    assert.equal(sound.master.gain.value, 0)
    sound.destroy()
})

test('a hidden tab during pending startup suspends without losing enabled intent, then resumes when visible', async () => {
    const pending = deferred()
    const { sound, contexts } = audioFixture(() => pending.promise)
    const play = sound.toggle()
    pending.resolve()
    // The context has resumed, but toggle's await continuation has not run yet.
    await Promise.resolve()
    assert.equal(contexts[0].state, 'running')
    sound.setHidden(true)
    assert.equal(sound.pending, true)
    assert.equal(sound.enabled, true)
    assert.equal(contexts[0].state, 'suspended')
    assert.equal(await play, true)
    assert.equal(sound.pending, false)
    assert.equal(sound.enabled, true)
    assert.equal(sound.failed, false)
    assert.equal(contexts[0].state, 'suspended')
    assert.equal(sound.master.gain.value, 0)
    sound.setHidden(false)
    await new Promise(setImmediate)
    assert.equal(contexts[0].state, 'running')
    assert.equal(sound.master.gain.value, 0.35)
    sound.destroy()
})

test('returning visible before startup settles resumes a visibility-suspended context', async () => {
    const pending = deferred()
    let resumes = 0
    const { sound, contexts } = audioFixture(() => { resumes++; return pending.promise })
    const play = sound.toggle()
    pending.resolve()
    await Promise.resolve()
    sound.setHidden(true)
    sound.setHidden(false)
    assert.equal(sound.pending, true)
    assert.equal(contexts[0].state, 'suspended')
    assert.equal(await play, true)
    assert.equal(resumes, 2)
    assert.equal(sound.enabled, true)
    assert.equal(sound.failed, false)
    assert.equal(sound.pending, false)
    assert.equal(contexts.length, 1)
    assert.equal(contexts[0].state, 'running')
    assert.equal(sound.master.gain.value, 0.35)
    sound.destroy()
})

test('a resolved resume that stays suspended without a visibility change is still a failure', async () => {
    const { sound, contexts } = audioFixture()
    const play = sound.toggle()
    contexts[0].state = 'suspended'
    assert.equal(await play, false)
    assert.equal(sound.enabled, false)
    assert.equal(sound.failed, true)
    assert.equal(contexts[0].state, 'closed')
    sound.destroy()
})

test('a real pending resume rejection still fails while the page is hidden', async () => {
    const pending = deferred()
    const { sound, contexts } = audioFixture(() => pending.promise)
    const play = sound.toggle()
    sound.setHidden(true)
    pending.reject(new Error('Audio resume blocked'))
    assert.equal(await play, false)
    assert.equal(sound.enabled, false)
    assert.equal(sound.failed, true)
    assert.equal(contexts[0].state, 'closed')
    sound.destroy()
})

test('destroying sound during resume closes all sources and suppresses late UI updates', async () => {
    const pending = deferred()
    const { sound, contexts, notifications } = audioFixture(() => pending.promise)
    const play = sound.toggle()
    const sources = [...sound.sources]
    sound.destroy()
    const before = notifications()
    pending.resolve()
    assert.equal(await play, false)
    assert.equal(notifications(), before)
    assert.ok(sources.every((source) => source.stopped))
    assert.ok(contexts[0].nodes.every((node) => node.disconnected))
    assert.equal(sound.context, null)
})

class Element extends EventTarget {
    constructor() { super(); this.dataset = {}; this.attributes = {}; this.value = ''; this.hidden = true }
    setAttribute(key, value) { this.attributes[key] = value }
}

function environmentFixture(saved, blocked = false) {
    const document = new EventTarget()
    const elements = new Map()
    document.querySelector = (selector) => {
        if (!elements.has(selector)) elements.set(selector, new Element())
        return elements.get(selector)
    }
    const weatherButtons = ['clear', 'rain', 'snow'].map((weather) => {
        const element = new Element(); element.dataset.weather = weather; return element
    })
    document.querySelectorAll = () => weatherButtons
    document.hidden = false
    let stored = saved
    const window = {
        matchMedia: () => ({ matches: false }),
        localStorage: {
            getItem() { if (blocked) throw new Error('Blocked'); return stored },
            setItem(_key, value) { if (blocked) throw new Error('Blocked'); stored = value }
        }
    }
    class Weather {
        setWeather(value) { this.weather = value }
        destroy() { this.destroyed = true }
    }
    class Sound {
        constructor() { this.enabled = false; this.supported = true }
        setMix(weather, volume) { this.weather = weather; this.volume = volume }
        setHidden(value) { this.hidden = value }
        destroy() { this.destroyed = true }
    }
    const Environment = load('RoomEnvironment', { document, window }, {
        './Weather.js': Weather, './Soundscape.js': Sound
    }).default
    const environment = new Environment({})
    return { environment, document, stored: () => JSON.parse(stored), weatherButtons }
}

test('weather and volume restore independently of sound playback, including legacy or invalid saved data', () => {
    const { environment, stored, weatherButtons } = environmentFixture('{"weather":"snow","volume":72,"enabled":true}')
    assert.equal(environment.weather.weather, 'snow')
    assert.equal(environment.sound.volume, 0.72)
    assert.equal(environment.sound.enabled, false)
    assert.equal(weatherButtons[2].attributes['aria-pressed'], 'true')
    assert.deepEqual(stored(), { weather: 'snow', volume: 72 })
    environment.destroy()
    for (const saved of ['null', '{bad', '[]', '{"weather":["rain"],"volume":"90"}']) {
        const { environment } = environmentFixture(saved)
        assert.equal(environment.state.weather, 'clear')
        assert.equal(environment.state.volume, 35)
        environment.destroy()
    }
    const { environment: blocked } = environmentFixture(null, true)
    assert.doesNotThrow(() => blocked.setWeather('rain'))
    assert.equal(blocked.weather.weather, 'rain')
    blocked.setVolume(140)
    assert.equal(blocked.state.volume, 100)
    blocked.setVolume(NaN)
    blocked.setWeather('toString')
    assert.equal(blocked.state.weather, 'rain')
    assert.equal(blocked.state.volume, 100)
    blocked.destroy()
})

test('weather rendering crossfades outside the room, freezes reduced motion and disposes its resources', () => {
    const Weather = load('Weather').default
    const scene = new THREE.Scene()
    const weather = new Weather({ scene, config: { pixelRatio: 1 } })
    const { rain, snow } = weather.layers
    const positions = rain.mesh.geometry.attributes.position
    for (let i = 0; i < positions.count; i++) {
        assert.ok(Math.hypot(positions.getX(i), positions.getZ(i)) >= 8.49)
    }
    weather.setWeather('rain')
    weather.update(0.1, false, false)
    assert.ok(rain.opacity > 0 && rain.opacity < 1)
    weather.setWeather('snow')
    weather.update(0.1, false, false)
    assert.ok(snow.opacity > 0 && rain.opacity > 0)
    const elapsed = weather.elapsed
    weather.update(1, true, false)
    assert.equal(weather.elapsed, elapsed)
    assert.equal(snow.opacity, 1)
    assert.equal(rain.mesh.visible, false)
    weather.update(1, false, true)
    assert.equal(weather.elapsed, elapsed)
    assert.equal(weather.group.visible, false)
    let disposed = 0
    for (const layer of [rain, snow]) {
        layer.mesh.geometry.addEventListener('dispose', () => disposed++)
        layer.mesh.material.addEventListener('dispose', () => disposed++)
    }
    weather.destroy()
    assert.equal(disposed, 4)
    assert.equal(scene.children.length, 0)
})

test('the firefly reward stays locked until discovery is complete and respects reduced motion', () => {
    const button = new Element()
    const announcement = new Element()
    const preference = { matches: false }
    const Fireflies = load('Fireflies', {
        window: { matchMedia: () => preference },
        document: { querySelector: (selector) => selector === '[data-reward]' ? button : announcement, hidden: false }
    }).default
    const scene = new THREE.Scene()
    const fireflies = new Fireflies({ scene, config: { pixelRatio: 1 }, time: { delta: 16 } })
    fireflies.toggle()
    assert.equal(fireflies.enabled, false)
    assert.equal(button.hidden, true)
    fireflies.unlock()
    assert.equal(button.hidden, false)
    fireflies.toggle()
    fireflies.update()
    assert.equal(button.attributes['aria-pressed'], 'true')
    assert.equal(fireflies.mesh.visible, true)
    preference.matches = true
    const elapsed = fireflies.elapsed
    fireflies.update()
    assert.equal(fireflies.elapsed, elapsed)
    fireflies.toggle()
    fireflies.update()
    assert.equal(fireflies.mesh.visible, false)
    fireflies.destroy()
    assert.equal(scene.children.length, 0)
    assert.equal(button.hidden, true)
})
