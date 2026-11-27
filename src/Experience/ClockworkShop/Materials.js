import * as THREE from 'three'
import { canvasTexture } from './Craft.js'

export default function createMaterials()
{
    let seed = 7407
    const random = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296 }
    const grain = canvasTexture(512, 1024, (c, w, h) =>
    {
        c.fillStyle = '#a27a50'; c.fillRect(0, 0, w, h)
        for(let i = 0; i < 560; i++)
        {
            const x = random() * w
            c.strokeStyle = i % 3 ? `rgba(48,27,15,${0.025 + random() * 0.1})` : `rgba(245,215,164,${random() * 0.19})`
            c.lineWidth = 0.4 + random() * 2.8; c.beginPath(); c.moveTo(x, 0)
            c.bezierCurveTo(x + Math.sin(i) * 28, h * 0.3, x + Math.cos(i) * 23, h * 0.65, x + Math.sin(i * 0.7) * 12, h)
            c.stroke()
        }
        for(let n = 0; n < 6; n++)
        {
            const x = 40 + random() * (w - 80), y = random() * h
            for(let r = 1; r < 10; r++)
            {
                c.strokeStyle = `rgba(45,26,12,${0.12 - r * 0.008})`; c.lineWidth = 1
                c.beginPath(); c.ellipse(x, y, r * 2, r * 9, 0.04, 0, Math.PI * 2); c.stroke()
            }
        }
    })
    const plaster = canvasTexture(256, 256, (c, w, h) =>
    {
        c.fillStyle = '#99a59a'; c.fillRect(0, 0, w, h)
        for(let i = 0; i < 13000; i++)
        {
            c.fillStyle = random() > 0.5 ? 'rgba(255,245,217,.07)' : 'rgba(22,35,29,.055)'
            c.fillRect(random() * w, random() * h, 1 + random() * 3, 1 + random() * 3)
        }
    })
    const paper = canvasTexture(768, 512, (c, w, h) =>
    {
        c.fillStyle = '#d7c697'; c.fillRect(0, 0, w, h)
        c.strokeStyle = '#9e9f87'; c.lineWidth = 0.6
        for(let x = 20; x < w; x += 24) { c.beginPath(); c.moveTo(x, 20); c.lineTo(x, h - 20); c.stroke() }
        for(let y = 20; y < h; y += 24) { c.beginPath(); c.moveTo(20, y); c.lineTo(w - 20, y); c.stroke() }
        c.strokeStyle = '#43544e'; c.lineWidth = 2
        for(const [x, y, r] of [[270, 264, 148], [475, 310, 78], [550, 178, 63]])
        {
            for(const scale of [1, 0.87, 0.24]) { c.beginPath(); c.arc(x, y, r * scale, 0, Math.PI * 2); c.stroke() }
            for(let a = 0; a < 30; a++)
            {
                const angle = a / 30 * Math.PI * 2
                c.beginPath(); c.moveTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r)
                c.lineTo(x + Math.cos(angle) * (r + 9), y + Math.sin(angle) * (r + 9)); c.stroke()
            }
        }
        c.fillStyle = '#34463e'; c.font = '24px Georgia'; c.fillText('CALIBRE No. 07   /   ATELIER', 38, 48)
        c.font = '15px monospace'; c.fillText('ESCAPEMENT ASSEMBLY · 1:4', 420, 474)
        c.strokeRect(18, 18, w - 36, h - 36)
    })
    const rug = canvasTexture(1024, 640, (c, w, h) =>
    {
        c.fillStyle = '#713e35'; c.fillRect(0, 0, w, h)
        for(const [inset, color, line] of [[12, '#c9a66c', 7], [32, '#253e3d', 22], [58, '#c29a61', 4], [75, '#273f3d', 4]])
        { c.strokeStyle = color; c.lineWidth = line; c.strokeRect(inset, inset, w - inset * 2, h - inset * 2) }
        const diamond = (x, y, sx, sy, color) =>
        { c.fillStyle = color; c.beginPath(); c.moveTo(x, y - sy); c.lineTo(x + sx, y); c.lineTo(x, y + sy); c.lineTo(x - sx, y); c.closePath(); c.fill() }
        diamond(w / 2, h / 2, 242, 220, '#bd975e'); diamond(w / 2, h / 2, 212, 190, '#213d3b')
        diamond(w / 2, h / 2, 155, 145, '#9a5741'); diamond(w / 2, h / 2, 104, 98, '#d2b279')
        diamond(w / 2, h / 2, 70, 67, '#2f4440')
        for(let x = 108; x < w - 90; x += 71) for(const y of [45, h - 45]) diamond(x, y, 10, 14, '#d6b77d')
        for(let y = 108; y < h - 90; y += 63) for(const x of [45, w - 45]) diamond(x, y, 12, 9, '#d6b77d')
        for(let i = 0; i < 18000; i++)
        { c.fillStyle = i % 2 ? 'rgba(240,210,154,.08)' : 'rgba(10,15,12,.1)'; c.fillRect(random() * w, random() * h, 1, 1 + random() * 3) }
    })
    // r130 expects material colors in linear space; texture.encoding handles maps separately.
    const standard = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({
        color: new THREE.Color(color).convertSRGBToLinear(), roughness, metalness, ...extra
    })
    return {
        wood: standard(grain ? 0xbda087 : 0x95643e, 0.48, 0, { map: grain, bumpMap: grain, bumpScale: 0.012 }),
        woodDark: standard(grain ? 0x75624d : 0x4c3325, 0.45, 0, { map: grain, bumpMap: grain, bumpScale: 0.008 }),
        woodLight: standard(grain ? 0xe7d8ae : 0xc69a62, 0.58, 0, { map: grain }),
        brass: standard(0xd1ad63, 0.3, 0.64), brassDark: standard(0x977c48, 0.46, 0.56),
        steel: standard(0xa9bcc0, 0.26, 0.7), ivory: standard(0xe7d8b3, 0.45),
        ink: standard(0x18252b, 0.42, 0.12), green: standard(0x234b40, 0.32, 0.12),
        felt: standard(0x35534a, 0.98), leather: standard(0x6a382c, 0.72),
        glass: new THREE.MeshPhysicalMaterial({ color: new THREE.Color(0xbbdedb).convertSRGBToLinear(), roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.13, depthWrite: false, side: THREE.DoubleSide }),
        light: new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd58b).convertSRGBToLinear() }),
        paper: standard(paper ? 0xffffff : 0xd7c697, 0.98, 0, { map: paper }),
        wall: standard(plaster ? 0x809b90 : 0x677d70, 0.99, 0, { map: plaster, bumpMap: plaster, bumpScale: 0.015 }),
        rug: standard(rug ? 0xffffff : 0x713e35, 1, 0, { map: rug, bumpMap: rug, bumpScale: 0.008 }),
        blue: standard(0x354d5a, 0.77), burgundy: standard(0x714238, 0.82), linen: standard(0xc9b990, 0.97)
    }
}
