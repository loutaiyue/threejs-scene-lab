const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),vm=require('node:vm')
const {transformFileSync}=require('@babel/core')
const THREE=require('three')
function load(name,imports={},globals={}){
 const filename=path.resolve(__dirname,'../src/Experience',name)
 const code=transformFileSync(filename,{babelrc:false,configFile:false,presets:[[require.resolve('@babel/preset-env'),{targets:{node:'current'},modules:'commonjs'}]]}).code
 const module={exports:{}};vm.runInNewContext(code,{module,exports:module.exports,URL,URLSearchParams,require:id=>Object.hasOwn(imports,id)?imports[id]:require(id),...globals},{filename});return module.exports
}
function fixture(extraImports={}){
 const document={hidden:false,body:{}};document.activeElement=document.body
 const World=load('ClockworkShop/ClockworkShop.js',{'../Experience.js':class{},'../Shared/SceneExploration.js':class{},'../Shared/disposeGroup.js':g=>{g.userData.disposed=(g.userData.disposed||0)+1},'./Materials.js':()=>{},'./Interior.js':class{},'./Clock.js':class{},'./Workbench.js':class{},'./Hud.js':()=>{},...extraImports},{document,window:{}}).default
 const actionButton={disabled:false,textContent:'',attributes:{},setAttribute(k,v){this.attributes[k]=v},removeAttribute(k){delete this.attributes[k]},focus(){document.activeElement=this}}
 const w=Object.create(World.prototype)
 Object.assign(w,{destroyed:false,restoreWindFocus:false,motionQuery:{matches:false},summary:{textContent:''},experience:{time:{delta:16},scene:{},navigation:{}},root:new THREE.Group(),clock:{running:true,elapsed:0,toggleRunning(){return this.running=!this.running},update(d,reduced){if(!reduced&&this.running)this.elapsed+=d}},bench:{winding:false,repairs:0,lampOn:true,windWatch(){if(this.winding)return false;this.winding=true;return true},setLamp(on){this.lampOn=on},update(d,reduced){if(this.winding&&(reduced||d>=.06)){this.winding=false;this.repairs++}}},interior:{elapsed:0,update(d){this.elapsed+=d}},exploration:{active:{id:'watch'},actionButton,status:{textContent:''},update(){},resize(){},destroy(){}}})
 return {w,document,actionButton}
}
test('winding completion updates status, counts once and keeps other mechanisms independent',()=>{
 const {w}=fixture();w.act('watch');w.act('watch');assert.equal(w.bench.winding,true)
 w.experience.time.delta=60;w.update();assert.equal(w.bench.repairs,1);assert.match(w.exploration.status.textContent,/1/)
 w.act('clock');assert.equal(w.clock.running,false);assert.equal(w.bench.lampOn,true)
 w.act('lamp');assert.equal(w.bench.lampOn,false);assert.equal(w.bench.repairs,1)
})
test('hidden page freezes all room mechanisms, reduced motion completes a wind once',()=>{
 const {w,document}=fixture();w.act('watch');document.hidden=true;w.experience.time.delta=60;w.update()
 assert.equal(w.bench.winding,true);assert.equal(w.clock.elapsed,0);assert.equal(w.interior.elapsed,0)
 document.hidden=false;w.motionQuery.matches=true;w.update();assert.equal(w.bench.repairs,1);assert.equal(w.clock.elapsed,0);w.update();assert.equal(w.bench.repairs,1)
})
test('completion restores displaced action focus but never steals deliberately moved focus',()=>{
 const {w,document,actionButton}=fixture();document.activeElement=actionButton;w.act('watch');document.activeElement=document.body;w.experience.time.delta=60;w.update();assert.equal(document.activeElement,actionButton)
 w.act('watch');const other={};document.activeElement=other;w.update();assert.equal(document.activeElement,other)
})
test('destroying the room twice only releases its resources once',()=>{const {w}=fixture();w.destroy();w.destroy();assert.equal(w.root.userData.disposed,1)})

test('r130 renderer receives the brass reflection environment and restores the previous render state',()=>{
 const calls={generate:0,sourceDispose:0,generatorDispose:0,targetDispose:0}
 const previous=new THREE.Texture(),texture=new THREE.Texture()
 const target={texture,dispose(){calls.targetDispose++}}
 class PMREMGenerator{
  fromCubemap(source){calls.generate++;assert.equal(source.isCubeTexture,true);assert.equal(source.image.length,6);source.addEventListener('dispose',()=>calls.sourceDispose++);return target}
  dispose(){calls.generatorDispose++}
 }
 const {w,document}=fixture({three:{...THREE,PMREMGenerator}})
 document.createElement=()=>({getContext:()=>({createLinearGradient:()=>({addColorStop(){}}),fillRect(){}})})
 const renderer=Object.assign(Object.create(THREE.WebGLRenderer.prototype),{
  shadowMap:{enabled:false,type:THREE.BasicShadowMap},toneMapping:THREE.NoToneMapping,toneMappingExposure:1
 })
 assert.equal(renderer.isWebGLRenderer,undefined,'installed r130 has no newer renderer identification flag')
 const scene=new THREE.Scene();scene.environment=previous
 w.experience.scene=scene;w.experience.renderer={instance:renderer}
 w.setLighting()
 assert.equal(scene.environment,texture,'reflection generation must not silently skip the actual installed renderer')
 assert.equal(calls.generate,1);assert.equal(calls.sourceDispose,1);assert.equal(calls.generatorDispose,1)
 w.destroy();w.destroy()
 assert.equal(scene.environment,previous);assert.equal(calls.targetDispose,1)
 assert.equal(renderer.toneMapping,THREE.NoToneMapping);assert.equal(renderer.toneMappingExposure,1)
 assert.equal(renderer.shadowMap.enabled,false);assert.equal(renderer.shadowMap.type,THREE.BasicShadowMap)
})
