export const $ = (selector, root = document) => root.querySelector(selector);
export const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

export const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (character) =>
      ({
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#39;',
      })[character],
  );

class Raw {
  constructor(s) {
    this.s = s;
  }
}

export const raw = (value) => new Raw(value);

const serialize = (value) =>
  value instanceof Raw
    ? value.s
    : Array.isArray(value)
      ? value.map(serialize).join('')
      : value === false || value == null
        ? ''
        : esc(value);

export const h = (strings, ...values) =>
  raw(
    strings.reduce(
      (result, part, index) => result + part + (index < values.length ? serialize(values[index]) : ''),
      '',
    ),
  );

/** `{ action: 'theme', value: 'dark' }` vira ` data-action="theme" data-value="dark"`. */
export const dataset = (values = {}) => Object.entries(values).map(([name, value]) => h` data-${name}="${value}"`);

/** `{ type: 'email', required: true }` vira ` type="email" required`. O que for falso fica de fora. */
export const attributes = (values = {}) =>
  Object.entries(values)
    .filter(([, value]) => value !== false && value != null)
    .map(([name, value]) => (value === true ? raw(` ${name}`) : h` ${raw(name)}="${value}"`));
