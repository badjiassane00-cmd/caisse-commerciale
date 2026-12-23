const MAX_AMOUNT = 5_000_000;

export function listCotisations(store, user) {
  const visible = user.role === 'MEMBRE'
    ? store.cotisations.filter((cotisation) => cotisation.membreId === user.id)
    : store.cotisations;

  return visible.map((cotisation) => ({
    ...cotisation,
    membre: store.users.find((candidate) => candidate.id === cotisation.membreId).nom,
    auteur: store.users.find((candidate) => candidate.id === cotisation.auteurId).nom,
  }));
}

export function createCotisation(store, author, payload) {
  if (author.role !== 'TRESORIERE') {
    return { status: 403, body: { erreur: 'Seule la trésorière peut enregistrer une cotisation.' } };
  }

  const { membreId, montant, referenceRecu, libelle, statutPresence } = payload ?? {};
  const membre = store.users.find((user) => user.id === membreId);
  const normalizedReference = typeof referenceRecu === 'string'
    ? referenceRecu.trim().toUpperCase()
    : '';

  if (!membre || membre.actif === false || !Number.isInteger(montant) || montant <= 0 || montant > MAX_AMOUNT
    || !normalizedReference
    || (libelle !== undefined && typeof libelle !== 'string')
    || !['PRESENT', 'ABSENT'].includes(statutPresence)) {
    return {
      status: 400,
      body: { erreur: 'Une membre active, un montant entier entre 1 et 5 000 000, une référence de reçu et un statutPresence PRESENT ou ABSENT sont requis.' },
    };
  }

  if (store.cotisations.some((cotisation) => cotisation.referenceRecu === normalizedReference)) {
    return { status: 409, body: { erreur: 'Cette référence de reçu existe déjà.' } };
  }

  const date = new Date().toISOString();
  const forfaitPresence = statutPresence === 'PRESENT' ? 100 : 300;
  const totalEncaisse = montant + forfaitPresence;
  const cotisation = {
    membreId,
    montant,
    referenceRecu: normalizedReference,
    libelle: libelle?.trim() || null,
    statutPresence,
    forfaitPresence,
    totalEncaisse,
    date,
    auteurId: author.id,
  };
  const auditEntry = Object.freeze({
    date,
    auteur: author.nom,
    action: 'COTISATION_ENREGISTREE',
    membre: membre.nom,
    montant,
    referenceRecu: normalizedReference,
    statutPresence,
    forfaitPresence,
    totalEncaisse,
  });

  // Pas d'opération asynchrone entre la vérification d'unicité et l'insertion.
  store.cotisations.push(cotisation);
  store.audit.push(auditEntry);

  return {
    status: 201,
    body: {
      ...cotisation,
      membre: membre.nom,
      auteur: author.nom,
    },
  };
}
