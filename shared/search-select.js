// Puts a search field in front of a <select>. The select stays the source of truth: it is only hidden, and still fires "change".
let count = 0;

/**
 * nothing: a function returning the message for a search without results.
 * Returns show(), to call after changing the select's value or options from code.
 */
export function searchable(select, nothing) {
  const list = Object.assign(document.createElement('div'), { className: 'search-list', id: `search-list-${++count}`, popover: 'manual', role: 'listbox' });
  const input = Object.assign(document.createElement('input'), { type: 'text', className: 'search-select', role: 'combobox', autocomplete: 'off', spellcheck: false });
  input.setAttribute('aria-label', select.getAttribute('aria-label') ?? select.labels[0]?.firstChild.textContent.trim() ?? '');
  input.setAttribute('aria-controls', list.id);
  input.setAttribute('aria-autocomplete', 'list');
  input.setAttribute('aria-expanded', 'false');
  list.setAttribute('aria-label', input.getAttribute('aria-label'));
  select.before(input);
  select.hidden = true;
  document.body.append(list);

  let active = null;
  const isOpen = () => list.matches(':popover-open');
  const rows = () => [...list.querySelectorAll('[role=option]')];
  const show = () => { if (!isOpen()) input.value = input.title = select.value; };

  function activate(row) {
    active?.classList.remove('active');
    active = row;
    row?.classList.add('active');
    row?.scrollIntoView({ block: 'nearest' });
    if (row) input.setAttribute('aria-activedescendant', row.id); else input.removeAttribute('aria-activedescendant');
  }

  function fill(query) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean), typed = words.join(' ');
    const starts = option => option.value.toLowerCase().startsWith(typed);
    let id = 0;
    list.replaceChildren(...[...select.querySelectorAll('optgroup')].flatMap(({ label, children }) => {
      const found = [...children].filter(option => words.every(word => option.value.toLowerCase().includes(word)))
        .sort((a, b) => starts(b) - starts(a)); // names that begin with the search come first
      if (!found.length) return [];
      const group = document.createElement('div'), heading = Object.assign(document.createElement('div'), { className: 'heading', textContent: label });
      group.role = 'group';
      group.ariaLabel = label;
      heading.ariaHidden = 'true';
      group.append(heading, ...found.map(option => {
        const row = Object.assign(document.createElement('div'), { id: `${list.id}-${id++}`, role: 'option', textContent: option.value });
        row.ariaSelected = String(option.value === select.value);
        return row;
      }));
      return [group];
    }));
    const all = rows();
    if (!all.length) list.append(Object.assign(document.createElement('p'), { role: 'status', textContent: nothing() }));
    list.scrollTop = 0;
    activate((typed ? all.find(row => row.textContent.toLowerCase().startsWith(typed)) : all.find(row => row.ariaSelected === 'true')) ?? all[0] ?? null);
  }

  function open(query = '') {
    if (!isOpen()) {
      const box = input.getBoundingClientRect();
      list.style.left = `${Math.max(8, Math.min(box.left, innerWidth - 268))}px`;
      list.style.top = `${box.bottom + 4}px`;
      list.style.maxHeight = `${Math.max(160, Math.min(420, innerHeight - box.bottom - 16))}px`;
      list.showPopover();
      input.setAttribute('aria-expanded', 'true');
    }
    fill(query);
  }
  function close() {
    if (!isOpen()) return;
    list.hidePopover();
    input.setAttribute('aria-expanded', 'false');
    activate(null);
    show(); // an unfinished search goes back to the font in use
  }
  function choose(row) {
    if (!row) return;
    const changed = row.textContent !== select.value;
    select.value = row.textContent;
    close();
    if (changed) select.dispatchEvent(new Event('change', { bubbles: true }));
  }

  input.addEventListener('mousedown', e => {
    if (isOpen() || e.button) return;
    e.preventDefault(); // the browser would put its cursor inside the name; select all of it, so typing replaces it
    input.focus();
    input.select();
    open();
  });
  input.addEventListener('input', e => { e.stopPropagation(); open(input.value); });
  input.addEventListener('blur', close);
  input.addEventListener('keydown', e => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (by) {
      e.preventDefault();
      if (!isOpen()) { input.select(); open(); return; }
      const all = rows();
      activate(all[Math.max(0, Math.min(all.length - 1, all.indexOf(active) + by))] ?? null);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (isOpen()) { choose(active); input.select(); } else open();
    } else if (e.key === 'Escape' && isOpen()) { e.preventDefault(); close(); input.select(); }
  });
  list.addEventListener('mousedown', e => e.preventDefault()); // keep the cursor in the field, so blur does not close the list
  list.addEventListener('click', e => choose(e.target.closest('[role=option]')));
  addEventListener('resize', close);
  return show;
}
