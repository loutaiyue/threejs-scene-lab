// Worlds share Experience's renderer, camera, navigation and lifecycle.
// An empty asset group allows a procedural world to start without loading room models.
export const observatoryScene = {
    loadWorld: () => import(/* webpackChunkName: "scene-observatory" */ './Observatory/Observatory.js'),
    assetGroups: [],
    camera: { fov: 36, far: 250 },
    navigation: {
        target: [0, 1.2, 0],
        radius: 27,
        phi: 1.22,
        theta: -0.72,
        portraitRatio: 1,
        minRadius: 14,
        maxRadius: 100,
        thetaLimits: { min: -1.65, max: 0.1 }
    }
}

export const recordStoreScene = {
    loadWorld: () => import(/* webpackChunkName: "scene-records" */ './RecordStore/RecordStore.js'),
    assetGroups: [],
    camera: { fov: 36, far: 200 },
    navigation: {
        target: [0, 1.7, 0], radius: 27, phi: 1.18, theta: -0.7,
        portraitRatio: 1, minRadius: 14, maxRadius: 100,
        thetaLimits: { min: -1.6, max: 0.2 },
        targetLimits: { x: { min: -6, max: 6 }, y: { min: 0.4, max: 8 }, z: { min: -5, max: 6 } }
    }
}

export const tidePostScene = {
    loadWorld: () => import(/* webpackChunkName: "scene-tide" */ './TidePost/TidePost.js'),
    assetGroups: [],
    camera: { fov: 36, far: 220 },
    navigation: {
        target: [-0.2, 1.8, 0], radius: 32, phi: 1.12, theta: -0.72,
        portraitRatio: 1, minRadius: 16, maxRadius: 110,
        thetaLimits: { min: -1.6, max: 0.2 },
        targetLimits: { x: { min: -8, max: 7 }, y: { min: -0.2, max: 8 }, z: { min: -5, max: 7 } }
    }
}

export const winterGardenScene = {
    loadWorld: () => import(/* webpackChunkName: "scene-greenhouse" */ './WinterGarden/WinterGarden.js'),
    assetGroups: [],
    camera: { fov: 36, far: 170 },
    navigation: {
        target: [0, 0.75, 0.3], radius: 25.2, phi: 1.17, theta: -0.68,
        portraitRatio: 1.04, minRadius: 12, maxRadius: 95,
        thetaLimits: { min: -1.55, max: 0.58 },
        targetLimits: { x: { min: -5, max: 5 }, y: { min: 0, max: 6 }, z: { min: -5, max: 6 } }
    }
}

export const mapleStationScene = {
    loadWorld: () => import(/* webpackChunkName: "scene-maple" */ './MapleStation/MapleStation.js'),
    assetGroups: [],
    camera: { fov: 36, far: 190 },
    navigation: {
        target: [0, 1.1, 0.1], radius: 33, phi: 1.13, theta: -0.68,
        portraitRatio: 1.03, minRadius: 15, maxRadius: 100,
        thetaLimits: { min: -1.55, max: 0.6 },
        targetLimits: { x: { min: -7, max: 7 }, y: { min: 0, max: 7 }, z: { min: -5, max: 6 } }
    }
}

export const clockworkScene = {
    loadWorld: () => import(/* webpackChunkName: "scene-clockwork" */ './ClockworkShop/ClockworkShop.js'),
    assetGroups: [],
    camera: { fov: 36, far: 160 },
    navigation: {
        target: [0, 1.65, -0.1], radius: 19.2, phi: 1.08, theta: 0.64,
        portraitRatio: 1.03, minRadius: 9, maxRadius: 75,
        thetaLimits: { min: -0.08, max: 1.12 },
        targetLimits: { x: { min: -4, max: 4 }, y: { min: 0.25, max: 5 }, z: { min: -3, max: 4 } }
    }
}

export const scenes = {
    observatory: { options: observatoryScene, title: '山脊观星台 · Scene 002', label: '可探索的三维山脊观星台' },
    records: { options: recordStoreScene, title: '雨巷唱片店 · Scene 003', label: '可探索的三维雨巷唱片店' },
    tide: { options: tidePostScene, title: '潮汐邮局 · Scene 004', label: '可探索的三维海边潮汐邮局' },
    greenhouse: { options: winterGardenScene, title: '雪夜温室 · Scene 005', label: '可探索的三维雪夜温室' },
    maple: { options: mapleStationScene, title: '枫谷电车站 · Scene 006', label: '可探索的三维秋日枫谷电车站' },
    clockwork: { options: clockworkScene, title: '雨夜钟表铺 · Scene 008', label: '可探索的三维雨夜钟表铺' }
}

/** Resolve code before constructing the synchronous Experience singleton. */
export async function loadSceneOptions(scene)
{
    if(!scene) return (await import(/* webpackChunkName: "scene-room" */ './roomScene.js')).default
    const { loadWorld, ...options } = scene.options
    const { default: WorldClass } = await loadWorld()
    return { ...options, WorldClass }
}
