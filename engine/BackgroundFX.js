/**
 * BackgroundFX.js
 * ---------------
 * Fundo animado em canvas com VÁRIOS modos visuais, todos reagindo em
 * tempo real à energia média do áudio tocando nos decks (setEnergy) e a
 * "batidas" detectadas automaticamente (picos de energia).
 *
 * Modos disponíveis (BackgroundFX.MODES):
 *   - "nebula"        Névoas neon flutuando, pulsando com o som (original).
 *   - "constellation" Campo de estrelas que se conectam por proximidade,
 *                      com estrelas cadentes lançadas nas batidas fortes.
 *   - "shockwave"     Ondas de choque concêntricas que explodem do centro
 *                      a cada batida, com raios de luz girando ao fundo.
 *   - "aurora"        Fitas de luz onduladas (estilo aurora boreal) que
 *                      respiram e sobem de intensidade com a música.
 *
 * Fica atrás de toda a interface (.app) e é revelado quando o usuário
 * fica alguns segundos sem interagir (ver lógica de "idle" em script.js).
 */
export default class BackgroundFX {

    static MODES = [
        { id: "nebula", label: "🌫 Nebulosa" },
        { id: "constellation", label: "✨ Constelação" },
        { id: "shockwave", label: "💥 Onda de Choque" },
        { id: "aurora", label: "🌊 Aurora" },
    ];

    constructor(canvas, initialMode = "nebula") {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");

        this.mode = initialMode;

        // Energia suavizada (para movimentos/brilho contínuos) e energia
        // crua (para detectar batidas com precisão, sem o atraso do suavizador).
        this.energy = 0;
        this._energyAvg = 0.08;

        this.time = 0;

        // ---- Detecção de batida ----
        this._lastBeatAt = 0;
        this._beatFlash = 0; // 0..1, decai após cada batida (usado por todos os modos)

        // ---- Estado de cada modo ----
        this.nebulaParticles = [];
        this.stars = [];
        this.shootingStars = [];
        this.shockwaves = [];
        this.auroraRibbons = [];

        this._resize();
        window.addEventListener("resize", () => this._resize());

        this._createNebulaParticles();
        this._createStars();
        this._createAuroraRibbons();

        this._loop();
    }

    // =====================
    // CONFIGURAÇÃO / API PÚBLICA
    // =====================

    _resize() {
        this.canvas.width = window.innerWidth;
        this.canvas.height = window.innerHeight;
    }

    /** Troca o modo visual do fundo (ver BackgroundFX.MODES). */
    setMode(mode) {
        if (mode === this.mode) return;
        this.mode = mode;
    }

    /** value: 0..1 — energia média do áudio tocando agora nos decks. */
    setEnergy(value) {
        value = Math.max(0, Math.min(1, value));
        this.energy += (value - this.energy) * 0.15; // suaviza para movimento contínuo
        this._detectBeat(value);
    }

    /** Detecta picos de energia (batidas) comparando com uma média móvel lenta. */
    _detectBeat(value) {

        // Média móvel bem lenta, é o "chão" contra o qual comparamos os picos.
        this._energyAvg += (value - this._energyAvg) * 0.02;

        const now = performance.now();
        const risingFast = value > this._energyAvg * 1.32 + 0.045;
        const cooledDown = now - this._lastBeatAt > 220; // evita disparos repetidos na mesma batida

        if (risingFast && cooledDown && value > 0.12) {
            this._lastBeatAt = now;
            this._beatFlash = 1;
            this._onBeat();
        }
    }

    /** Reações compartilhadas a uma batida detectada, independente do modo ativo. */
    _onBeat() {

        // Onda de choque: sempre nasce uma nova, mesmo fora do modo shockwave —
        // assim o fundo sempre reforça visualmente a batida, em qualquer modo.
        this.shockwaves.push({
            x: this.canvas.width / 2 + (Math.random() - 0.5) * this.canvas.width * 0.2,
            y: this.canvas.height / 2 + (Math.random() - 0.5) * this.canvas.height * 0.2,
            radius: 10,
            alpha: 0.55,
            color: this._pickColor(),
        });
        if (this.shockwaves.length > 14) this.shockwaves.shift();

        // Estrela cadente ocasional (mais visível no modo constelação).
        if (Math.random() < 0.7) {
            const fromLeft = Math.random() < 0.5;
            this.shootingStars.push({
                x: fromLeft ? -50 : this.canvas.width + 50,
                y: Math.random() * this.canvas.height * 0.5,
                vx: (fromLeft ? 1 : -1) * (6 + Math.random() * 4),
                vy: 3 + Math.random() * 2,
                life: 1,
            });
        }
    }

    _pickColor() {
        const colors = ["0,255,242", "255,43,214", "167,66,255", "255,203,61", "57,255,136"];
        return colors[(Math.random() * colors.length) | 0];
    }

    // =====================
    // CRIAÇÃO DE PARTÍCULAS POR MODO
    // =====================

    _createNebulaParticles() {

        const colors = ["0,255,242", "255,43,214", "167,66,255", "255,203,61", "57,255,136"];
        const count = 50;

        for (let i = 0; i < count; i++) {
            this.nebulaParticles.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                r: 28 + Math.random() * 55,
                color: colors[i % colors.length],
                vx: (Math.random() - 0.5) * 0.18,
                vy: (Math.random() - 0.5) * 0.18,
                phase: Math.random() * Math.PI * 2
            });
        }
    }

    _createStars() {

        const count = 130;

        for (let i = 0; i < count; i++) {
            this.stars.push({
                x: Math.random() * this.canvas.width,
                y: Math.random() * this.canvas.height,
                r: 0.6 + Math.random() * 1.6,
                depth: 0.3 + Math.random() * 0.9, // paralaxe: estrelas "mais perto" se movem mais
                phase: Math.random() * Math.PI * 2,
                twinkleSpeed: 0.6 + Math.random() * 1.4,
            });
        }
    }

    _createAuroraRibbons() {

        const palettes = ["0,255,242", "167,66,255", "255,43,214", "57,255,136"];

        for (let i = 0; i < 4; i++) {
            this.auroraRibbons.push({
                color: palettes[i],
                baseY: this.canvas.height * (0.25 + i * 0.16),
                amplitude: 40 + i * 12,
                speed: 0.35 + i * 0.12,
                phase: Math.random() * Math.PI * 2,
                thickness: 90 + i * 20,
            });
        }
    }

    // =====================
    // LOOP PRINCIPAL
    // =====================

    _loop() {

        requestAnimationFrame(() => this._loop());
        this.time += 0.006;

        // O flash de batida decai suavemente a cada quadro (usado como brilho extra).
        this._beatFlash *= 0.9;

        const { ctx, canvas } = this;

        ctx.fillStyle = "#05050a";
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        switch (this.mode) {
            case "constellation":
                this._drawConstellation();
                break;
            case "shockwave":
                this._drawShockwaveScene();
                break;
            case "aurora":
                this._drawAurora();
                break;
            case "nebula":
            default:
                this._drawNebula();
                break;
        }

        // Ondas de choque ficam disponíveis como um leve acento em qualquer modo,
        // reforçando a sensação de que o fundo "sente" a batida da música.
        this._drawShockwaves();

        this._drawScanlines();
        this._drawVignette();
    }

    // =====================
    // MODO: NEBULOSA (original)
    // =====================

    _drawNebula() {

        const { ctx, canvas } = this;
        const pulse = 1 + this.energy * 0.55 + this._beatFlash * 0.25;

        for (const p of this.nebulaParticles) {

            p.x += p.vx * (1 + this.energy);
            p.y += p.vy * (1 + this.energy);

            if (p.x < -p.r) p.x = canvas.width + p.r;
            if (p.x > canvas.width + p.r) p.x = -p.r;
            if (p.y < -p.r) p.y = canvas.height + p.r;
            if (p.y > canvas.height + p.r) p.y = -p.r;

            const wobble = Math.sin(this.time * 2 + p.phase) * 12;
            const radius = Math.max(10, (p.r + wobble) * pulse);

            const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
            gradient.addColorStop(0, `rgba(${p.color}, ${0.22 + this.energy * 0.28 + this._beatFlash * 0.15})`);
            gradient.addColorStop(1, `rgba(${p.color}, 0)`);

            ctx.fillStyle = gradient;
            ctx.beginPath();
            ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // =====================
    // MODO: CONSTELAÇÃO
    // =====================

    _drawConstellation() {

        const { ctx, canvas } = this;
        const linkDistance = 130 + this.energy * 40;
        const drift = 0.05 + this.energy * 0.12;

        // leve gradiente de fundo, tipo céu profundo
        const bg = ctx.createRadialGradient(
            canvas.width / 2, canvas.height * 0.4, 0,
            canvas.width / 2, canvas.height * 0.4, canvas.height
        );
        bg.addColorStop(0, "rgba(30,15,60,0.35)");
        bg.addColorStop(1, "rgba(5,5,10,0)");
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // move e desenha estrelas
        for (const s of this.stars) {
            s.x += Math.sin(this.time * 0.3 + s.phase) * drift * s.depth;
            s.y += Math.cos(this.time * 0.2 + s.phase) * drift * s.depth * 0.6;

            if (s.x < 0) s.x = canvas.width;
            if (s.x > canvas.width) s.x = 0;
            if (s.y < 0) s.y = canvas.height;
            if (s.y > canvas.height) s.y = 0;
        }

        // linhas entre estrelas próximas — o coração da "constelação"
        ctx.lineWidth = 1;
        for (let i = 0; i < this.stars.length; i++) {
            const a = this.stars[i];
            for (let j = i + 1; j < this.stars.length; j++) {
                const b = this.stars[j];
                const dx = a.x - b.x;
                const dy = a.y - b.y;
                const dist = Math.sqrt(dx * dx + dy * dy);
                if (dist < linkDistance) {
                    const alpha = (1 - dist / linkDistance) * (0.12 + this.energy * 0.25 + this._beatFlash * 0.3);
                    ctx.strokeStyle = `rgba(167,120,255,${alpha})`;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                }
            }
        }

        // estrelas (com brilho/twinkle)
        for (const s of this.stars) {
            const twinkle = 0.55 + 0.45 * Math.sin(this.time * s.twinkleSpeed + s.phase);
            const glow = twinkle * (0.6 + this.energy * 0.6 + this._beatFlash * 0.7);

            ctx.beginPath();
            ctx.fillStyle = `rgba(255,255,255,${Math.min(1, 0.5 + glow * 0.5)})`;
            ctx.arc(s.x, s.y, s.r + this._beatFlash * 1.2, 0, Math.PI * 2);
            ctx.fill();

            if (glow > 0.8) {
                const haloGrad = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, s.r * 6);
                haloGrad.addColorStop(0, `rgba(180,220,255,${glow * 0.25})`);
                haloGrad.addColorStop(1, "rgba(180,220,255,0)");
                ctx.fillStyle = haloGrad;
                ctx.beginPath();
                ctx.arc(s.x, s.y, s.r * 6, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        // estrelas cadentes (lançadas nas batidas)
        for (let i = this.shootingStars.length - 1; i >= 0; i--) {
            const sh = this.shootingStars[i];
            sh.x += sh.vx * 6;
            sh.y += sh.vy * 6;
            sh.life -= 0.02;

            if (sh.life <= 0 || sh.x < -80 || sh.x > canvas.width + 80) {
                this.shootingStars.splice(i, 1);
                continue;
            }

            const tailX = sh.x - sh.vx * 14;
            const tailY = sh.y - sh.vy * 14;
            const grad = ctx.createLinearGradient(sh.x, sh.y, tailX, tailY);
            grad.addColorStop(0, `rgba(255,255,255,${sh.life})`);
            grad.addColorStop(1, "rgba(255,255,255,0)");

            ctx.strokeStyle = grad;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(sh.x, sh.y);
            ctx.lineTo(tailX, tailY);
            ctx.stroke();
        }
    }

    // =====================
    // MODO: ONDA DE CHOQUE
    // =====================

    _drawShockwaveScene() {

        const { ctx, canvas } = this;
        const cx = canvas.width / 2;
        const cy = canvas.height / 2;

        // raios de luz girando lentamente ao fundo, mais visíveis com a energia
        const rayCount = 10;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(this.time * 0.05);
        for (let i = 0; i < rayCount; i++) {
            const angle = (Math.PI * 2 * i) / rayCount;
            const length = Math.max(canvas.width, canvas.height);
            const grad = ctx.createLinearGradient(0, 0, Math.cos(angle) * length, Math.sin(angle) * length);
            grad.addColorStop(0, `rgba(167,66,255,${0.05 + this.energy * 0.06})`);
            grad.addColorStop(1, "rgba(167,66,255,0)");
            ctx.strokeStyle = grad;
            ctx.lineWidth = 40;
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.lineTo(Math.cos(angle) * length, Math.sin(angle) * length);
            ctx.stroke();
        }
        ctx.restore();

        // pulso central respirando com a energia média (mesmo sem batida detectada)
        const breathRadius = 60 + this.energy * 140 + this._beatFlash * 60;
        const breathGrad = ctx.createRadialGradient(cx, cy, 0, cx, cy, breathRadius);
        breathGrad.addColorStop(0, `rgba(0,255,242,${0.18 + this._beatFlash * 0.2})`);
        breathGrad.addColorStop(1, "rgba(0,255,242,0)");
        ctx.fillStyle = breathGrad;
        ctx.beginPath();
        ctx.arc(cx, cy, breathRadius, 0, Math.PI * 2);
        ctx.fill();
    }

    /** Ondas de choque em anel — usadas em todos os modos como reforço de batida. */
    _drawShockwaves() {

        const { ctx } = this;

        for (let i = this.shockwaves.length - 1; i >= 0; i--) {
            const w = this.shockwaves[i];

            w.radius += 6 + this.energy * 4;
            w.alpha *= 0.965;

            if (w.alpha < 0.015) {
                this.shockwaves.splice(i, 1);
                continue;
            }

            ctx.beginPath();
            ctx.strokeStyle = `rgba(${w.color},${w.alpha})`;
            ctx.lineWidth = 2.5;
            ctx.arc(w.x, w.y, w.radius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.beginPath();
            ctx.strokeStyle = `rgba(${w.color},${w.alpha * 0.4})`;
            ctx.lineWidth = 10;
            ctx.arc(w.x, w.y, w.radius * 0.94, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    // =====================
    // MODO: AURORA
    // =====================

    _drawAurora() {

        const { ctx, canvas } = this;

        for (const ribbon of this.auroraRibbons) {

            const intensity = 0.16 + this.energy * 0.35 + this._beatFlash * 0.2;

            ctx.beginPath();
            ctx.moveTo(0, ribbon.baseY);

            for (let x = 0; x <= canvas.width; x += 20) {
                const y =
                    ribbon.baseY +
                    Math.sin(x * 0.004 + this.time * ribbon.speed + ribbon.phase) * ribbon.amplitude * (1 + this.energy * 0.6);
                ctx.lineTo(x, y);
            }

            ctx.lineTo(canvas.width, canvas.height);
            ctx.lineTo(0, canvas.height);
            ctx.closePath();

            const grad = ctx.createLinearGradient(0, ribbon.baseY - ribbon.thickness, 0, ribbon.baseY + ribbon.thickness);
            grad.addColorStop(0, `rgba(${ribbon.color},0)`);
            grad.addColorStop(0.5, `rgba(${ribbon.color},${intensity})`);
            grad.addColorStop(1, `rgba(${ribbon.color},0)`);

            ctx.fillStyle = grad;
            ctx.fill();
        }

        // um leve véu de estrelas por trás da aurora dá profundidade
        for (const s of this.stars) {
            const twinkle = 0.4 + 0.3 * Math.sin(this.time * s.twinkleSpeed + s.phase);
            ctx.beginPath();
            ctx.fillStyle = `rgba(255,255,255,${twinkle * 0.5})`;
            ctx.arc(s.x, s.y * 0.6, s.r * 0.8, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // =====================
    // CAMADAS COMPARTILHADAS
    // =====================

    _drawScanlines() {
        const { ctx, canvas } = this;
        ctx.fillStyle = "rgba(255,255,255,0.012)";
        for (let y = 0; y < canvas.height; y += 3) {
            ctx.fillRect(0, y, canvas.width, 1);
        }
    }

    _drawVignette() {
        const { ctx, canvas } = this;
        const vignette = ctx.createRadialGradient(
            canvas.width / 2, canvas.height / 2, canvas.height / 3,
            canvas.width / 2, canvas.height / 2, canvas.height
        );
        vignette.addColorStop(0, "rgba(0,0,0,0)");
        vignette.addColorStop(1, "rgba(0,0,0,0.55)");
        ctx.fillStyle = vignette;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}
