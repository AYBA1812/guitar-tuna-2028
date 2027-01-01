// Small helpers for building the page. Text is always set as text, never as HTML.
function build(node, attrs, children) {
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, '');
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  node.append(...children.flat().filter((c) => c != null));
  return node;
}
export const el = (tag, attrs, ...children) => build(document.createElement(tag), attrs, children);
export const svg = (tag, attrs, ...children) => build(document.createElementNS('http://www.w3.org/2000/svg', tag), attrs, children);

// Row of buttons where exactly one is chosen.
export function choice(label, options, value, onpick) {
  const buttons = options.map(([id, text]) => el('button', {
    type: 'button', 'aria-pressed': String(id === value),
    onclick: () => { api.set(id); onpick(id); },
  }, text));
  const api = {
    node: el('div', { class: 'choice', role: 'group', 'aria-label': label }, buttons),
    set(id) { options.forEach(([o], i) => buttons[i].setAttribute('aria-pressed', String(o === id))); },
  };
  return api;
}
