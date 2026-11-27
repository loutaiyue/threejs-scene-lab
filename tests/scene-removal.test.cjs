const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')

function load(relative, imports = {}, globals = {}) {
    const filename = path.resolve(__dirname, '../src', relative)
    const code = transformFileSync(filename, {
        babelrc: false, configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
    }).code
    const module = { exports: {} }
    vm.runInNewContext(code, {
        module, exports: module.exports, URL, URLSearchParams,
        require: id => Object.hasOwn(imports, id) ? imports[id] : require(id),
        ...globals
    }, { filename })
    return module.exports
}

function registry() {
    const imports = Object.fromEntries([
        'Observatory/Observatory', 'RecordStore/RecordStore', 'TidePost/TidePost',
        'WinterGarden/WinterGarden', 'MapleStation/MapleStation', 'ClockworkShop/ClockworkShop'
    ].map(name => ['./' + name + '.js', class {}]))
    const roomModule = load('Experience/roomScene.js', {
        './World.js': class Room {}, './Resources.js': class Resources {},
        './assets.js': [{ name: 'base', items: [] }]
    })
    imports['./roomScene.js'] = roomModule
    return { ...load('Experience/scenes.js', imports), roomOptions: roomModule.default }
}

const element = tag => ({
    tag, children: [], attributes: {}, innerHTML: '', hidden: false,
    setAttribute(name, value) { this.attributes[name] = value },
    removeAttribute(name) { delete this.attributes[name] },
    appendChild(child) { this.children.push(child) }
})

async function runEntry(search, { scenes, loadSceneOptions }) {
    const html = fs.readFileSync(path.resolve(__dirname, '../src/index.html'), 'utf8')
    const elements = new Map(['.experience', '.explorer', '.credits'].map(selector => [selector, element('div')]))
    for(const match of html.matchAll(/<a\b[^>]*\b(data-[a-z-]+-link)\b[^>]*>/g)) {
        elements.set('[' + match[1] + ']', element('a'))
    }
    const document = { querySelector: selector => elements.get(selector) || null }
    const window = { location: { search, hash: '#keep', href: 'http://localhost:18088/sub/' + search + '#keep' } }
    const { sceneUrl } = load('Experience/Shared/SceneSwitcher.js', { './scene-switcher.css': {} }, { window })
    const calls = [], errors = []
    const Experience = class { constructor(options) { calls.push(options) } }
    load('script.js', {
        './style.css': {}, './Experience/scenes.js': { scenes, loadSceneOptions },
        './Experience/debugTools.js': { loadDebugTools: async enabled => {
            assert.equal(enabled, false)
            return null
        } },
        './Experience/Shared/SceneSwitcher.js': { sceneUrl },
        './Experience/Experience.js': Experience
    }, { document, window, console: { error: (...args) => errors.push(args) } })
    assert.equal(calls.length, 0, 'construction must wait for the resolved room dependencies')
    assert.equal(elements.get('.experience').attributes['data-scene-state'], 'loading')
    const experience = await window.experienceReady
    assert.deepEqual(errors, [])
    assert.ok(experience instanceof Experience, 'a failed async entrance must not pass its link assertions')
    assert.equal(experience, window.experience)
    assert.equal(elements.get('.experience').attributes['data-scene-state'], 'ready')
    assert.equal(elements.get('.experience').attributes['aria-busy'], undefined)
    return { document, window, elements, calls, experience }
}

test('retired pottery URLs use the default room without removing the other registered worlds', async () => {
    const sceneRegistry = registry()
    const { scenes, roomOptions } = sceneRegistry
    assert.equal(Object.hasOwn(scenes, 'pottery'), false)
    assert.deepEqual(Object.keys(scenes), ['observatory', 'records', 'tide', 'greenhouse', 'maple', 'clockwork'])
    const result = await runEntry('?scene=pottery&theme=dusk', sceneRegistry)
    assert.equal(result.calls.length, 1)
    assert.equal(result.calls[0].sceneOptions.WorldClass, roomOptions.WorldClass)
    assert.equal(result.calls[0].sceneOptions.ResourcesClass, roomOptions.ResourcesClass)
    assert.equal(result.calls[0].sceneOptions.assetGroups, roomOptions.assetGroups)
    assert.equal(result.elements.get('.explorer').hidden, false)
    assert.equal(result.elements.get('.credits').hidden, false)
    assert.equal(result.elements.get('[data-clockwork-link]').href, '/sub/?scene=clockwork&theme=dusk#keep')
    assert.equal(result.elements.get('[data-maple-link]').href, '/sub/?scene=maple&theme=dusk#keep')
    assert.equal(result.window.location.search, '?scene=pottery&theme=dusk')
})

test('scene menus omit pottery while retaining every other destination and URL state', () => {
    const module = load('Experience/Shared/SceneSwitcher.js', { './scene-switcher.css': {} }, {
        document: { createElement: element },
        window: { location: { href: 'http://localhost:18088/sub/?scene=clockwork&theme=dusk#keep' } }
    })
    const menu = module.default('clockwork')
    const links = menu.children[1].children
    const destinations = links.map(link => new URL(link.href, 'http://localhost:18088').searchParams.get('scene') || 'room')
    assert.deepEqual(destinations, ['room', 'observatory', 'records', 'tide', 'greenhouse', 'maple', 'clockwork'])
    const current = links.filter(link => link.attributes['aria-current'] === 'page')
    assert.equal(current.length, 1)
    assert.equal(current[0].attributes['aria-label'], '雨夜钟表铺')
    assert.equal(current[0].href, '/sub/?scene=clockwork&theme=dusk#keep')
    assert.match(current[0].innerHTML, /<span>08<\/span>/)
    assert.ok(links.every(link => link.href.endsWith('theme=dusk#keep')))
})

test('room navigation removes the pottery entrance without breaking the remaining scene links', async () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../src/index.html'), 'utf8')
    assert.equal(/data-pottery-link|scene=pottery|山岚陶坊/.test(html), false, 'the retired scene must not have a room entrance')
    const sceneRegistry = registry()
    const result = await runEntry('?theme=dusk', sceneRegistry)
    assert.equal(result.elements.has('[data-pottery-link]'), false)
    assert.equal(result.calls.length, 1)
    assert.equal(result.calls[0].sceneOptions.WorldClass, sceneRegistry.roomOptions.WorldClass)
    assert.equal(result.calls[0].sceneOptions.ResourcesClass, sceneRegistry.roomOptions.ResourcesClass)
    assert.equal(result.calls[0].sceneOptions.assetGroups, sceneRegistry.roomOptions.assetGroups)
    for(const [selector, id] of [
        ['data-scene-link', 'observatory'], ['data-records-link', 'records'],
        ['data-tide-link', 'tide'], ['data-greenhouse-link', 'greenhouse'],
        ['data-maple-link', 'maple'], ['data-clockwork-link', 'clockwork']
    ]) {
        assert.equal(result.elements.get('[' + selector + ']').href, '/sub/?theme=dusk&scene=' + id + '#keep')
    }
})
