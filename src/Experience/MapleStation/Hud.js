import createSceneSwitcher from '../Shared/SceneSwitcher.js'
import './hud.css'

const controls = [
    { id: 'tram', label: '电车', title: '坐电车绕站一圈', number: '01' },
    { id: 'lamp', label: '站台灯', title: '查看站台灯', number: '02' },
    { id: 'board', label: '线路牌', title: '翻一翻线路牌', number: '03' }
]

const icon = (name) => `<span class="maple-icon maple-icon--${name}" aria-hidden="true"></span>`

export default function createMapleHud()
{
    const hud = document.createElement('div')
    hud.className = 'maple-hud'
    hud.innerHTML = `
        <header class="maple-heading" data-no-navigation>
            <p class="maple-eyebrow"><span></span> A LITTLE WAY HOME / 006</p>
            <h1>枫谷电车站<span>。</span></h1>
            <p class="maple-intro">不赶路，坐下一班秋天。</p>
            <p class="maple-summary" data-maple-summary role="status" aria-atomic="true"></p>
        </header>
        <div class="maple-markers">
            ${controls.map(({ id, title, number }) => `
                <button type="button" class="maple-marker" data-maple-marker="${id}" data-no-navigation
                    aria-label="${title}" aria-pressed="false" title="${title}" hidden>
                    ${icon(id)}<span class="maple-marker__label">${number} · ${title}</span>
                </button>`).join('')}
        </div>
        <section class="maple-panel" data-maple-panel data-no-navigation aria-labelledby="maple-panel-title" hidden>
            <button class="maple-close" type="button" data-maple-reset aria-label="关闭详情并返回全景">×</button>
            <p class="maple-category" data-maple-category></p>
            <h2 id="maple-panel-title" data-maple-title></h2>
            <p class="maple-description" data-maple-description></p>
            <button class="maple-action" type="button" data-maple-action></button>
            <p class="maple-status" data-maple-status role="status" aria-atomic="true"></p>
        </section>
        <footer class="maple-footer">
            <p class="maple-hint"><span>拖动环顾 · 滚轮缩放 · 点一点，慢慢逛</span><span>拖动环顾 · 双指缩放 · 点一点，慢慢逛</span></p>
            <nav class="maple-controls" aria-label="探索枫谷电车站" data-no-navigation>
                ${controls.map(({ id, label, number }) => `
                    <button type="button" data-maple-focus="${id}" aria-pressed="false">${icon(id)}<span class="maple-control-number">${number}</span>${label}</button>`).join('')}
                <button type="button" data-maple-reset aria-label="返回电车站全景">${icon('overview')}全景</button>
            </nav>
        </footer>`
    hud.appendChild(createSceneSwitcher('maple'))
    return hud
}
