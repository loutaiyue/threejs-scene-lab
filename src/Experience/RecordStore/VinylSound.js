const BARS = [
    { bass: 36, chord: [55, 59, 62, 64], notes: [67, 71, 69] },
    { bass: 33, chord: [55, 59, 60, 64], notes: [67, 64, 71] },
    { bass: 38, chord: [53, 57, 60, 64], notes: [69, 65, 64] },
    { bass: 31, chord: [53, 57, 59, 64], notes: [62, 69, 67] },
    { bass: 41, chord: [57, 60, 64, 67], notes: [72, 71, 67] },
    { bass: 40, chord: [55, 59, 62, 66], notes: [71, 67, 66] },
    { bass: 38, chord: [53, 57, 60, 64], notes: [69, 64, 65] },
    { bass: 31, chord: [53, 57, 59, 64], notes: [69, 62, 67] }
]
const BEAT = 60 / 74
const STEP = BEAT / 2
const VOLUME = 0.08
const LOOKAHEAD = 0.4
const MAX_VOICES = 40

export default class VinylSound
{
    constructor({ onChange = () => {} } = {})
    {
        this.onChange = onChange
        this.playing = false
        this.available = Boolean(this.getAudioContext())
        this.error = ''
        this.context = null
        this.master = null
        this.tone = null
        this.noiseBuffer = null
        this.nodes = new Set()
        this.voices = new Set()
        this.timer = null
        this.pauseTimer = null
        this.request = 0
        this.pendingResume = 0
        this.destroyed = false
        this.step = 0
        this.nextTime = 0
        this.onVisibilityChange = this.handleVisibilityChange.bind(this)
        document.addEventListener('visibilitychange', this.onVisibilityChange)
    }

    getAudioContext()
    {
        if(typeof window === 'undefined') return null
        return window.AudioContext || window.webkitAudioContext || null
    }

    track(node)
    {
        this.nodes.add(node)
        return node
    }

    createAudio()
    {
        if(this.context && this.context.state !== 'closed') return
        if(this.context) this.releaseAudio()
        const AudioContext = this.getAudioContext()
        if(!AudioContext) throw new Error('unsupported')
        const context = this.context = new AudioContext()
        this.master = this.track(context.createGain())
        this.master.gain.value = 0
        this.master.connect(context.destination)
        this.tone = this.track(context.createBiquadFilter())
        this.tone.type = 'lowpass'
        this.tone.frequency.value = 1900
        this.tone.Q.value = 0.55
        this.tone.connect(this.master)

        // A quiet, tapered noise bed generated in memory, without recordings.
        const length = Math.ceil(context.sampleRate * 2)
        this.noiseBuffer = context.createBuffer(1, length, context.sampleRate)
        const samples = this.noiseBuffer.getChannelData(0)
        const edge = Math.max(1, Math.floor(context.sampleRate * 0.012))
        let brown = 0
        for(let index = 0; index < length; index++)
        {
            const white = Math.random() * 2 - 1
            brown = (brown + white * 0.02) / 1.02
            const taper = Math.min(1, index / edge, (length - 1 - index) / edge)
            samples[index] = (white * 0.12 + brown * 0.6) * taper
        }
    }

    async toggle()
    {
        return this.setPlaying(!this.playing)
    }

    async setPlaying(enabled)
    {
        if(this.destroyed) return false
        const request = ++this.request
        this.playing = Boolean(enabled)
        this.error = ''
        if(!this.playing)
        {
            this.pausePlayback()
            this.onChange()
            return false
        }
        this.available = Boolean(this.getAudioContext())
        this.onChange()
        if(this.destroyed || request !== this.request) return this.playing
        return this.resumePlayback(request)
    }

    async resumePlayback(request)
    {
        let context
        try
        {
            // Both construction and resume run before the first await, in the gesture.
            this.cancelPause()
            this.createAudio()
            context = this.context
            this.pendingResume = request
            await context.resume()
            if(this.destroyed || request !== this.request || context !== this.context)
            {
                if(context === this.context && (!this.playing || document.hidden)) this.pausePlayback()
                return this.playing
            }
            if(document.hidden)
            {
                this.pausePlayback()
            }
            else
            {
                if(context.state !== 'running') throw new Error('suspended')
                this.startPlayback()
            }
            this.available = true
            this.error = ''
            this.onChange()
            return this.playing
        }
        catch(error)
        {
            if(this.destroyed || request !== this.request || (context && context !== this.context)) return this.playing
            this.playing = false
            this.available = false
            this.error = this.getAudioContext()
                ? '唱片暂时无法播放，请再次点击播放重试。'
                : '当前浏览器不支持唱片音效，请换用支持音频的浏览器。'
            this.releaseAudio()
            this.onChange()
            return false
        }
        finally
        {
            if(this.pendingResume === request) this.pendingResume = 0
        }
    }

    setVolume(value, duration = 0.06)
    {
        if(!this.context || !this.master) return
        const now = this.context.currentTime
        const gain = this.master.gain
        if(gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now)
        else
        {
            const current = gain.value
            gain.cancelScheduledValues(now)
            gain.setValueAtTime(current, now)
        }
        gain.linearRampToValueAtTime(value, now + duration)
    }

    startPlayback()
    {
        if(this.timer !== null || !this.playing || document.hidden || this.destroyed) return
        this.cancelPause()
        this.setVolume(VOLUME)
        this.nextTime = this.context.currentTime + 0.06
        this.startNoise(this.nextTime)
        this.schedule()
        this.timer = setInterval(() =>
        {
            try { this.schedule() }
            catch(error)
            {
                if(this.destroyed) return
                this.playing = false
                this.available = false
                this.error = '唱片播放中断，请再次点击播放重试。'
                ++this.request
                this.releaseAudio()
                this.onChange()
            }
        }, 200)
    }

    schedule()
    {
        if(this.destroyed || !this.playing || document.hidden || !this.context || this.context.state !== 'running') return
        const now = this.context.currentTime
        // Skip missed beats after throttling; never queue a burst of overdue notes.
        if(this.nextTime < now + 0.015)
        {
            const missed = Math.ceil((now + 0.04 - this.nextTime) / STEP)
            this.step = (this.step + missed) % (BARS.length * 8)
            this.nextTime += missed * STEP
        }
        for(const voice of this.voices)
        {
            if(voice.end <= now) this.releaseVoice(voice)
        }
        let scheduled = 0
        while(this.nextTime < now + LOOKAHEAD && scheduled < 4)
        {
            this.scheduleStep(this.step, this.nextTime)
            this.step = (this.step + 1) % (BARS.length * 8)
            this.nextTime += STEP
            scheduled++
        }
    }

    scheduleStep(step, time)
    {
        const bar = BARS[Math.floor(step / 8)]
        const beat = step % 8
        if(beat === 0)
        {
            bar.chord.forEach((note, index) =>
                this.note(note, time + index * 0.008, BEAT * 2.6, 0.055, index % 2 ? 'triangle' : 'sine'))
            this.note(bar.bass, time, BEAT * 1.6, 0.14, 'sine')
        }
        if(beat === 4) this.note(bar.bass + 7, time, BEAT * 0.85, 0.09, 'sine')
        if(beat === 3 || beat === 5 || beat === 7)
        {
            const index = (beat - 3) / 2
            this.note(bar.notes[index], time + BEAT * 0.055, BEAT * 0.34, 0.055, 'triangle')
        }
    }

    note(midi, time, duration, volume, type)
    {
        if(this.voices.size >= MAX_VOICES) return
        const source = this.track(this.context.createOscillator())
        const gain = this.track(this.context.createGain())
        const end = time + duration + 0.14
        source.type = type
        source.frequency.value = 440 * Math.pow(2, (midi - 69) / 12)
        gain.gain.value = 0
        gain.gain.setValueAtTime(0, time)
        gain.gain.linearRampToValueAtTime(volume, time + Math.min(0.045, duration * 0.2))
        gain.gain.exponentialRampToValueAtTime(Math.max(0.001, volume * 0.32), time + duration)
        gain.gain.linearRampToValueAtTime(0, end)
        source.connect(gain)
        gain.connect(this.tone)
        const voice = { source, gain, end }
        this.voices.add(voice)
        source.onended = () => this.releaseVoice(voice)
        source.start(time)
        source.stop(end)
    }

    startNoise(time)
    {
        if(this.voices.size >= MAX_VOICES) return
        const source = this.track(this.context.createBufferSource())
        const gain = this.track(this.context.createGain())
        source.buffer = this.noiseBuffer
        source.loop = true
        gain.gain.value = 0
        gain.gain.setValueAtTime(0, time)
        gain.gain.linearRampToValueAtTime(0.012, time + 0.18)
        source.connect(gain)
        gain.connect(this.tone)
        const voice = { source, gain, end: Infinity }
        this.voices.add(voice)
        source.onended = () => this.releaseVoice(voice)
        source.start(time)
    }

    cancelPause()
    {
        if(this.pauseTimer !== null) clearTimeout(this.pauseTimer)
        this.pauseTimer = null
    }

    pausePlayback()
    {
        if(this.timer !== null) clearInterval(this.timer)
        this.timer = null
        this.cancelPause()
        const context = this.context
        if(!context || context.state === 'closed') return
        this.setVolume(0, 0.04)
        const now = context.currentTime
        for(const voice of this.voices)
        {
            const gain = voice.gain.gain
            if(gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now)
            else
            {
                const current = gain.value
                gain.cancelScheduledValues(now)
                gain.setValueAtTime(current, now)
            }
            gain.linearRampToValueAtTime(0, now + 0.035)
            voice.end = Math.min(voice.end, now + 0.04)
            try { voice.source.stop(voice.end) } catch(error) {}
        }
        // Let envelopes finish before suspending, even when no onended event fires.
        this.pauseTimer = setTimeout(() =>
        {
            this.pauseTimer = null
            if(this.destroyed || context !== this.context || (this.playing && !document.hidden)) return
            for(const voice of Array.from(this.voices)) this.releaseVoice(voice)
            this.master.gain.cancelScheduledValues(context.currentTime)
            this.master.gain.setValueAtTime(0, context.currentTime)
            try
            {
                Promise.resolve(context.suspend()).then(() =>
                {
                    // A late suspension must not override a newer play/visibility request.
                    if(this.destroyed || context !== this.context || !this.playing || document.hidden || context.state === 'running') return
                    if(this.pendingResume === this.request) return
                    return this.resumePlayback(++this.request)
                }).catch(() => {})
            }
            catch(error) {}
        }, 70)
    }

    handleVisibilityChange()
    {
        if(this.destroyed) return
        const request = ++this.request
        if(document.hidden || !this.playing)
        {
            this.pausePlayback()
            return
        }
        if(this.context) this.resumePlayback(request).catch(() => {})
    }

    releaseVoice(voice)
    {
        if(!this.voices.delete(voice)) return
        voice.source.onended = null
        try { voice.source.stop() } catch(error) {}
        for(const node of [voice.source, voice.gain])
        {
            try { node.disconnect() } catch(error) {}
            this.nodes.delete(node)
        }
    }

    releaseAudio()
    {
        if(this.timer !== null) clearInterval(this.timer)
        this.timer = null
        this.cancelPause()
        for(const voice of Array.from(this.voices)) this.releaseVoice(voice)
        for(const node of this.nodes)
        {
            if(typeof node.stop === 'function')
            {
                node.onended = null
                try { node.stop() } catch(error) {}
            }
            try { node.disconnect() } catch(error) {}
        }
        this.nodes.clear()
        const context = this.context
        this.context = null
        this.master = null
        this.tone = null
        this.noiseBuffer = null
        this.pendingResume = 0
        if(context && context.state !== 'closed')
        {
            try { Promise.resolve(context.close()).catch(() => {}) }
            catch(error) {}
        }
    }

    destroy()
    {
        if(this.destroyed) return
        this.destroyed = true
        ++this.request
        this.playing = false
        document.removeEventListener('visibilitychange', this.onVisibilityChange)
        this.releaseAudio()
        this.onChange()
    }
}
