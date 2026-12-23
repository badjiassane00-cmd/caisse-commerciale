const initialUsers = [
  { id: 'u1', nom: 'Mariama Sow', role: 'TRESORIERE' },
  { id: 'u2', nom: 'Aminata Fall', role: 'PRESIDENTE' },
  { id: 'u3', nom: 'Awa Diallo', role: 'MEMBRE' },
  { id: 'u4', nom: 'Fatou Ndiaye', role: 'MEMBRE' },
];

const initialPayments = [
  { membreId: 'u3', montant: 10000, referenceRecu: 'REC-2026-001', libelle: null, date: '2026-01-05T09:00:00.000Z', auteurId: 'u1' },
  { membreId: 'u4', montant: 15000, referenceRecu: 'REC-2026-002', libelle: null, date: '2026-01-06T09:00:00.000Z', auteurId: 'u1' },
  { membreId: 'u2', montant: 20000, referenceRecu: 'REC-2026-003', libelle: null, date: '2026-01-07T09:00:00.000Z', auteurId: 'u1' },
];

function makeAuditEntry({ date, auteur, membre, montant, referenceRecu }) {
  return Object.freeze({
    date,
    auteur,
    action: 'COTISATION_ENREGISTREE',
    membre,
    montant,
    referenceRecu,
  });
}

export function createStore() {
  const users = initialUsers.map((user) => ({ ...user }));
  const cotisations = initialPayments.map((payment) => ({ ...payment }));
  const audit = initialPayments.map((payment) => makeAuditEntry({
    date: payment.date,
    auteur: users.find((user) => user.id === payment.auteurId).nom,
    membre: users.find((user) => user.id === payment.membreId).nom,
    montant: payment.montant,
    referenceRecu: payment.referenceRecu,
  }));

  return {
    users,
    cotisations,
    audit,
  };
}
