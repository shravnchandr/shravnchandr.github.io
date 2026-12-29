/**
 * js/tonearm.js — reading progress, drawn as the needle moving across the cover's record.
 * Parked on the rim at the top of the page; on the outer groove once you start reading; near
 * the inner grooves at the back cover. Stays parked when motion is reduced.
 */
import { $, motionOff } from './utils.js';
import { state } from './tracks.js';

const REST = 88, OUTER = 95, INNER = 111;   // degrees; rest = the rim (lead-in groove)
let queued = false;

export function placeArm() {
    queued = false;
    const swing = $('#swing');
    if (!swing) return;
    const max = document.documentElement.scrollHeight - innerHeight;
    const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
    const parked = motionOff() || (p < 0.004 && !state.playing);
    const a = parked ? REST : OUTER + (INNER - OUTER) * p;
    swing.style.transform = `translate(95px,4px) rotate(${a.toFixed(2)}deg)`;
}

export function initTonearm() {
    const queue = () => { if (!queued) { queued = true; requestAnimationFrame(placeArm); } };
    addEventListener('scroll', queue, { passive: true });
    addEventListener('resize', queue);
    placeArm();
}
