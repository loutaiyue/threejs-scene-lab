const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { gzipSync } = require('node:zlib')
const createCommon = require('../bundler/webpack.common.js')
const production = require('../bundler/webpack.prod.js')
const { measureBuild, validateBuild, budgetBytes } = require('../scripts/report-size.cjs')

const root = path.resolve(__dirname, '..')
const staticRoot = path.join(root, 'static')
const filterFor = production => createCommon(production).plugins.find(plugin => plugin.constructor.name === 'CopyPlugin').patterns[0].filter

test('production retains every manifest resource, both videos and the required JS decoder', () => {
    const filter = filterFor(true)
    const manifest = fs.readFileSync(path.join(root, 'src/Experience/assets.js'), 'utf8')
    const names = [...manifest.matchAll(/source: '([^']+)'/g)].map(match => match[1].slice(1))
    names.push('assets/videoPortfolio.mp4', 'assets/videoStream.mp4', 'social/share-1200x630.png', 'draco/draco_decoder.js')
    for(const name of names) {
        const filename = path.join(staticRoot, name)
        assert.equal(fs.existsSync(filename), true, name + ' must exist')
        assert.equal(filter(filename), true, name + ' must ship')
    }
    assert.equal(names.filter(name => name.endsWith('.glb')).length, 8)
})

test('only production excludes archived textures and unused codec variants; source originals remain', () => {
    const productionFilter = filterFor(true), developmentFilter = filterFor(false)
    for(const name of ['assets/bakedDay.jpg', 'assets/bakedNight.jpg', 'assets/bakedNeutral.jpg', 'assets/lightMap.jpg',
        'basis/basis_transcoder.js', 'basis/basis_transcoder.wasm', 'draco/draco_encoder.js',
        'draco/draco_decoder.wasm', 'draco/draco_wasm_wrapper.js', 'draco/gltf/draco_decoder.js']) {
        const filename = path.join(staticRoot, name)
        assert.equal(fs.existsSync(filename), true)
        assert.equal(productionFilter(filename), false, name)
        assert.equal(developmentFilter(filename), true, name)
    }
})

test('production defaults to no source maps with independently cacheable runtime and Three core', () => {
    assert.equal(production.devtool, false)
    assert.equal(createCommon().devtool, 'source-map')
    assert.equal(production.optimization.runtimeChunk, 'single')
    const group = production.optimization.splitChunks.cacheGroups.three
    assert.equal(group.test.test(path.join(root, 'node_modules/three/build/three.module.js')), true)
    assert.equal(group.test.test(path.join(root, 'node_modules/three/examples/jsm/loaders/GLTFLoader.js')), false)
    assert.equal(group.name, 'vendor-three')
    const scripts = require('../package.json').scripts
    assert.match(scripts['build:debug'], /--devtool source-map/)
})

test('size reporting measures actual files and independent gzip payloads without rewriting them', () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'room-build-size-'))
    try {
        fs.mkdirSync(path.join(directory, 'assets'))
        fs.writeFileSync(path.join(directory, 'index.html'), '<script src="app.js"></script>')
        fs.writeFileSync(path.join(directory, 'app.js'), 'const answer = 42;'.repeat(20))
        fs.writeFileSync(path.join(directory, 'assets/map.jpg'), Buffer.alloc(128))
        const report = measureBuild(directory)
        const js = report.files.find(file => file.name === 'app.js')
        assert.equal(js.gzipBytes, gzipSync(fs.readFileSync(path.join(directory, 'app.js')), { level: 9 }).length)
        assert.equal(report.totalBytes, fs.statSync(path.join(directory, 'index.html')).size + js.bytes + 128)
        assert.equal(report.categories['Application JavaScript'], js.bytes)
        assert.equal(report.initialJavaScriptBytes, js.bytes)
        assert.equal(report.initialJavaScriptGzipBytes, js.gzipBytes)
        assert.equal(fs.readdirSync(directory).length, 3)
    } finally { fs.rmSync(directory, { recursive: true, force: true }) }
})

test('the production check rejects bloated builds, accidental maps and missing critical assets', () => {
    const errors = validateBuild({ totalBytes: budgetBytes + 1, files: [{ name: 'main.js.map' }, { name: 'assets/bakedDay.jpg' }] })
    assert.ok(errors.some(error => error.includes('budget')))
    assert.ok(errors.some(error => error.includes('main.js.map')))
    assert.ok(errors.some(error => error.includes('assets/bakedDay.jpg')))
    assert.ok(errors.some(error => error.includes('Missing production asset: draco/draco_decoder.js')))
})

test('the production check rejects every missing manifest resource, including secondary models and masks', () => {
    const manifest = fs.readFileSync(path.join(root, 'src/Experience/assets.js'), 'utf8')
    const resources = [...manifest.matchAll(/source: '([^']+)'/g)].map(match => match[1].slice(1))
    const names = [...resources, 'index.html', 'draco/draco_decoder.js', 'assets/videoPortfolio.mp4',
        'assets/videoStream.mp4', 'social/share-1200x630.png']
    const report = { totalBytes: 0, files: names.map(name => ({ name })) }
    assert.deepEqual(validateBuild(report), [])
    for(const missing of resources) {
        const errors = validateBuild({ ...report, files: report.files.filter(file => file.name !== missing) })
        assert.ok(errors.includes('Missing production asset: ' + missing), missing + ' must be required')
    }
})
