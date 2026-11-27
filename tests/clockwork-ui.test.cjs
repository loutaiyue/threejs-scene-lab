const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')

function load(name, imports = {}, globals = {}) {
    const filename = path.resolve(__dirname, '../src', name)
    const code = transformFileSync(filename, { babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]] }).code
    const module = { exports: {} }
    vm.runInNewContext(code, { module, exports: module.exports, URL, URLSearchParams,
        require: id => Object.hasOwn(imports, id) ? imports[id] : require(id), ...globals }, { filename })
    return module.exports
}

const element = tag => ({ tag, children: [], attributes: {}, innerHTML: '',
    setAttribute(name, value) { this.attributes[name] = value },
    removeAttribute(name) { delete this.attributes[name] },
    appendChild(child) { this.children.push(child) } })

test('clockwork registers a reachable asset-free world alongside the remaining scenes', async () => {
    const World = class {}
    const imports = Object.fromEntries(['Observatory/Observatory', 'RecordStore/RecordStore', 'TidePost/TidePost',
        'WinterGarden/WinterGarden', 'MapleStation/MapleStation', 'ClockworkShop/ClockworkShop']
        .map(name => ['./' + name + '.js', World]))
    const registry = load('Experience/scenes.js', imports)
    assert.ok(registry.scenes.clockwork, 'new scene can actually be selected by the entry point')
    assert.equal(registry.scenes.clockwork.options, registry.clockworkScene)
    const options = await registry.loadSceneOptions(registry.scenes.clockwork)
    assert.equal(options.WorldClass, World)
    assert.equal(options.assetGroups, registry.clockworkScene.assetGroups)
    assert.equal(options.camera, registry.clockworkScene.camera)
    assert.equal(options.navigation, registry.clockworkScene.navigation)
    assert.equal(registry.clockworkScene.assetGroups.length, 0)
    assert.equal(registry.scenes.clockwork.title, '雨夜钟表铺 · Scene 008')
    assert.equal(Object.keys(registry.scenes).length + 1, 7)
    for(const id of ['observatory', 'records', 'tide', 'greenhouse', 'maple'])
        assert.ok(registry.scenes[id], 'preserve the remaining scene: ' + id)
    assert.ok(registry.clockworkScene.navigation.theta > 0, 'front-right view of the cutaway interior')
})

test('clockwork menu includes its current destination and retains unrelated URL state', () => {
    const module = load('Experience/Shared/SceneSwitcher.js', { './scene-switcher.css': {} }, {
        document: { createElement: element }, window: { location: { href: 'http://localhost:8080/sub/?scene=maple&theme=dusk#debug' } }
    })
    assert.equal(module.sceneUrl('clockwork'), '/sub/?scene=clockwork&theme=dusk#debug')
    const menu = module.default('clockwork'), links = menu.children[1].children
    assert.equal(links.length, 7)
    const current = links.find(link => link.attributes['aria-current'] === 'page')
    assert.equal(current.attributes['aria-label'], '雨夜钟表铺')
    assert.equal(current.href, '/sub/?scene=clockwork&theme=dusk#debug')
})

test('clockwork HUD supplies accessible shared controls and an actual stylesheet', () => {
    const hud = load('Experience/ClockworkShop/Hud.js', {
        '../Shared/SceneSwitcher.js': active => ({ active }), './hud.css': {}
    }, { document: { createElement: element } }).default()
    assert.equal(hud.className, 'clockwork-hud')
    assert.deepEqual(hud.children, [{ active: 'clockwork' }])
    assert.match(hud.innerHTML, /雨夜钟表铺/)
    assert.match(hud.innerHTML, /SCENE 008/)
    for(const id of ['clock', 'watch', 'lamp']) {
        assert.match(hud.innerHTML, new RegExp('data-clockwork-marker="' + id + '"'))
        assert.match(hud.innerHTML, new RegExp('data-clockwork-focus="' + id + '"'))
    }
    for(const id of ['summary', 'panel', 'title', 'category', 'description', 'action', 'status', 'reset'])
        assert.ok(hud.innerHTML.includes('data-clockwork-' + id), id)
    assert.ok(fs.existsSync(path.resolve(__dirname, '../src/Experience/ClockworkShop/hud.css')))
})

test('the room entrance routes to clockwork without losing existing parameters or fragments', async () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../src/index.html'), 'utf8')
    assert.match(html, /data-clockwork-link/)
    const elements = new Map()
    const document = { querySelector(selector) {
        if(!elements.has(selector)) elements.set(selector, element('div'))
        return elements.get(selector)
    } }
    const window = { location: { search: '?theme=warm', hash: '#keep', href: 'http://localhost:8080/sub/?theme=warm#keep' } }
    const { sceneUrl } = load('Experience/Shared/SceneSwitcher.js', { './scene-switcher.css': {} }, { window })
    const roomOptions = { WorldClass: class Room {}, assetGroups: [] }
    const errors = []
    const Experience = class { constructor(options) { this.options = options } }
    load('script.js', { './style.css': {}, './Experience/Experience.js': Experience,
        './Experience/scenes.js': { scenes: {}, loadSceneOptions: async selected => {
            assert.equal(selected, undefined)
            return roomOptions
        } },
        './Experience/debugTools.js': { loadDebugTools: async enabled => {
            assert.equal(enabled, false)
            return null
        } },
        './Experience/Shared/SceneSwitcher.js': { sceneUrl }
    }, { document, window, console: { error: (...args) => errors.push(args) } })
    const experience = await window.experienceReady
    assert.deepEqual(errors, [])
    assert.ok(experience instanceof Experience, 'the async entrance must finish booting, not merely write links')
    assert.equal(experience, window.experience)
    assert.equal(experience.options.sceneOptions.WorldClass, roomOptions.WorldClass)
    assert.equal(elements.get('.experience').attributes['data-scene-state'], 'ready')
    assert.equal(elements.get('.experience').attributes['aria-busy'], undefined)
    assert.equal(elements.get('[data-clockwork-link]').href, '/sub/?theme=warm&scene=clockwork#keep')
})
