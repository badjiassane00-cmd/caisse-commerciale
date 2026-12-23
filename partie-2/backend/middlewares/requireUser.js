export function requireUser(store) {
  return (req, res, next) => {
    const userId = req.get('x-user-id');
    const user = store.users.find((candidate) => candidate.id === userId);

    if (!user) {
      return res.status(403).json({ erreur: 'Identifiant utilisateur absent ou inconnu.' });
    }

    req.user = user;
    req.store = store;
    return next();
  };
}

export function requireTreasurerForPost(req, res, next) {
  const normalizedPath = req.path.toLowerCase().replace(/\/+$/, '');
  if (req.method === 'POST' && normalizedPath === '/api/cotisations' && req.user.role !== 'TRESORIERE') {
    return res.status(403).json({ erreur: 'Seule la trésorière peut enregistrer une cotisation.' });
  }
  return next();
}
