export async function loadDebugTools(enabled)
{
    if(!enabled) return null
    const [{ Pane }, { default: Stats }, { OrbitControls }] = await Promise.all([
        import(/* webpackChunkName: "debug-pane" */ 'tweakpane'),
        import(/* webpackChunkName: "debug-stats" */ './Utils/Stats.js'),
        import(/* webpackChunkName: "debug-orbit" */ 'three/examples/jsm/controls/OrbitControls.js')
    ])
    return { Pane, Stats, OrbitControls }
}
