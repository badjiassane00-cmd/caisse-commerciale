import { Router } from 'express';
import { verifyPassword } from '../services/passwordService.js';
import { cookieOptions, SESSION_COOKIE, signSession } from '../services/sessionService.js';
import { requireUser } from '../middlewares/requireUser.js';
import { publicMember } from '../services/memberService.js';

function unauthenticated(res) {
  return res.status(401).json({ erreur: 'Identifiant ou mot de passe incorrect.' });
}

export function createAuthRouter(store) {
  const router = Router();

  router.post('/login', (req, res) => {
    const secret = process.env.JWT_SECRET;
    if (!secret) return res.status(500).json({ erreur: 'La configuration de session du serveur est incomplète.' });

    const { identifiant, motDePasse } = req.body ?? {};
    if (typeof identifiant !== 'string' || typeof motDePasse !== 'string' || !identifiant || !motDePasse) {
      return unauthenticated(res);
    }

    const cleanedIdentifier = identifiant.trim();
    const member = store.users.find((user) => (
      (user.email && user.email.toLocaleLowerCase('fr-FR') === cleanedIdentifier.toLocaleLowerCase('fr-FR'))
      || (user.telephone && user.telephone === cleanedIdentifier)
    ));

    if (!member || member.actif === false || !verifyPassword(motDePasse, member)) return unauthenticated(res);

    const token = signSession(member.id, secret);
    res.cookie(SESSION_COOKIE, token, cookieOptions());
    return res.json({ utilisateur: publicMember(member) });
  });

  router.post('/logout', (req, res) => {
    const options = cookieOptions();
    options.maxAge = 0;
    res.clearCookie(SESSION_COOKIE, options);
    return res.json({ message: 'Déconnexion effectuée.' });
  });

  router.get('/me', requireUser(store), (req, res) => res.json({ utilisateur: publicMember(req.user) }));

  return router;
}
