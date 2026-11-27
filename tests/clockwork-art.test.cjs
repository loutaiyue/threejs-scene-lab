const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const vm = require('node:vm')
const THREE = require('three')
const { transformFileSync } = require('@babel/core')
const directory = path.resolve(__dirname, '../src/Experience/ClockworkShop')
const cache = new Map()
function load(name) {
    const file = path.resolve(directory, name)
    if(cache.has(file)) return cache.get(file)
    const code = transformFileSync(file, { babelrc:false, configFile:false,
        presets:[[require.resolve('@babel/preset-env'),{targets:{node:'current'},modules:'commonjs'}]] }).code
    const module = {exports:{}}
    cache.set(file,module.exports)
    vm.runInNewContext(code,{module,exports:module.exports,require:(id)=>id.startsWith('.')?load(path.relative(directory,path.resolve(path.dirname(file),id))):require(id),console},{filename:file})
    cache.set(file,module.exports)
    return module.exports
}
test('crafted solid geometry keeps requested bounds and valid exterior normals',()=>{
    const {box,gear,rod,tube,lathe}=load('Craft.js')
    const root=new THREE.Group(),m=new THREE.MeshStandardMaterial()
    const body=box(root,'beveled-cabinet',[2,3,.8],[1,1.5,0],m,.06)
    body.geometry.computeBoundingBox()
    const size=body.geometry.boundingBox.getSize(new THREE.Vector3())
    assert.ok(size.distanceTo(new THREE.Vector3(2,3,.8))<.001)
    gear(root,'cut-brass-gear',.4,.06,18,m,[0,1,.5])
    rod(root,'brace',[0,0,0],[1,1,0],.02,m)
    tube(root,'curved-cable',[[0,0,0],[.3,.5,.1],[.6,0,.2]],.02,m)
    lathe(root,'turned-foot',[[.1,0],[.14,.1],[.07,.3]],[0,0,0],m)
    root.updateMatrixWorld(true)
    root.traverse(o=>{
        assert.ok(o.matrixWorld.elements.every(Number.isFinite),o.name)
        if(o.geometry) for(const key of ['position','normal'])assert.ok(Array.from(o.geometry.getAttribute(key).array).every(Number.isFinite),o.name+':'+key)
    })
})
test('material library has independently readable wood, brass, glass and paper',()=>{
    const mats=load('Materials.js').default()
    for(const key of ['wood','woodDark','woodLight','brass','brassDark','steel','ivory','ink','green','felt','glass','light','paper','leather'])assert.ok(mats[key]?.isMaterial,key)
    assert.ok(mats.brass.metalness>mats.wood.metalness)
    assert.ok(mats.brass.roughness<mats.felt.roughness)
    assert.equal(mats.glass.transparent,true)
})
test('display palette is converted from authored sRGB into the legacy renderer linear workflow',()=>{
    const mats=load('Materials.js').default()
    const expected=new THREE.Color(0xd1ad63).convertSRGBToLinear()
    for(const channel of ['r','g','b']) assert.ok(Math.abs(mats.brass.color[channel]-expected[channel])<1e-7,channel)
})
test('arched skyline uses the entire texture instead of clamping out the rooftop drawing',()=>{
    const room=new (load('Interior.js').default)(load('Materials.js').default())
    const sky=room.group.getObjectByName('distant-rooftops-through-glass')
    const positions=sky.geometry.getAttribute('position'),uv=sky.geometry.getAttribute('uv')
    for(let i=0;i<positions.count;i++){
        assert.ok(Math.abs(uv.getX(i)-(positions.getX(i)+1.31)/2.62)<1e-6,'normalized horizontal skyline UV')
        assert.ok(Math.abs(uv.getY(i)-(positions.getY(i)-1.65)/3.06)<1e-6,'normalized vertical skyline UV')
    }
})
test('room contains actual arched opening, panelled walls, books, rug and rain',()=>{
    const mats=load('Materials.js').default()
    const Interior=load('Interior.js').default
    const room=new Interior(mats)
    for(const name of ['cutaway-floor','arched-window-wall','window-arch-moulding','watchmakers-library','woven-persian-rug','rain-on-window'])assert.ok(room.group.getObjectByName(name),name)
    const wall=room.group.getObjectByName('arched-window-wall')
    room.group.updateMatrixWorld(true)
    const windowRay=new THREE.Raycaster(new THREE.Vector3(0,2.7,0),new THREE.Vector3(0,0,-1))
    assert.equal(windowRay.intersectObject(wall).length,0,'window must be a real opening, not a panel pasted on a wall')
    const before=room.rain.geometry.getAttribute('position').array.slice()
    room.update(.04,false)
    assert.ok(room.rain.geometry.getAttribute('position').array.some((v,i)=>v!==before[i]))
    const paused=room.rain.geometry.getAttribute('position').array.slice()
    room.update(.04,true);room.update(NaN,false);room.update(-1,false)
    assert.deepEqual(Array.from(room.rain.geometry.getAttribute('position').array),Array.from(paused))
    room.group.traverse(o=>{if(o.geometry)assert.ok(Array.from(o.geometry.getAttribute('position').array).every(Number.isFinite),o.name)})
})
