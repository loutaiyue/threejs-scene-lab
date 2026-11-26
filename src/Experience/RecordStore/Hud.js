import createSceneSwitcher from '../Shared/SceneSwitcher.js'
import './hud.css'

const icon = (body) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>'
const icons = {
    record: icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="2"/><path d="M5 10a7 7 0 0 1 5-5m4 14a7 7 0 0 0 5-5"/>'),
    sign: icon('<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M7 3v3m10-3v3M7 11h10M7 15h6"/>'),
    rain: icon('<path d="M5 13a5 5 0 1 1 5-8 4 4 0 1 1 7 8H5Zm2 3-1 3m6-3-1 4m6-4-1 3"/>'),
    reset: icon('<path d="M4 8V4m0 4h4M4 8a8 8 0 1 1-1 8"/>')
}

export default function createRecordHud()
{
    const root = document.createElement('div')
    root.className = 'record-hud'
    root.lang = 'zh-CN'
    root.innerHTML = `
        <header class="record-hud__brand">
            <p class="record-hud__eyebrow"><span class="record-hud__disc" aria-hidden="true"></span> SIDE B / AFTER RAIN</p>
            <h1>雨巷唱片店<span>。</span></h1>
            <p class="record-hud__intro">雨慢慢下，唱片慢慢转。</p>
        </header>
        <div class="record-hud__weather" aria-live="polite"><i aria-hidden="true"></i><span data-record-weather>细雨 · 唱片未播放</span></div>
        <div class="record-hud__hotspots" data-record-hotspots>
            <button type="button" class="record-hud__marker" data-record-marker="record" aria-label="探索黑胶唱机" aria-pressed="false" hidden><span>${icons.record}</span><small>黑胶唱机</small></button>
            <button type="button" class="record-hud__marker" data-record-marker="sign" aria-label="探索店铺招牌" aria-pressed="false" hidden><span>${icons.sign}</span><small>店铺招牌</small></button>
            <button type="button" class="record-hud__marker" data-record-marker="rain" aria-label="探索雨伞与天气" aria-pressed="false" hidden><span>${icons.rain}</span><small>雨停之前</small></button>
        </div>
        <section class="record-hud__panel" data-record-panel data-no-navigation aria-labelledby="record-detail-title" hidden>
            <div class="record-hud__panel-heading"><p class="record-hud__eyebrow" data-record-category></p><button class="record-hud__close" data-record-reset type="button" aria-label="关闭详情，返回街角全景">×</button></div>
            <h2 id="record-detail-title" data-record-title></h2>
            <p class="record-hud__description" data-record-description></p>
            <button class="record-hud__action" type="button" data-record-action aria-pressed="false"></button>
            <p class="record-hud__status" data-record-status role="status" aria-live="polite" aria-atomic="true"></p>
        </section>
        <footer class="record-hud__footer">
            <p class="record-hud__hint">拖动环顾 · 滚轮缩放 · 点击光点探索</p>
            <nav class="record-hud__nav" aria-label="探索唱片店" data-no-navigation>
                <button type="button" data-record-focus="record" aria-pressed="false">${icons.record}<span>黑胶唱机</span></button>
                <button type="button" data-record-focus="sign" aria-pressed="false">${icons.sign}<span>店铺招牌</span></button>
                <button type="button" data-record-focus="rain" aria-pressed="false">${icons.rain}<span>雨停之前</span></button>
                <button type="button" data-record-reset aria-label="返回街角全景">${icons.reset}<span>全景</span></button>
            </nav>
        </footer>
    `
    root.appendChild(createSceneSwitcher('records'))
    return root
}
