const silhouette = document.querySelector('#openSettings svg');
const localName = document.getElementById('accountName').textContent;
const localStatus = document.getElementById('accountStatus').textContent;

function renderAvatar(avatar, profile, displayName) {
  if (!profile) {
    if (!avatar.dataset.state) return;
    delete avatar.dataset.state;
    avatar.replaceChildren(silhouette.cloneNode(true));
    return;
  }
  avatar.dataset.state = profile.state;
  const initials = displayName.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  if (avatar.firstChild?.nodeValue === initials && avatar.querySelector('img')?.src === profile.photo) return;
  avatar.textContent = initials;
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
export function showAccount(profile, status = localStatus) {
  const displayName = profile?.name?.trim() || profile?.email || localName;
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
}
