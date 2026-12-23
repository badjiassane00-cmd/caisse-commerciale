import { readSessionCookie, verifySession } from '../services/sessionService.js';

export function requireUser(store) {
  return (req, res, next) => {
    const secret = process.env.JWT_SECRET;
    if (!secret) return res.status(500).json({ erreur: 'La configuration de session du serveur est incomplète.' });

    const userId = verifySession(readSessionCookie(req), secret);
    const user = store.users.find((candidate) => candidate.id === userId);

    if (!user || user.actif === false) {
      return res.status(401).json({ erreur: 'Authentification requise ou session expirée.' });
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

export function requireMemberManager(req, res, next) {
  const normalizedPath = req.path.toLowerCase().replace(/\/+$/, '');
  const isManagementList = req.method === 'GET' && normalizedPath === '/api/management/members';
  const isMemberCreation = req.method === 'POST' && normalizedPath === '/api/members';
  const isMemberStatusChange = req.method === 'PATCH'
    && /^\/api\/members\/[^/]+\/status$/.test(normalizedPath);

  if ((isManagementList || isMemberCreation || isMemberStatusChange)
    && !['PRESIDENTE', 'TRESORIERE'].includes(req.user.role)) {
    return res.status(403).json({ erreur: 'La gestion des membres est réservée à la présidente et à la trésorière.' });
  }
  return next();
}
