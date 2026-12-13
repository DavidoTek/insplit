// Hash router with real browser history, so the Android back gesture and the
// in-app back button behave the same. Each history entry stores its depth, so the
// back button can tell whether there is an in-app page to go back to.
import { t, initI18n } from './i18n.js';
import { confirmDialog, toast } from './ui.js';

const LAST_EVENT_KEY = 'insplit.lastEvent';
const routes = [];
let current = null; // { path, view, state }
let renderToken = 0;
let pendingReset = null;

export function addRoute(pattern, view) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  routes.push({ re, keys, view });
}

export function currentPath() {
  const h = location.hash.replace(/^#/, '');
  return h.startsWith('/') ? h : '/';
}

const depth = () => history.state?.depth ?? 0;

function saveScroll() {
  history.replaceState({ ...(history.state || {}), scroll: window.scrollY }, '');
}

async function confirmLeave() {
  if (!current?.view?.isDirty?.()) return true;
  return confirmDialog(t('discard_changes'), { ok: t('discard'), danger: true });
}

/** Navigates to a path. replace: replace the current history entry instead of pushing. */
export async function go(path, { replace = false, force = false } = {}) {
  if (!force && !(await confirmLeave())) return;
  if (replace) {
    history.replaceState({ depth: depth() }, '', '#' + path);
  } else {
    saveScroll();
    history.pushState({ depth: depth() + 1 }, '', '#' + path);
  }
  await render();
}

/** In-app back: uses browser history when possible, otherwise replaces with the fallback path. */
export async function back(fallback = '/', { force = false } = {}) {
  if (!force && !(await confirmLeave())) return;
  if (depth() > 0) {
    if (current?.view) current.view.isDirty = null; // already confirmed
    history.back();
  } else {
    await go(fallback, { replace: true, force: true });
  }
}

/** Clears the in-app history and shows path (e.g. the event list after deleting an event). */
export function resetTo(path) {
  const d = depth();
  if (current?.view) current.view.isDirty = null;
  if (d > 0) {
    pendingReset = path;
    history.go(-d);
  } else {
    go(path, { replace: true, force: true });
  }
}

/** Re-renders the current page, e.g. after data or language changed. */
export function refresh() {
  initI18n();
  return render({ keepScroll: true });
}

async function render({ keepScroll = false } = {}) {
  const path = currentPath();
  const token = ++renderToken;
  let match = null;
  for (const r of routes) {
    const m = path.match(r.re);
    if (m) {
      match = { view: r.view, params: Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])])) };
      break;
    }
  }
  if (!match) return go('/', { replace: true, force: true });

  let view;
  try {
    view = await match.view(match.params);
  } catch (err) {
    console.error(err);
    view = { redirect: '/', error: true };
  }
  if (token !== renderToken) { view?.cleanup?.(); return; }
  if (view.redirect) {
    if (view.error || view.notFound) toast(view.error ? t('error_generic') : t('not_found'));
    return go(view.redirect, { replace: true, force: true });
  }

  current?.view?.cleanup?.();
  current = { path, view, state: history.state };

  const app = document.getElementById('app');
  app.replaceChildren(view.node);
  document.title = view.title ? `${view.title} · insplit` : 'insplit';

  // Remember the open event so the app reopens it next time.
  if (match.params.eid) localStorage.setItem(LAST_EVENT_KEY, match.params.eid);
  else if (path === '/') localStorage.removeItem(LAST_EVENT_KEY);

  const scroll = keepScroll ? window.scrollY : (history.state?.scroll ?? 0);
  window.scrollTo(0, scroll);
  if (!keepScroll) {
    // Move focus to the page heading so screen readers announce the new page.
    const target = view.focus || view.node.querySelector('h1');
    target?.focus({ preventScroll: true });
  }
}

async function onPopState() {
  if (pendingReset) {
    history.replaceState({ depth: 0 }, '', '#' + pendingReset);
    pendingReset = null;
    render();
    return;
  }
  if (current?.view?.isDirty?.()) {
    const leaving = current;
    const ok = await confirmDialog(t('discard_changes'), { ok: t('discard'), danger: true });
    if (!ok) {
      // Restore the page we tried to leave without re-rendering it.
      history.pushState(leaving.state, '', '#' + leaving.path);
      return;
    }
  }
  render();
}

export async function start() {
  history.scrollRestoration = 'manual';
  window.addEventListener('popstate', onPopState);
  window.addEventListener('beforeunload', (e) => {
    if (current?.view?.isDirty?.()) { e.preventDefault(); e.returnValue = ''; }
  });
  // Intercept internal links so they go through go() (keeps depth + dirty checks).
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#/"]');
    if (!a || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    go(a.getAttribute('href').slice(1));
  });

  const path = currentPath();
  const last = localStorage.getItem(LAST_EVENT_KEY);
  if (path === '/' && !history.state) {
    history.replaceState({ depth: 0 }, '', '#/');
    if (last) {
      const { getEvent } = await import('./db.js');
      if (await getEvent(last).catch(() => null)) {
        // Push the event on top of the list, so "back" leads to the event list.
        history.pushState({ depth: 1 }, '', `#/e/${encodeURIComponent(last)}`);
      }
    }
  } else if (!history.state) {
    history.replaceState({ depth: 0 }, '', '#' + path);
  }
  await render();
}

export const isCurrentPath = (p) => current?.path === p;
