import { hashPassword } from '../services/passwordService.js';

export const DEMO_PASSWORD = 'FemmesEspoir-cours-2026!';

const initialUsers = [
  { id: 'u1', nom: 'Mariama Sow', email: 'mariama.sow@femmes-espoir.demo', role: 'TRESORIERE', actif: true },
  { id: 'u2', nom: 'Aminata Fall', email: 'aminata.fall@femmes-espoir.demo', role: 'PRESIDENTE', actif: true },
  { id: 'u3', nom: 'Awa Diallo', email: 'awa.diallo@femmes-espoir.demo', role: 'MEMBRE', actif: true },
  { id: 'u4', nom: 'Fatou Ndiaye', email: 'fatou.ndiaye@femmes-espoir.demo', role: 'MEMBRE', actif: true },
];

const initialPayments = [
  { membreId: 'u3', montant: 10000, referenceRecu: 'REC-2026-001', libelle: null, statutPresence: 'PRESENT', date: '2026-01-05T09:00:00.000Z', auteurId: 'u1' },
  { membreId: 'u4', montant: 15000, referenceRecu: 'REC-2026-002', libelle: null, statutPresence: 'ABSENT', date: '2026-01-06T09:00:00.000Z', auteurId: 'u1' },
  { membreId: 'u2', montant: 20000, referenceRecu: 'REC-2026-003', libelle: null, statutPresence: 'PRESENT', date: '2026-01-07T09:00:00.000Z', auteurId: 'u1' },
];

function getForfaitPresence(statutPresence) {
  return statutPresence === 'PRESENT' ? 100 : 300;
}

function makeAuditEntry({ date, auteur, membre, montant, referenceRecu, statutPresence }) {
  const forfaitPresence = getForfaitPresence(statutPresence);
  return Object.freeze({
    date,
    auteur,
    action: 'COTISATION_ENREGISTREE',
    membre,
    montant,
    referenceRecu,
    statutPresence,
    forfaitPresence,
    totalEncaisse: montant + forfaitPresence,
  });
}

export function createStore() {
  const users = initialUsers.map((user) => ({ ...user, ...hashPassword(DEMO_PASSWORD) }));
  const cotisations = initialPayments.map((payment) => {
    const forfaitPresence = getForfaitPresence(payment.statutPresence);
    return {
      ...payment,
      forfaitPresence,
      totalEncaisse: payment.montant + forfaitPresence,
    };
  });
  const audit = initialPayments.map((payment) => makeAuditEntry({
    date: payment.date,
    auteur: users.find((user) => user.id === payment.auteurId).nom,
    membre: users.find((user) => user.id === payment.membreId).nom,
    montant: payment.montant,
    referenceRecu: payment.referenceRecu,
    statutPresence: payment.statutPresence,
  }));

  return {
    users,
    cotisations,
    audit,
  };
}
