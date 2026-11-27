import World from './World.js'
import Resources from './Resources.js'
import assets from './assets.js'

// Room-only models, shaders, media controls and decoders stay out of procedural routes.
export default { WorldClass: World, ResourcesClass: Resources, assetGroups: assets }
