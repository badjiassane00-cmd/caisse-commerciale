import { hashPassword } from './passwordService.js';

const allowedRoles = new Set(['MEMBRE', 'PRESIDENTE', 'TRESORIERE']);

function isManager(user) {
  return user.role === 'PRESIDENTE' || user.role === 'TRESORIERE';
}

function normalizeName(value) {
  return value.trim().replace(/\s+/g, ' ');
}

function nameKey(value) {
  return normalizeName(value).toLocaleLowerCase('fr-FR');
}

export function publicMember(user) {
  const { id, nom, email, telephone, role, actif } = user;
  return { id, nom, email: email ?? null, telephone: telephone ?? null, role, actif: actif !== false };
}

export function listManagedMembers(store, user) {
  if (!isManager(user)) {
    return { status: 403, body: { erreur: 'La gestion des membres est réservée à la présidente et à la trésorière.' } };
  }
  return { status: 200, body: store.users.map(publicMember) };
}

export function createMember(store, author, payload) {
  if (!isManager(author)) {
    return { status: 403, body: { erreur: 'La gestion des membres est réservée à la présidente et à la trésorière.' } };
  }

  const { nom, email, telephone, role, motDePasseInitial } = payload ?? {};
  const cleanedName = typeof nom === 'string' ? normalizeName(nom) : '';
  const cleanedEmail = typeof email === 'string' ? email.trim() : '';
  const cleanedTelephone = typeof telephone === 'string' ? telephone.trim() : '';
  const validEmail = !cleanedEmail || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail);
  const validContacts = validEmail
    && (email === undefined || typeof email === 'string')
    && (telephone === undefined || typeof telephone === 'string')
    && Boolean(cleanedEmail || cleanedTelephone);

  if (!cleanedName || !validContacts || !allowedRoles.has(role)
    || typeof motDePasseInitial !== 'string' || motDePasseInitial.length === 0) {
    return {
      status: 400,
      body: { erreur: 'Un nom complet, un email ou téléphone, un rôle valide et un mot de passe initial sont requis.' },
    };
  }

  if (store.users.some((member) => nameKey(member.nom) === nameKey(cleanedName))) {
    return { status: 409, body: { erreur: 'Une membre porte déjà ce nom complet.' } };
  }

  const nextId = store.users.reduce((max, member) => {
    const idNumber = Number(member.id.match(/^u(\d+)$/)?.[1] ?? 0);
    return Math.max(max, idNumber);
  }, 0) + 1;
  const passwordFields = hashPassword(motDePasseInitial);
  const member = {
    id: `u${nextId}`,
    nom: cleanedName,
    ...(cleanedEmail ? { email: cleanedEmail } : {}),
    ...(cleanedTelephone ? { telephone: cleanedTelephone } : {}),
    role,
    actif: true,
    ...passwordFields,
  };

  store.users.push(member);
  return { status: 201, body: publicMember(member) };
}

export function setMemberActive(store, author, memberId, actif) {
  if (!isManager(author)) {
    return { status: 403, body: { erreur: 'La gestion des membres est réservée à la présidente et à la trésorière.' } };
  }
  if (typeof actif !== 'boolean') {
    return { status: 400, body: { erreur: 'Le champ actif doit être un booléen.' } };
  }

  const member = store.users.find((candidate) => candidate.id === memberId);
  if (!member) {
    return { status: 404, body: { erreur: 'Membre introuvable.' } };
  }

  member.actif = actif;
  return { status: 200, body: publicMember(member) };
}
