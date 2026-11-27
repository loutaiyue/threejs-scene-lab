export async function loadDebugTools(enabled)
{
    if(!enabled) return null
    const [{ Pane }, { default: Stats }] = await Promise.all([
        import(/* webpackChunkName: "debug-pane" */ 'tweakpane'),
        import(/* webpackChunkName: "debug-stats" */ './Utils/Stats.js')
    ])
    return { Pane, Stats }
}
