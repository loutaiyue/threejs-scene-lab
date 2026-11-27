const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')

function load(relative, imports = {}, globals = {}) {
    const filename = path.join(__dirname, '../src/Experience', relative)
    const code = transformFileSync(filename, { babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
    }).code
    const module = { exports: {} }
    vm.runInNewContext(code, { module, exports: module.exports, URL, URLSearchParams,
        require: (id) => Object.hasOwn(imports, id) ? imports[id] : require(id), ...globals
    }, { filename })
    return module.exports
}

test('maple HUD exposes three shared exploration targets, labelled actions and scene navigation', () => {
    const element = { innerHTML: '', children: [], appendChild(child) { this.children.push(child) } }
    const createHud = load('MapleStation/Hud.js', {
        '../Shared/SceneSwitcher.js': (active) => ({ active }), './hud.css': {}
    }, { document: { createElement: () => element } }).default
    const hud = createHud()
    assert.equal(hud.className, 'maple-hud')
    assert.deepEqual(hud.children, [{ active: 'maple' }])
    for(const id of ['tram', 'lamp', 'board']) {
        assert.match(hud.innerHTML, new RegExp('data-maple-marker="' + id + '"'))
        assert.match(hud.innerHTML, new RegExp('data-maple-focus="' + id + '"'))
    }
    for(const id of ['summary', 'panel', 'title', 'category', 'description', 'action', 'status', 'reset'])
        assert.ok(hud.innerHTML.includes('data-maple-' + id), id)
    assert.match(hud.innerHTML, /枫谷电车站/)
    assert.match(hud.innerHTML, /aria-labelledby="maple-panel-title"/)
    assert.match(hud.innerHTML, /role="status"/)
    assert.ok(!hud.innerHTML.includes('undefined'))
})

test('seven destinations register an asset-free maple world and preserve URL context', async () => {
    const World = class {}
    const registry = load('scenes.js', {
        './Observatory/Observatory.js': World, './RecordStore/RecordStore.js': World,
        './TidePost/TidePost.js': World, './WinterGarden/WinterGarden.js': World,
        './MapleStation/MapleStation.js': World,
        './ClockworkShop/ClockworkShop.js': World
    })
    assert.equal(registry.scenes.maple.options, registry.mapleStationScene)
    const options = await registry.loadSceneOptions(registry.scenes.maple)
    assert.equal(options.WorldClass, World)
    assert.equal(options.assetGroups, registry.mapleStationScene.assetGroups)
    assert.equal(options.camera, registry.mapleStationScene.camera)
    assert.equal(options.navigation, registry.mapleStationScene.navigation)
    assert.equal(registry.mapleStationScene.assetGroups.length, 0)
    assert.equal(Object.keys(registry.scenes).length + 1, 7)
    assert.ok(registry.mapleStationScene.camera.far >= 160)
    const makeElement = (tag) => ({ tag, children: [], attributes: {},
        setAttribute(name, value) { this.attributes[name] = value },
        appendChild(child) { this.children.push(child) }
    })
    const switcher = load('Shared/SceneSwitcher.js', { './scene-switcher.css': {} }, {
        document: { createElement: makeElement },
        window: { location: { href: 'http://localhost:8080/sub/?scene=tide&theme=warm#debug' } }
    })
    assert.equal(switcher.sceneUrl('maple', 'http://localhost:8080/sub/?scene=tide&theme=warm#debug'), '/sub/?scene=maple&theme=warm#debug')
    const menu = switcher.default('maple')
    const links = menu.children[1].children
    assert.equal(links.length, 7)
    const link = links.find((entry) => entry.attributes['aria-current'] === 'page')
    assert.equal(link.attributes['aria-label'], '枫谷电车站')
    assert.ok(link.href.includes('scene=maple'))
    assert.ok(link.href.endsWith('#debug'))
})

test('room header links to maple while retaining unrelated parameters and fragments', async () => {
    const fs = require('node:fs')
    const html = fs.readFileSync(path.join(__dirname, '../src/index.html'), 'utf8')
    assert.match(html, /data-maple-link/)
    const elements = new Map()
    const document = { querySelector(selector) {
        if(!elements.has(selector)) elements.set(selector, {
            attributes: {},
            setAttribute(name, value) { this.attributes[name] = value },
            removeAttribute(name) { delete this.attributes[name] }
        })
        return elements.get(selector)
    } }
    const window = { location: { search: '?theme=warm', hash: '#debug', href: 'http://localhost:8080/sub/?theme=warm#debug' } }
    const { sceneUrl } = load('Shared/SceneSwitcher.js', { './scene-switcher.css': {} }, { window })
    const roomOptions = { WorldClass: class Room {}, assetGroups: [] }
    const debugTools = { Pane: class {}, Stats: class {} }
    const errors = []
    const Experience = class { constructor(options) { this.options = options } }
    load('../script.js', {
        './style.css': {}, './Experience/Experience.js': Experience,
        './Experience/scenes.js': { scenes: {}, loadSceneOptions: async selected => {
            assert.equal(selected, undefined)
            return roomOptions
        } },
        './Experience/debugTools.js': { loadDebugTools: async enabled => {
            assert.equal(enabled, true)
            return debugTools
        } },
        './Experience/Shared/SceneSwitcher.js': { sceneUrl }
    }, { document, window, console: { error: (...args) => errors.push(args) } })
    const experience = await window.experienceReady
    assert.deepEqual(errors, [])
    assert.ok(experience instanceof Experience, 'the async entrance must finish booting, not merely write links')
    assert.equal(experience, window.experience)
    assert.equal(experience.options.sceneOptions.WorldClass, roomOptions.WorldClass)
    assert.equal(experience.options.sceneOptions.debugTools, debugTools)
    assert.equal(elements.get('.experience').attributes['data-scene-state'], 'ready')
    assert.equal(elements.get('.experience').attributes['aria-busy'], undefined)
    assert.equal(elements.get('[data-maple-link]').href, '/sub/?theme=warm&scene=maple#debug')
})
