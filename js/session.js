// The running step of today's plan, shown as a bar at the top of every page.
import { addLog } from './store.js';

const bar = document.querySelector('#session');
let step = null, timer = 0;

export function startStep(item) {
  clearInterval(timer);
  step = { item, from: Date.now() };
  timer = setInterval(draw, 500);
  draw();
}
export const currentStep = () => step?.item.id ?? null;
function draw() {
  const left = step.item.minutes * 60 - Math.floor((Date.now() - step.from) / 1000);
  bar.hidden = false;
  bar.dataset.over = String(left <= 0);
  bar.textContent = left > 0 ? `${step.item.title} · ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} · tap when done` : `Time is up: ${step.item.title} · tap for the next step`;
}
bar.addEventListener('click', async () => {
  const { item, from } = step;
  clearInterval(timer);
  step = null;
  bar.hidden = true;
  await addLog('plan', { id: item.id, minutes: Math.min(item.minutes * 2, Math.round((Date.now() - from) / 6000) / 10) });
  if (location.hash === '#learn/today') window.dispatchEvent(new HashChangeEvent('hashchange'));
  else location.hash = '#learn/today';
});
