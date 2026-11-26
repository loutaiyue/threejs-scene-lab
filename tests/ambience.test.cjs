const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')
const THREE = require('three')
const { gsap } = require('gsap')

const source = transformFileSync(path.join(__dirname, '../src/Experience/Ambience.js'), {
    babelrc: false, configFile: false,
    presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
}).code

class Element extends EventTarget {
    constructor(document) {
        super()
        this.document = document
        this.dataset = {}
        this.attributes = {}
        this.hidden = true
        this.children = new Map()
        this.classList = { toggle() {}, remove() {} }
    }
    setAttribute(key, value) { this.attributes[key] = value }
    querySelector(key) {
        if (!this.children.has(key)) this.children.set(key, new Element(this.document))
        return this.children.get(key)
    }
    contains(element) { return this === element || [...this.children.values()].includes(element) }
    focus() { this.document.activeElement = this }
}

function fixture({ saved = null, reduced = false, blocked = false } = {}) {
    const document = new EventTarget()
    const elements = new Map()
    document.querySelector = (selector) => {
        if (!elements.has(selector)) elements.set(selector, new Element(document))
        return elements.get(selector)
    }
    const groups = {
        '[data-time]': ['day', 'night'].map((time) => ({ time })),
        '[data-theme]': ['warm', 'neon', 'focus'].map((theme) => ({ theme })),
        '[data-light]': ['desk', 'pc', 'tv'].map((light) => ({ light })),
        '[data-ambience-tab]': ['lighting', 'environment'].map((ambienceTab) => ({ ambienceTab }))
    }
    for (const key of Object.keys(groups)) groups[key] = groups[key].map((dataset) => {
        const element = new Element(document)
        element.dataset = dataset
        return element
    })
    document.querySelectorAll = (selector) => groups[selector]
    document.body = new Element(document)
    let stored = saved
    const window = new EventTarget()
    window.matchMedia = () => ({ matches: reduced })
    window.localStorage = {
        getItem() { if (blocked) throw new Error('Storage disabled'); return stored },
        setItem(_key, value) { if (blocked) throw new Error('Quota exceeded'); stored = value }
    }
    const uniforms = { uNightMix: { value: 1 }, uNeutralMix: { value: 0 } }
    for (const id of ['Tv', 'Desk', 'Pc']) {
        uniforms[`uLight${id}Color`] = { value: new THREE.Color() }
        uniforms[`uLight${id}Strength`] = { value: 1 }
    }
    const experience = { world: {
        baked: { colors: {}, model: { material: { uniforms } } },
        elgatoLight: { model: { mesh: { material: { color: new THREE.Color() } } } }
    } }
    const module = { exports: {} }
    vm.runInNewContext(source, {
        window, document, module, exports: module.exports,
        require: (id) => id === './Experience.js' ? class Experience { constructor() { return experience } } : require(id)
    })
    const ambience = new module.exports.default()
    return { ambience, uniforms, window, document, stored: () => JSON.parse(stored), experience }
}

// GSAP timelines are thenables; returning one makes the test runner await it.
test.afterEach(() => { gsap.globalTimeline.clear() })
test.after(() => { gsap.ticker.sleep() })

test('invalid or blocked saved settings cannot stop the room loading', () => {
    for (const saved of ['{broken', 'null', '[]', '"warm"', '{"theme":["warm"],"time":"sunset","lights":{"desk":"false"}}']) {
        const { ambience } = fixture({ saved })
        assert.equal(ambience.state.theme, 'neon')
        assert.equal(ambience.state.time, 'night')
        assert.equal(ambience.state.lights.desk, true)
        ambience.destroy()
    }
    const { ambience, uniforms } = fixture({ blocked: true, reduced: true })
    assert.doesNotThrow(() => ambience.setTime('day'))
    assert.equal(uniforms.uNightMix.value, 0)
    ambience.destroy()
})

test('saved daytime theme and independent lamp switches are restored before rendering', () => {
    const saved = JSON.stringify({ time: 'day', theme: 'warm', lights: { desk: false, pc: true, tv: false } })
    const { ambience, uniforms, experience, stored } = fixture({ saved })
    assert.equal(uniforms.uNightMix.value, 0)
    assert.equal(uniforms.uLightDeskStrength.value, 0)
    assert.equal(uniforms.uLightTvStrength.value, 0)
    assert.ok(uniforms.uLightPcStrength.value > 0)
    const lamp = experience.world.elgatoLight.model.mesh.material.color
    assert.ok(lamp.r < 0.15 && lamp.g < 0.15 && lamp.b < 0.15)
    assert.equal(ambience.timeButtons[0].attributes['aria-pressed'], 'true')
    assert.deepEqual(stored(), JSON.parse(saved))
    ambience.destroy()
})

test('switching themes or time never turns a disabled light back on', () => {
    const { ambience, uniforms, stored } = fixture({ reduced: true })
    ambience.toggleLight('desk')
    for (const theme of ['warm', 'focus', 'neon']) {
        ambience.setTheme(theme)
        ambience.setTime('day')
        ambience.setTime('night')
        assert.equal(uniforms.uLightDeskStrength.value, 0)
        assert.equal(ambience.state.lights.desk, false)
    }
    assert.equal(stored().lights.desk, false)
    ambience.toggleLight('desk')
    assert.ok(uniforms.uLightDeskStrength.value > 0)
    ambience.destroy()
})

test('rapid choices cancel the previous transition and finish at the latest saved choice', () => {
    const { ambience, uniforms, stored } = fixture()
    ambience.setTime('day')
    const oldTransition = ambience.transition
    oldTransition.progress(0.4)
    assert.ok(uniforms.uNightMix.value > 0 && uniforms.uNightMix.value < 1)
    ambience.setTheme('warm')
    assert.equal(oldTransition.parent, null)
    ambience.toggleLight('tv')
    ambience.setTime('night')
    ambience.transition.progress(1)
    assert.equal(uniforms.uNightMix.value, 1)
    assert.equal(uniforms.uLightTvStrength.value, 0)
    assert.equal(uniforms.uLightDeskColor.value.getHexString(), 'ffc17b')
    assert.equal(stored().theme, 'warm')
    assert.equal(stored().time, 'night')
    ambience.destroy()
})

test('lamp subscribers and controls agree, and Escape restores focus to the disclosure', () => {
    const { ambience, window, document } = fixture({ reduced: true })
    let lampEnabled = true
    const unsubscribe = ambience.onChange((state) => { lampEnabled = state.lights.desk })
    ambience.toggleLight('desk')
    assert.equal(lampEnabled, false)
    assert.equal(ambience.lightButtons[0].attributes['aria-pressed'], 'false')
    ambience.setOpen(true)
    const focusTarget = ambience.panel.querySelector('test-control')
    focusTarget.focus()
    const escape = new Event('keydown')
    escape.key = 'Escape'
    window.dispatchEvent(escape)
    assert.equal(ambience.panel.hidden, true)
    assert.equal(document.activeElement, ambience.trigger)
    unsubscribe()
    ambience.destroy()
    ambience.trigger.dispatchEvent(new Event('click'))
    assert.equal(ambience.panel.hidden, true)
})

test('the atmosphere tabs expose one panel at a time and support arrow-key navigation', () => {
    const { ambience, document } = fixture()
    const [lighting, environment] = ambience.tabs
    assert.equal(lighting.attributes['aria-selected'], 'true')
    assert.equal(document.querySelector('#environment-controls').hidden, true)
    const right = new Event('keydown', { cancelable: true })
    right.key = 'ArrowRight'
    lighting.dispatchEvent(right)
    assert.equal(right.defaultPrevented, true)
    assert.equal(document.activeElement, environment)
    assert.equal(environment.tabIndex, 0)
    assert.equal(lighting.tabIndex, -1)
    assert.equal(document.querySelector('#lighting-controls').hidden, true)
    assert.equal(document.querySelector('#environment-controls').hidden, false)
    ambience.setTab('invalid')
    assert.equal(environment.attributes['aria-selected'], 'true')
    ambience.destroy()
})
