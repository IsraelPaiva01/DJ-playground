/**
 * Knob.js
 * -------
 * Knob giratório estilo mixer de DJ. Arraste verticalmente (pra cima aumenta,
 * pra baixo diminui) para ajustar o valor. Duplo clique reseta pro padrão.
 *
 * createKnob({ label, min, max, value, step, formatValue, onChange })
 * retorna { element, setValue, getValue }
 */

import uiSound from "./UISound.js";

const MIN_ANGLE = -135;
const MAX_ANGLE = 135;
const DRAG_RANGE_PX = 180; // distância vertical (px) para percorrer a faixa toda

export function createKnob({
    label,
    min = 0,
    max = 100,
    value = 0,
    step = 1,
    formatValue = (v) => `${Math.round(v)}`,
    onChange = () => {}
}) {

    const defaultValue = value;
    let current = value;
    let dragging = false;

    const wrapper = document.createElement("div");
    wrapper.className = "knob-wrapper";

    const dial = document.createElement("div");
    dial.className = "knob-dial";
    dial.tabIndex = 0;

    const indicator = document.createElement("div");
    indicator.className = "knob-indicator";
    dial.appendChild(indicator);

    const labelEl = document.createElement("div");
    labelEl.className = "knob-label";
    labelEl.textContent = label;

    const valueEl = document.createElement("div");
    valueEl.className = "knob-value";

    wrapper.appendChild(dial);
    wrapper.appendChild(labelEl);
    wrapper.appendChild(valueEl);

    function render() {
        const ratio = (current - min) / (max - min);
        const angle = MIN_ANGLE + ratio * (MAX_ANGLE - MIN_ANGLE);
        indicator.style.transform = `rotate(${angle}deg)`;
        valueEl.textContent = formatValue(current);
    }

    function setValue(v, silent = false) {
        current = Math.min(max, Math.max(min, v));
        render();
        if (!silent) onChange(current);
    }

    let startY = 0;
    let startValue = 0;

    function onPointerDown(e) {
        dragging = true;
        startY = e.clientY;
        startValue = current;
        dial.setPointerCapture(e.pointerId);
        wrapper.classList.add("active");
    }

    function onPointerMove(e) {
        if (!dragging) return;
        const deltaY = startY - e.clientY;
        const ratio = deltaY / DRAG_RANGE_PX;
        let newValue = startValue + ratio * (max - min);
        newValue = Math.round(newValue / step) * step;
        if (newValue !== current) uiSound.tick();
        setValue(newValue);
    }

    function onPointerUp() {
        dragging = false;
        wrapper.classList.remove("active");
    }

    dial.addEventListener("pointerdown", onPointerDown);
    dial.addEventListener("pointermove", onPointerMove);
    dial.addEventListener("pointerup", onPointerUp);
    dial.addEventListener("pointercancel", onPointerUp);
    dial.addEventListener("dblclick", () => {
        uiSound.knobReset();
        setValue(defaultValue);
    });

    // Acessibilidade: setas do teclado quando o knob está focado
    dial.addEventListener("keydown", (e) => {
        if (e.key === "ArrowUp" || e.key === "ArrowRight") {
            uiSound.tick();
            setValue(current + step);
            e.preventDefault();
        } else if (e.key === "ArrowDown" || e.key === "ArrowLeft") {
            uiSound.tick();
            setValue(current - step);
            e.preventDefault();
        }
    });

    render();

    return {
        element: wrapper,
        setValue,
        getValue: () => current
    };
}
