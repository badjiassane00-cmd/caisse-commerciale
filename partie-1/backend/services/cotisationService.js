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

  const { membreId, montant, referenceRecu, libelle } = payload ?? {};
  const membre = store.users.find((user) => user.id === membreId);
  const normalizedReference = typeof referenceRecu === 'string'
    ? referenceRecu.trim().toUpperCase()
    : '';

  if (!membre || !Number.isInteger(montant) || montant <= 0 || montant > MAX_AMOUNT
    || !normalizedReference
    || (libelle !== undefined && typeof libelle !== 'string')) {
    return {
      status: 400,
      body: { erreur: 'membreId valide, montant entier entre 1 et 5 000 000, référence de reçu et libellé texte facultatif requis.' },
    };
  }

  if (store.cotisations.some((cotisation) => cotisation.referenceRecu === normalizedReference)) {
    return { status: 409, body: { erreur: 'Cette référence de reçu existe déjà.' } };
  }

  const date = new Date().toISOString();
  const cotisation = {
    membreId,
    montant,
    referenceRecu: normalizedReference,
    libelle: libelle?.trim() || null,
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
