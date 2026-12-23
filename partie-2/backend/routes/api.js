import { Router } from 'express';
import { createCotisation, listCotisations } from '../services/cotisationService.js';
import { createMember, listManagedMembers, publicMember, setMemberActive } from '../services/memberService.js';

export function createApiRouter(store) {
  const router = Router();

  router.get('/summary', (req, res) => {
    const userCotisations = store.cotisations.filter((cotisation) => cotisation.membreId === req.user.id);
    const visibleCotisations = req.user.role === 'MEMBRE' ? userCotisations : store.cotisations;
    const soldeGlobal = store.cotisations.reduce((total, cotisation) => total + cotisation.montant, 0);
    const soldePersonnel = userCotisations.reduce((total, cotisation) => total + cotisation.montant, 0);
    const membreCount = store.users.length;

    res.json({
      soldeGlobal,
      soldePersonnel,
      nombreCotisations: req.user.role === 'MEMBRE' ? userCotisations.length : store.cotisations.length,
      nombreMembres: membreCount,
      cumulForfaitsPresence: visibleCotisations.reduce((total, cotisation) => total + cotisation.forfaitPresence, 0),
    });
  });

  router.get('/members', (req, res) => {
    const users = req.user.role === 'MEMBRE'
      ? store.users.filter((user) => user.id === req.user.id)
      : store.users;
    res.json(users.map(publicMember));
  });

  router.get('/management/members', (req, res) => {
    const result = listManagedMembers(store, req.user);
    res.status(result.status).json(result.body);
  });

  router.post('/members', (req, res) => {
    const result = createMember(store, req.user, req.body);
    res.status(result.status).json(result.body);
  });

  router.patch('/members/:id/status', (req, res) => {
    const result = setMemberActive(store, req.user, req.params.id, req.body?.actif);
    res.status(result.status).json(result.body);
  });

  const deletionNotAllowed = (req, res) => res.status(405).json({ erreur: 'La suppression physique des membres est interdite.' });
  router.delete('/members', deletionNotAllowed);
  router.delete('/members/:id', deletionNotAllowed);

  router.get('/cotisations', (req, res) => {
    res.json(listCotisations(store, req.user));
  });

  router.post('/cotisations', (req, res) => {
    const result = createCotisation(store, req.user, req.body);
    res.status(result.status).json(result.body);
  });

  router.get('/audit', (req, res) => {
    if (req.user.role === 'MEMBRE') {
      return res.status(403).json({ erreur: 'Vous n’êtes pas autorisée à consulter l’audit.' });
    }
    return res.json(store.audit);
  });

  return router;
}
