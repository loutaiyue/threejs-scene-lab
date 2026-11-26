import './hud.css'
import createSceneSwitcher from '../Shared/SceneSwitcher.js'

let hudCount = 0

const icon = (paths) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`

const icons = {
    ridge: icon('<path d="m3 18 5-7 4 4 4-6 5 9H3Z"/><path d="M17 3a3 3 0 0 0 4 4 4 4 0 0 1-4-4Z"/><path d="M6 5v2m-1-1h2"/>'),
    telescope: icon('<path d="m4 8 12-5 3 7-12 5-3-7Z"/><path d="m16 3 2-1 4 9-2 1M4 9l-2 1 2 4 2-1m6 0v4m-4 5 4-5 4 5"/>'),
    stars: icon('<path d="m4 17 5-9 6 6 5-10"/><circle cx="4" cy="17" r="2"/><circle cx="9" cy="8" r="2"/><circle cx="15" cy="14" r="2"/><circle cx="20" cy="4" r="2"/><path d="M4 4v2M3 5h2m14 14v2m-1-1h2"/>'),
    lantern: icon('<path d="M9 6V4a3 3 0 0 1 6 0v2M7 7h10l2 13H5L7 7Zm-1 0h12M4 22h16"/><path d="M12 10v7m-2-2 2 2 2-2"/>'),
    overview: icon('<circle cx="12" cy="12" r="8"/><path d="m15 9-2 4-4 2 2-4 4-2ZM12 2v2m0 16v2M2 12h2m16 0h2"/>'),
    back: icon('<path d="m10 6-6 6 6 6M4 12h16"/>'),
    close: icon('<path d="m6 6 12 12M18 6 6 18"/>')
}

/** Build a detached overlay. The scene controller owns selection and actions. */
export default function createObservatoryHud()
{
    const root = document.createElement('div')
    const panelId = `observatory-panel-${++hudCount}`
    const titleId = `${panelId}-title`

    root.className = 'observatory-hud'
    root.lang = 'zh-CN'
    root.innerHTML = `
        <header class="observatory-hud__brand">
            <span class="observatory-hud__brand-mark">${icons.ridge}</span>
            <div>
                <h1 class="observatory-hud__heading">山脊观星台</h1>
                <p class="observatory-hud__intro">循着山灯，走近一整片星空。</p>
            </div>
        </header>


        <div class="observatory-hud__hotspots" data-observatory-hotspots>
            <button class="observatory-hud__marker observatory-hud__control" type="button" data-observatory-marker="telescope" aria-label="探索望远镜" hidden>
                <span class="observatory-hud__marker-glyph">${icons.telescope}</span>
                <span class="observatory-hud__marker-label" aria-hidden="true">望远镜</span>
            </button>
            <button class="observatory-hud__marker observatory-hud__control" type="button" data-observatory-marker="stars" aria-label="探索星图" hidden>
                <span class="observatory-hud__marker-glyph">${icons.stars}</span>
                <span class="observatory-hud__marker-label" aria-hidden="true">星图</span>
            </button>
            <button class="observatory-hud__marker observatory-hud__marker--warm observatory-hud__control" type="button" data-observatory-marker="lantern" aria-label="探索引路灯" hidden>
                <span class="observatory-hud__marker-glyph">${icons.lantern}</span>
                <span class="observatory-hud__marker-label" aria-hidden="true">引路灯</span>
            </button>
        </div>

        <section class="observatory-hud__panel" data-observatory-panel data-no-navigation aria-labelledby="${titleId}" hidden>
            <div class="observatory-hud__panel-head">
                <div class="observatory-hud__panel-heading">
                    <p class="observatory-hud__category" data-observatory-category>穹顶观测</p>
                    <h2 class="observatory-hud__panel-title" id="${titleId}" data-observatory-title tabindex="-1">望远镜</h2>
                </div>
                <button class="observatory-hud__close observatory-hud__control" type="button" data-observatory-reset aria-label="关闭详情，返回全景">${icons.close}</button>
            </div>
            <p class="observatory-hud__description" data-observatory-description>透过穹顶的狭缝，让目光越过山脊，停在遥远的星光里。</p>
            <button class="observatory-hud__action observatory-hud__control" type="button" data-observatory-action aria-pressed="false">开始观测</button>
            <p class="observatory-hud__status" data-observatory-status role="status" aria-live="polite" aria-atomic="true"></p>
        </section>

        <footer class="observatory-hud__footer">
            <p class="observatory-hud__hint">拖动环顾 · 滚轮缩放 · 点击光点探索</p>
            <nav class="observatory-hud__nav" aria-label="探索观星台" data-no-navigation>
                <button class="observatory-hud__nav-button observatory-hud__control" type="button" data-observatory-focus="telescope" aria-pressed="false">${icons.telescope}<span>望远镜</span></button>
                <button class="observatory-hud__nav-button observatory-hud__control" type="button" data-observatory-focus="stars" aria-pressed="false">${icons.stars}<span>星图</span></button>
                <button class="observatory-hud__nav-button observatory-hud__nav-button--warm observatory-hud__control" type="button" data-observatory-focus="lantern" aria-pressed="false">${icons.lantern}<span>引路灯</span></button>
                <button class="observatory-hud__nav-button observatory-hud__nav-button--overview observatory-hud__control" type="button" data-observatory-reset aria-label="返回观星台全景">${icons.overview}<span>全景</span></button>
            </nav>
        </footer>
    `

    root.appendChild(createSceneSwitcher('observatory'))
    root.querySelector('[data-observatory-panel]').id = panelId
    root.querySelectorAll('[data-observatory-marker], [data-observatory-focus]').forEach((button) =>
    {
        button.setAttribute('aria-controls', panelId)
    })

    return root
}
