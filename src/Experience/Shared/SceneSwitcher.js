import './scene-switcher.css'

const destinations = [
    { id: 'room', name: '房间里的小事', short: '房间', number: '01' },
    { id: 'observatory', name: '山脊观星台', short: '观星台', number: '02' },
    { id: 'records', name: '雨巷唱片店', short: '唱片店', number: '03' },
    { id: 'tide', name: '潮汐邮局', short: '邮局', number: '04' },
    { id: 'greenhouse', name: '雪夜温室', short: '温室', number: '05' },
    { id: 'maple', name: '枫谷电车站', short: '电车站', number: '06' },
    { id: 'clockwork', name: '雨夜钟表铺', short: '钟表铺', number: '08' }
]

export function sceneUrl(id, location = window.location.href)
{
    const url = new URL(location)
    if(id === 'room') url.searchParams.delete('scene')
    else url.searchParams.set('scene', id)
    return url.pathname + url.search + url.hash
}

export default function createSceneSwitcher(active)
{
    const wrapper = document.createElement('details')
    wrapper.className = 'scene-switcher'
    wrapper.setAttribute('data-no-navigation', '')
    const current = destinations.find((item) => item.id === active) || destinations[0]
    const summary = document.createElement('summary')
    summary.setAttribute('aria-label', '切换场景，当前为' + current.name)
    summary.innerHTML = '<span class="scene-switcher__number">' + current.number + '</span><span>' + current.short + '</span><span class="scene-switcher__chevron" aria-hidden="true">⌄</span>'
    wrapper.appendChild(summary)
    const nav = document.createElement('nav')
    nav.setAttribute('aria-label', '选择场景')
    for(const item of destinations)
    {
        const link = document.createElement('a')
        link.href = sceneUrl(item.id)
        link.setAttribute('aria-label', item.name)
        link.innerHTML = '<span>' + item.number + '</span>' + item.name
        if(item.id === active) link.setAttribute('aria-current', 'page')
        nav.appendChild(link)
    }
    wrapper.appendChild(nav)
    return wrapper
}
