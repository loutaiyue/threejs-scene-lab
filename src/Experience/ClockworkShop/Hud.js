import createSceneSwitcher from '../Shared/SceneSwitcher.js'
import './hud.css'

export default function createHud()
{
    const hud = document.createElement('div')
    hud.className = 'clockwork-hud'
    const places = [['clock', '01', '落地钟'], ['watch', '02', '修表台'], ['lamp', '03', '工作灯']]
    hud.innerHTML = `
        <header class="clockwork-header" data-no-navigation><p class="clockwork-kicker">SCENE 008 / L’HEURE BLEUE</p>
            <h1>雨夜钟表铺<span>修理时间，也收藏时间。</span></h1>
            <p class="clockwork-summary" data-clockwork-summary role="status" aria-atomic="true"></p></header>
        <div class="clockwork-markers">${places.map(([id, n, label]) => `<button class="clockwork-marker" type="button" data-clockwork-marker="${id}" aria-label="查看${label}" aria-pressed="false" title="${label}" hidden><span>${n}</span></button>`).join('')}</div>
        <section class="clockwork-panel" data-clockwork-panel data-no-navigation hidden aria-labelledby="clockwork-detail-title">
            <div class="clockwork-panel-top"><p data-clockwork-category></p><button type="button" data-clockwork-reset aria-label="关闭详情">×</button></div>
            <h2 id="clockwork-detail-title" data-clockwork-title></h2><p class="clockwork-description" data-clockwork-description></p>
            <button class="clockwork-action" data-clockwork-action type="button"></button>
            <p class="clockwork-status" data-clockwork-status role="status" aria-live="polite"></p>
        </section>
        <p class="clockwork-hint"><span>拖动环顾 · 滚轮靠近 · 点击物件探索</span><span>拖动环顾 · 双指缩放 · 点击物件探索</span></p>
        <nav class="clockwork-nav" aria-label="钟表铺里的物件" data-no-navigation>
            ${places.map(([id, n, label]) => `<button type="button" data-clockwork-focus="${id}" aria-pressed="false"><span>${n}</span>${label}</button>`).join('')}
            <button class="clockwork-overview" type="button" data-clockwork-reset>全景 <span aria-hidden="true">↗</span></button>
        </nav>`
    hud.appendChild(createSceneSwitcher('clockwork'))
    return hud
}
