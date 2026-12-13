// Entry point: routes, start-up and service worker registration.
import { initI18n, t } from './i18n.js';
import { addRoute, start } from './nav.js';
import { toast } from './ui.js';
import { viewHome, viewEventForm } from './views/home.js';
import { viewEvent, viewPerson, viewInvoices } from './views/event.js';
import { viewNewIndividual, viewNewShared, viewEditInvoice } from './views/invoice.js';

initI18n();

addRoute('/', viewHome);
addRoute('/new', viewEventForm);
addRoute('/e/:eid', viewEvent);
addRoute('/e/:eid/edit', viewEventForm);
addRoute('/e/:eid/shared', viewNewShared);
addRoute('/e/:eid/invoices', viewInvoices);
addRoute('/e/:eid/i/:iid', viewEditInvoice);
addRoute('/e/:eid/p/:pid', viewPerson);
addRoute('/e/:eid/p/:pid/new', viewNewIndividual);

start().catch((err) => {
  console.error(err);
  document.getElementById('app').textContent = t('error_generic');
});

// Offline support. A new version waits until the user agrees to reload,
// so nobody loses a half-filled form.
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js');
      let updateRequested = false;
      const offerUpdate = (worker) => {
        toast(t('update_available'), {
          action: t('update'),
          duration: 0,
          onAction: () => { updateRequested = true; worker.postMessage('skipWaiting'); },
        });
      };
      if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg.waiting);
      reg.addEventListener('updatefound', () => {
        const worker = reg.installing;
        worker?.addEventListener('statechange', () => {
          if (worker.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(worker);
        });
      });
      // Only reload when the user asked for the update (not when the first install takes control).
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (updateRequested) { updateRequested = false; location.reload(); }
      });
    } catch (err) {
      console.warn('Service worker registration failed', err);
    }
  });
}
