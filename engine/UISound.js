/**
 * UISound.js
 * ----------
 * Sonorização (SFX) sintetizada da interface: bipes, cliques e sinos curtos
 * para dar retorno sonoro em cada função (tocar/pausar, presets, knobs,
 * crossfader, carregar faixa, exportar). Tudo é gerado na hora com
 * osciladores do Web Audio API — não depende de nenhum arquivo de áudio.
 *
 * É um módulo singleton: qualquer parte do app importa a mesma instância
 * e compartilha o mesmo AudioContext leve, dedicado só a efeitos de UI
 * (totalmente separado dos AudioContexts dos decks).
 */

class UISound {

    constructor() {
        this.ctx = null;
        this.master = null;
        this.enabled = true;
        this._lastTick = 0;
    }

    setEnabled(enabled) {
        this.enabled = enabled;
    }

    _getContext() {

        if (!this.ctx) {
            this.ctx = new (window.AudioContext || window.webkitAudioContext)();
            this.master = this.ctx.createGain();
            this.master.gain.value = 0.35;
            this.master.connect(this.ctx.destination);
        }

        if (this.ctx.state === "suspended") {
            this.ctx.resume();
        }

        return this.ctx;
    }

    /** Toca um "beep" simples, com opção de glissando de frequência. */
    _tone({ freq = 440, glideTo = null, duration = 0.09, type = "sine", gain = 0.2, delay = 0 }) {

        if (!this.enabled) return;

        const ctx = this._getContext();
        const startAt = ctx.currentTime + delay;

        const osc = ctx.createOscillator();
        const env = ctx.createGain();

        osc.type = type;
        osc.frequency.setValueAtTime(freq, startAt);
        if (glideTo !== null) {
            osc.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), startAt + duration);
        }

        env.gain.setValueAtTime(0.0001, startAt);
        env.gain.exponentialRampToValueAtTime(gain, startAt + 0.008);
        env.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

        osc.connect(env).connect(this.master);
        osc.start(startAt);
        osc.stop(startAt + duration + 0.02);
    }

    /** Acorde curto de 2-3 notas (usado em confirmações). */
    _chord(freqs, { duration = 0.16, gain = 0.16, type = "triangle", stagger = 0.03 } = {}) {
        freqs.forEach((f, i) => {
            this._tone({ freq: f, duration, gain, type, delay: i * stagger });
        });
    }

    // ---- Sons genéricos de clique ----

    click() {
        this._tone({ freq: 1100, duration: 0.045, type: "square", gain: 0.12 });
    }

    // ---- Transporte (play / pause / prev / next) ----

    play() {
        this._tone({ freq: 520, glideTo: 880, duration: 0.11, type: "sine", gain: 0.2 });
    }

    pause() {
        this._tone({ freq: 700, glideTo: 340, duration: 0.11, type: "sine", gain: 0.18 });
    }

    next() {
        this._tone({ freq: 700, glideTo: 1100, duration: 0.07, type: "triangle", gain: 0.16 });
    }

    prev() {
        this._tone({ freq: 700, glideTo: 400, duration: 0.07, type: "triangle", gain: 0.16 });
    }

    // ---- Knobs / crossfader (chamado com throttle interno) ----

    tick() {

        const now = performance.now();
        if (now - this._lastTick < 55) return; // evita "metralhadora" de som durante arrasto rápido
        this._lastTick = now;

        this._tone({ freq: 1900, duration: 0.02, type: "square", gain: 0.06 });
    }

    knobReset() {
        this._tone({ freq: 300, glideTo: 900, duration: 0.09, type: "sine", gain: 0.16 });
    }

    // ---- Presets, carregamento de faixa, playlist ----

    preset() {
        this._chord([660, 990], { duration: 0.12, gain: 0.16 });
    }

    trackLoad() {
        this._tone({ freq: 420, glideTo: 1400, duration: 0.18, type: "sine", gain: 0.14 });
    }

    trackSelect() {
        this._tone({ freq: 900, duration: 0.05, type: "triangle", gain: 0.14 });
    }

    // ---- Exportação de áudio ----

    exportStart() {
        this._tone({ freq: 260, duration: 0.15, type: "sawtooth", gain: 0.12 });
    }

    exportDone() {
        this._chord([523, 659, 784], { duration: 0.18, gain: 0.18, stagger: 0.07 });
    }

    exportError() {
        this._tone({ freq: 220, glideTo: 110, duration: 0.3, type: "sawtooth", gain: 0.16 });
    }
}

export default new UISound();
