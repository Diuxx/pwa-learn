import { getSession, loginUrl, logout } from '../services/identity-api.js';
import { showAccount } from './account.js';

export function startIdentity(notify) {
  const signIn = document.getElementById('signIn');
  const signOut = document.getElementById('signOut');
  const retry = document.getElementById('retrySession');
  const confirmation = document.getElementById('confirmLogout');
  const cancel = document.getElementById('cancelLogout');
  const confirm = document.getElementById('logout');
  const settings = document.getElementById('settings');
  let profile = null;
  let checking;
  let signingOut = false;
  let failure = '';

  const url = new URL(location.href);
  let returning = url.searchParams.get('auth') === 'connected';
  if (url.searchParams.has('auth')) {
    url.searchParams.delete('auth');
    history.replaceState(history.state, '', url.href);
  }

  function render() {
    const offline = !navigator.onLine;
    const busy = !!checking || signingOut;
    let status = profile ? 'Bibliothèque locale partagée entre les comptes de ce navigateur, sans synchronisation.' : undefined;
    if (failure) status = failure;
    if (checking && !profile) status = 'Vérification de la session…';
    if (signingOut) status = 'Déconnexion…';
    if (offline) status = 'Hors connexion · Bibliothèque locale disponible.';
    const state = offline ? 'offline' : failure ? 'error' : 'connected';
    showAccount(profile && { ...profile, state, photo: offline ? null : profile.photo }, status);
    retry.hidden = !failure || offline;
    retry.disabled = busy;
    signIn.hidden = !!profile || !retry.hidden;
    signIn.disabled = busy || offline;
    signOut.hidden = !profile || !confirmation.hidden;
    signOut.disabled = busy || offline;
    confirm.disabled = busy || offline;
    cancel.disabled = signingOut;
  }

  async function refresh() {
    if (checking || signingOut || !navigator.onLine) return;
    const controller = new AbortController();
    checking = controller;
    const timeout = setTimeout(() => controller.abort(), 12000);
    render();
    try {
      const session = await getSession(controller.signal);
      if (checking !== controller) return;
      if (profile?.id !== session?.id) confirmation.hidden = true;
      profile = session;
      failure = '';
      if (returning) {
        notify(profile ? 'Compte Google connecté.' : 'Connexion non confirmée. Réessayez depuis votre profil.');
        returning = false;
      }
    } catch {
      if (checking === controller) failure = 'Session non vérifiée. La bibliothèque reste disponible en local.';
    } finally {
      clearTimeout(timeout);
      if (checking === controller) {
        checking = null;
        render();
      }
    }
  }

  signIn.onclick = () => location.assign(loginUrl(location.href));
  retry.onclick = refresh;
  signOut.onclick = () => {
    confirmation.hidden = false;
    render();
    cancel.focus();
  };
  cancel.onclick = () => {
    confirmation.hidden = true;
    render();
    signOut.focus();
  };
  settings.addEventListener('close', () => {
    if (confirmation.hidden) return;
    confirmation.hidden = true;
    render();
  });
  confirm.onclick = async () => {
    signingOut = true;
    render();
    try {
      await logout();
      profile = null;
      failure = '';
      settings.close();
      notify('Déconnexion effectuée. Bibliothèque locale conservée.');
    } catch {
      failure = 'Déconnexion non confirmée. Vérifiez la session.';
    } finally {
      signingOut = false;
      confirmation.hidden = true;
      render();
    }
  };

  window.addEventListener('offline', () => {
    checking?.abort();
    checking = null;
    render();
  });
  window.addEventListener('online', refresh);
  window.addEventListener('focus', refresh);
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') refresh();
  });
  render();
  refresh();
}
