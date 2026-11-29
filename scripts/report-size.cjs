const fs = require('node:fs')
const path = require('node:path')
const { gzipSync } = require('node:zlib')

const budgetBytes = 12_000_000
const legacyTextures = new Set(['bakedDay.jpg', 'bakedNight.jpg', 'bakedNeutral.jpg', 'lightMap.jpg'].map(name => 'assets/' + name))

function categoryFor(name) {
    if(name.endsWith('.map')) return 'Source maps'
    if(legacyTextures.has(name)) return 'Original 4K textures'
    if(name.startsWith('assets/room-optimized/')) return 'Room textures'
    if(name.endsWith('.mp4')) return 'Screen videos'
    if(name.startsWith('draco/') || name.startsWith('basis/')) return 'Codecs'
    if(name.endsWith('.glb')) return 'Models'
    if(name.startsWith('social/')) return 'Social image'
    if(name.endsWith('.js')) return 'Application JavaScript'
    if(name.endsWith('.css')) return 'Application CSS'
    return 'Other'
}

function measureBuild(directory) {
    if(!fs.existsSync(path.join(directory, 'index.html'))) throw new Error('Build missing. Run npm run build first.')
    const files = []
    function walk(folder) {
        for(const entry of fs.readdirSync(folder, { withFileTypes: true })) {
            const filename = path.join(folder, entry.name)
            if(entry.isDirectory()) walk(filename)
            else {
                const name = path.relative(directory, filename).split(path.sep).join('/')
                const bytes = fs.statSync(filename).size
                const file = { name, bytes, category: categoryFor(name) }
                if(name.endsWith('.js') || name.endsWith('.css')) file.gzipBytes = gzipSync(fs.readFileSync(filename), { level: 9 }).length
                files.push(file)
            }
        }
    }
    walk(directory)
    files.sort((a, b) => a.name.localeCompare(b.name))
    const categories = {}
    for(const file of files) categories[file.category] = (categories[file.category] || 0) + file.bytes
    const html = fs.readFileSync(path.join(directory, 'index.html'), 'utf8')
    const entryNames = new Set(Array.from(html.matchAll(/<script[^>]+src="([^"]+)"/g), match => match[1]))
    const entryFiles = files.filter(file => entryNames.has(file.name))
    return { totalBytes: files.reduce((sum, file) => sum + file.bytes, 0), categories, files,
        initialJavaScriptBytes: entryFiles.reduce((sum, file) => sum + file.bytes, 0),
        initialJavaScriptGzipBytes: entryFiles.reduce((sum, file) => sum + (file.gzipBytes || 0), 0) }
}

function validateBuild(report) {
    const errors = []
    if(report.totalBytes > budgetBytes) errors.push(`Build exceeds ${budgetBytes} byte budget: ${report.totalBytes}`)
    for(const file of report.files) {
        if(file.name.endsWith('.map') || legacyTextures.has(file.name) || file.name.startsWith('basis/') ||
            (file.name.startsWith('draco/') && !['draco/draco_decoder.js', 'draco/README.md'].includes(file.name)))
            errors.push('Unexpected production asset: ' + file.name)
    }
    const names = new Set(report.files.map(file => file.name))
    for(const required of ['index.html', 'draco/draco_decoder.js', 'assets/roomModel.glb',
        'assets/googleHomeLedsModel.glb', 'assets/loupedeckButtonsModel.glb', 'assets/topChairModel.glb',
        'assets/coffeeSteamModel.glb', 'assets/elgatoLightModel.glb', 'assets/pcScreenModel.glb', 'assets/macScreenModel.glb',
        'assets/googleHomeLedMask.png', 'assets/threejsJourneyLogo.png', 'assets/videoPortfolio.mp4', 'assets/videoStream.mp4',
        'social/share-1200x630.png', ...Array.from(legacyTextures, name => name.replace('assets/', 'assets/room-optimized/'))])
        if(!names.has(required)) errors.push('Missing production asset: ' + required)
    return errors
}

if(require.main === module) {
    try {
        const root = path.resolve(__dirname, '..')
        const report = measureBuild(path.join(root, 'dist'))
        const baseline = JSON.parse(fs.readFileSync(path.join(root, 'bundler/size-baseline.json'), 'utf8'))
        if(process.argv.includes('--json')) console.log(JSON.stringify({ ...report, baseline }, null, 2))
        else {
            console.log(`Production build: ${(report.totalBytes / 1e6).toFixed(2)} MB; baseline ${(baseline.totalBytes / 1e6).toFixed(2)} MB; reduction ${(100 * (1 - report.totalBytes / baseline.totalBytes)).toFixed(1)}%`)
            console.log(`Initial JavaScript, all entry scripts: ${(report.initialJavaScriptBytes / 1024).toFixed(1)} KiB raw / ${(report.initialJavaScriptGzipBytes / 1024).toFixed(1)} KiB gzip; baseline ${(baseline.initialJavaScriptGzipBytes / 1024).toFixed(1)} KiB gzip`)
            console.table(Object.entries(report.categories).map(([category, bytes]) => ({ category, MB: (bytes / 1e6).toFixed(3), baselineMB: ((baseline.categories[category] || 0) / 1e6).toFixed(3) })))
            console.log('JavaScript and CSS gzip estimates (server compression is required):')
            console.table(report.files.filter(file => file.gzipBytes !== undefined && !file.name.startsWith('draco/')).map(file => ({ file: file.name, KiB: (file.bytes / 1024).toFixed(1), gzipKiB: (file.gzipBytes / 1024).toFixed(1) })))
        }
        if(process.argv.includes('--check')) {
            const errors = validateBuild(report)
            if(errors.length) throw new Error(errors.join('\n'))
            if(!process.argv.includes('--json')) console.log('Production size and asset checks passed.')
        }
    } catch(error) { console.error(error.message); process.exitCode = 1 }
}

module.exports = { measureBuild, validateBuild, categoryFor, budgetBytes }
