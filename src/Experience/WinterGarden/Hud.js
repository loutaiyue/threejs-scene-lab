import createSceneSwitcher from '../Shared/SceneSwitcher.js'
import './hud.css'

const controls = [
    { id: 'water', label: '浇水', name: '给幼苗浇水' },
    { id: 'lamp', label: '暖灯', name: '查看暖灯' },
    { id: 'vent', label: '天窗', name: '查看天窗' }
]

const icon = (id) => '<span class="winter-icon winter-icon--' + id + '" aria-hidden="true"></span>'

export default function createWinterHud()
{
    const hud = document.createElement('div')
    hud.className = 'winter-hud'
    hud.innerHTML = `
        <header class="winter-heading" data-no-navigation>
            <h1>雪夜温室</h1>
            <p data-winter-summary role="status" aria-atomic="true"></p>
        </header>
        <div class="winter-markers">
            ${controls.map(({ id, name }) => `
                <button type="button" class="winter-marker" data-winter-marker="${id}" data-no-navigation
                    aria-label="${name}" aria-pressed="false" title="${name}" hidden>${icon(id)}</button>
            `).join('')}
        </div>
        <section class="winter-panel" data-winter-panel data-no-navigation aria-labelledby="winter-panel-title" hidden>
            <button type="button" class="winter-close" data-winter-reset aria-label="关闭详情并返回全景">×</button>
            <p class="winter-category" data-winter-category></p>
            <h2 id="winter-panel-title" data-winter-title></h2>
            <p class="winter-description" data-winter-description></p>
            <button class="winter-action" type="button" data-winter-action></button>
            <p class="winter-status" data-winter-status role="status" aria-atomic="true"></p>
        </section>
        <footer class="winter-footer">
            <p class="winter-hint"><span>拖动旋转 · 滚动缩放</span><span>拖动旋转 · 双指缩放</span></p>
            <nav class="winter-controls" aria-label="探索雪夜温室" data-no-navigation>
                ${controls.map(({ id, label }) => `
                    <button type="button" data-winter-focus="${id}" aria-pressed="false">${icon(id)}${label}</button>
                `).join('')}
                <button type="button" data-winter-reset aria-label="返回温室全景">${icon('overview')}全景</button>
            </nav>
        </footer>`
    hud.appendChild(createSceneSwitcher('greenhouse'))
    return hud
}
