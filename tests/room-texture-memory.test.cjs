const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { transformFileSync } = require('@babel/core')

const roomTextures = ['bakedDay.jpg', 'bakedNight.jpg', 'bakedNeutral.jpg', 'lightMap.jpg']

function jpegDimensions(filename) {
    const buffer = fs.readFileSync(filename)
    const startOfFrame = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])
    let offset = 2
    while(offset < buffer.length) {
        if(buffer[offset] !== 0xff) { offset++; continue }
        while(buffer[offset] === 0xff) offset++
        const marker = buffer[offset++]
        if(marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue
        const length = buffer.readUInt16BE(offset)
        if(startOfFrame.has(marker)) return [buffer.readUInt16BE(offset + 5), buffer.readUInt16BE(offset + 3)]
        offset += length
    }
    throw new Error(`JPEG dimensions not found: ${filename}`)
}

function loadAssets() {
    const filename = path.resolve(__dirname, '../src/Experience/assets.js')
    const { code } = transformFileSync(filename, {
        babelrc: false,
        configFile: false,
        presets: [[require.resolve('@babel/preset-env'), { targets: { node: 'current' }, modules: 'commonjs' }]]
    })
    const module = { exports: {} }
    vm.runInNewContext(code, {
        module,
        exports: module.exports,
        window: {},
        require: (id) => id === './TextureQuality.js'
            ? { readTextureQuality: () => 'high', textureAssetGroupsForQuality: (groups) => groups }
            : require(id)
    }, { filename })
    return module.exports.default
}

test('room startup uses the fixed optimized texture files at 2048 square', () => {
    const assets = loadAssets()
    const maps = assets[0].items.filter((item) => roomTextures.includes(item.source.split('/').pop()))
    assert.deepEqual(Array.from(maps, (item) => item.source), roomTextures.map((name) => `/assets/room-optimized/${name}`))
    for(const name of roomTextures) {
        const filename = path.resolve(__dirname, `../static/assets/room-optimized/${name}`)
        assert.deepEqual(jpegDimensions(filename), [2048, 2048], `${name} should be a fixed 2048×2048 texture`)
    }
})

test('room settings do not expose texture quality tiers', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../src/index.html'), 'utf8')
    assert.doesNotMatch(html, /data-texture-quality|room-texture-quality|texture-tab/)
})
