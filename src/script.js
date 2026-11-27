import './style.css'
import Experience from './Experience/Experience.js'
import { scenes, loadSceneOptions } from './Experience/scenes.js'
import { loadDebugTools } from './Experience/debugTools.js'
import { sceneUrl } from './Experience/Shared/SceneSwitcher.js'

const sceneId = new URLSearchParams(window.location.search).get('scene')
const selectedScene = Object.prototype.hasOwnProperty.call(scenes, sceneId) ? scenes[sceneId] : undefined
const targetElement = document.querySelector('.experience')

if(selectedScene)
{
    document.querySelector('.explorer').hidden = true
    document.querySelector('.credits').hidden = true
    document.title = selectedScene.title
    targetElement.setAttribute('aria-label', selectedScene.label)
}
else
{
    document.querySelector('[data-scene-link]').href = sceneUrl('observatory')
    document.querySelector('[data-records-link]').href = sceneUrl('records')
    document.querySelector('[data-tide-link]').href = sceneUrl('tide')
    document.querySelector('[data-greenhouse-link]').href = sceneUrl('greenhouse')
    document.querySelector('[data-maple-link]').href = sceneUrl('maple')
    document.querySelector('[data-clockwork-link]').href = sceneUrl('clockwork')
}

targetElement.setAttribute('aria-busy', 'true')
targetElement.setAttribute('data-scene-state', 'loading')

window.experienceReady = Promise.all([
    loadSceneOptions(selectedScene),
    loadDebugTools(window.location.hash === '#debug')
]).then(([sceneOptions, debugTools]) =>
{
    const experience = new Experience({ targetElement, sceneOptions: { ...sceneOptions, debugTools } })
    window.experience = experience
    targetElement.removeAttribute('aria-busy')
    targetElement.setAttribute('data-scene-state', 'ready')
    return experience
}).catch((error) =>
{
    console.error('Unable to open scene', error)
    targetElement.removeAttribute('aria-busy')
    targetElement.setAttribute('data-scene-state', 'error')
    targetElement.setAttribute('role', 'alert')
    targetElement.textContent = '暂时无法打开这个场景，请刷新页面重试。'
    return null
})
