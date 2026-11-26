import './style.css'
import Experience from './Experience/Experience.js'
import { scenes } from './Experience/scenes.js'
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
}

window.experience = new Experience({ targetElement, sceneOptions: selectedScene?.options })
