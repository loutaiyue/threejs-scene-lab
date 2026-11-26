import createSceneSwitcher from '../Shared/SceneSwitcher.js'
import './hud.css'

const icon = (body) => '<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + body + '</svg>'
const icons = {
    mail: icon('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6M4 17l5-5m11 5-5-5"/>'),
    beacon: icon('<path d="M7 21h10M8 21l1.5-12h5L16 21M8 9h8M9 9V5l3-2 3 2v4M3 5l2 1m16-1-2 1M2 10h3m14 0h3M10 15h4"/>'),
    tide: icon('<path d="M2 8c3-4 5 4 8 0s5 4 8 0 4 0 4 0M2 14c3-4 5 4 8 0s5 4 8 0 4 0 4 0M4 20h16"/>'),
    reset: icon('<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/><circle cx="12" cy="12" r="3"/>'),
    close: icon('<path d="m6 6 12 12M18 6 6 18"/>')
}

const places = [
    { key: 'mail', label: '寄一封信' },
    { key: 'beacon', label: '航标灯' },
    { key: 'tide', label: '潮来潮往' }
]
let nextHudId = 0

export default function createTideHud()
{
    const root = document.createElement('div')
    const titleId = 'tide-detail-title-' + ++nextHudId
    root.className = 'tide-hud'
    root.lang = 'zh-CN'
    root.innerHTML = `
        <header class="tide-hud__brand">
            <div class="tide-hud__masthead">
                <span class="tide-hud__postmark" aria-hidden="true">${icons.mail}<span>004</span></span>
                <div>
                    <p class="tide-hud__eyebrow" lang="en">LETTERS / TO THE SEA</p>
                    <h1 class="tide-hud__title">潮汐邮局</h1>
                </div>
            </div>
            <p class="tide-hud__intro">把想念，寄往海的另一边。</p>
            <p class="tide-hud__summary"><span class="tide-hud__status-dot" aria-hidden="true"></span><span data-tide-summary>低潮 · 航标灯已亮</span></p>
        </header>
        <div class="tide-hud__hotspots" data-tide-hotspots data-no-navigation>
            ${places.map(({ key, label }) => `
                <button class="tide-hud__marker" type="button" data-tide-marker="${key}" aria-label="探索${label}" title="${label}" aria-pressed="false" hidden>
                    <span class="tide-hud__marker-icon">${icons[key]}</span><span class="tide-hud__marker-label">${label}</span>
                </button>
            `).join('')}
        </div>
        <section class="tide-hud__panel" data-tide-panel data-no-navigation aria-labelledby="${titleId}" hidden>
            <div class="tide-hud__panel-heading">
                <p class="tide-hud__category" data-tide-category></p>
                <button class="tide-hud__close" type="button" data-tide-reset aria-label="关闭详情，返回邮局全景" title="关闭详情">${icons.close}</button>
            </div>
            <h2 class="tide-hud__detail-title" id="${titleId}" data-tide-title></h2>
            <p class="tide-hud__description" data-tide-description></p>
            <button class="tide-hud__action" type="button" data-tide-action aria-pressed="false"></button>
            <p class="tide-hud__status" data-tide-status role="status" aria-live="polite" aria-atomic="true"></p>
        </section>
        <footer class="tide-hud__footer">
            <p class="tide-hud__hint">拖动看海 · 轻点探索</p>
            <nav class="tide-hud__nav" aria-label="探索潮汐邮局" data-no-navigation>
                ${places.map(({ key, label }) => `
                    <button type="button" data-tide-focus="${key}" aria-label="探索${label}" title="${label}" aria-pressed="false">${icons[key]}<span>${label}</span></button>
                `).join('')}
                <button class="tide-hud__overview" type="button" data-tide-reset aria-label="返回邮局全景" title="返回邮局全景">${icons.reset}<span>全景</span></button>
            </nav>
        </footer>
    `
    root.appendChild(createSceneSwitcher('tide'))
    return root
}
