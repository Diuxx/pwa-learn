const titles = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

export function normalize(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
}

export function selectBooks(books, sort, search = '') {
  const term = normalize(search);
  return books.filter(book => !book.hidden && !book.deletedAt && normalize(book.title).includes(term))
    .sort((a, b) => {
      const difference = sort === 'title' ? 0 : b[sort] - a[sort];
      return difference || titles.compare(a.title, b.title);
    });
}

export async function fingerprint(data) {
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

export function storageMessage(error) {
  switch (error.name) {
    case 'DataError': return 'Sauvegarde Learn invalide ou incompatible. Aucune modification effectuée.';
    case 'InvalidStateError': return 'Les données locales ont changé. Actualisez la page avant de réessayer.';
    case 'PasswordException': return 'Ce PDF est protégé par un mot de passe. Choisissez une copie non protégée.';
    case 'InvalidPDFException': return 'Ce fichier n’est pas un PDF valide.';
    case 'QuotaExceededError': return 'Espace insuffisant. Libérez de la place sur votre appareil puis réessayez.';
    case 'ConstraintError': return 'Ce livre est déjà dans votre bibliothèque.';
    case 'VersionError': return 'Fermez les autres onglets de Learn puis rechargez la page.';
    case 'NotFoundError': return 'Ce livre n’est plus disponible sur cet appareil.';
    default: return 'Opération impossible. Vérifiez le fichier et l’accès au stockage local.';
  }
}
