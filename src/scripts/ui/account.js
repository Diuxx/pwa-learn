const silhouette = document.querySelector('#openSettings svg');
const localName = document.getElementById('accountName').textContent;
const localStatus = document.getElementById('accountStatus').textContent;

function accountStatus({ state, lastSync }) {
  const messages = {
    syncing: 'Synchronisation en cours…',
    error: 'Échec de la synchronisation',
    offline: 'Hors connexion',
    synced: lastSync ? 'Dernière synchronisation · ' + lastSync : 'Synchronisé',
  };
  return messages[state] ?? '';
}

function renderAvatar(avatar, profile, displayName) {
  if (!profile) {
    delete avatar.dataset.state;
    avatar.replaceChildren(silhouette.cloneNode(true));
    return;
  }
  avatar.dataset.state = profile.state;
  avatar.textContent = displayName.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  if (profile.photo) {
    const image = new Image();
    image.alt = '';
    image.referrerPolicy = 'no-referrer';
    image.onerror = () => image.remove();
    image.src = profile.photo;
    avatar.append(image);
  }
}

// Profile rendering stays independent of authentication and network access.
export function showAccount(profile) {
  const displayName = profile?.name?.trim() || profile?.email || localName;
  const status = profile ? accountStatus(profile) : localStatus;
  for (const avatar of document.querySelectorAll('#home .avatar')) {
    renderAvatar(avatar, profile, displayName);
  }
  document.getElementById('accountName').textContent = displayName;
  const address = document.getElementById('accountEmail');
  address.textContent = profile?.email ?? '';
  address.hidden = !profile?.email || displayName === profile.email;
  document.getElementById('accountStatus').textContent = status;
  const label = ['Compte et paramètres', displayName, profile && status].filter(Boolean).join(' · ');
  document.getElementById('openSettings').setAttribute('aria-label', label);
  document.getElementById('signIn').hidden = !!profile;
  document.getElementById('accountActions').hidden = !profile;
}
