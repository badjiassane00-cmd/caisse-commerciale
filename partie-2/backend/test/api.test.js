import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createApp } from '../app.js';
import { createStore } from '../store/memoryStore.js';
import { createCotisation } from '../services/cotisationService.js';

process.env.JWT_SECRET ??= randomBytes(48).toString('hex');

const demoAccounts = {
  u1: 'mariama.sow@femmes-espoir.demo',
  u2: 'aminata.fall@femmes-espoir.demo',
  u3: 'awa.diallo@femmes-espoir.demo',
  u4: 'fatou.ndiaye@femmes-espoir.demo',
};
const demoPassword = 'FemmesEspoir-cours-2026!';

let server;
let baseUrl;

beforeEach(async () => {
  server = createApp().listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

afterEach(async () => {
  if (!server?.listening) return;
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

async function loginAs(userId) {
  const login = await fetch(`${baseUrl}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifiant: demoAccounts[userId], motDePasse: demoPassword }),
  });
  assert.equal(login.status, 200);
  return login.headers.get('set-cookie');
}

async function call(path, { userId = 'u1', method = 'GET', body } = {}) {
  const headers = { cookie: (await loginAs(userId)).split(';')[0] };
  if (body !== undefined) headers['content-type'] = 'application/json';
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json();
  return { status: response.status, data };
}

function payment(overrides = {}) {
  return {
    membreId: 'u3',
    montant: 100,
    referenceRecu: 'TEST-RECEIPT',
    statutPresence: 'PRESENT',
    ...overrides,
  };
}

async function getAudit() {
  const result = await call('/api/audit');
  assert.equal(result.status, 200);
  return result.data;
}

describe('POST /api/cotisations — validation des montants', () => {
  for (const [label, montant, expectedStatus] of [
    ['zéro', 0, 400],
    ['négatif', -1, 400],
    ['décimal', 1.5, 400],
    ['texte numérique', '5000', 400],
    ['maximum autorisé', 5_000_000, 201],
    ['au-dessus du maximum', 5_000_001, 400],
  ]) {
    it(`retourne ${expectedStatus} pour un montant ${label}`, async () => {
      const result = await call('/api/cotisations', {
        method: 'POST',
        body: payment({ montant, referenceRecu: `AMOUNT-${label}` }),
      });
      assert.equal(result.status, expectedStatus);
    });
  }

  it('refuse un membre manquant, un montant manquant et une référence manquante', async () => {
    const initialAuditCount = (await getAudit()).length;
    const invalidBodies = [
      { montant: 100, referenceRecu: 'NO-MEMBER' },
      { membreId: 'u3', referenceRecu: 'NO-AMOUNT' },
      { membreId: 'u3', montant: 100 },
      { membreId: 'unknown', montant: 100, referenceRecu: 'BAD-MEMBER' },
    ];

    for (const body of invalidBodies) {
      const result = await call('/api/cotisations', { method: 'POST', body });
      assert.equal(result.status, 400);
    }
    assert.equal((await getAudit()).length, initialAuditCount);
  });
});

describe('POST /api/cotisations — autorisations et audit', () => {
  it('vérifie le rôle avant le JSON même avec une variante de chemin acceptée par Express', async () => {
    for (const path of ['/api/cotisations/', '/API/cotisations']) {
      const response = await fetch(`${baseUrl}${path}`, {
        method: 'POST',
        headers: {
          cookie: (await loginAs('u2')).split(';')[0],
          'content-type': 'application/json',
        },
        body: '{ JSON invalide',
      });
      const data = await response.json();
      assert.equal(response.status, 403);
      assert.match(data.erreur, /trésorière/i);
    }
    assert.equal((await getAudit()).length, 3);
  });

  it('refuse la présidente et une membre sans créer de cotisation ni audit', async () => {
    const initialAuditCount = (await getAudit()).length;
    for (const userId of ['u2', 'u3']) {
      const result = await call('/api/cotisations', {
        userId,
        method: 'POST',
        body: payment({ referenceRecu: `DENIED-${userId}` }),
      });
      assert.equal(result.status, 403);
    }
    assert.equal((await getAudit()).length, initialAuditCount);
  });

  it('ajoute exactement une entrée d’audit par création acceptée', async () => {
    const before = await getAudit();
    const result = await call('/api/cotisations', {
      method: 'POST',
      body: payment({ referenceRecu: 'AUDIT-ONE' }),
    });
    const after = await getAudit();

    assert.equal(result.status, 201);
    assert.equal(after.length, before.length + 1);
    assert.deepEqual(after.at(-1), {
      date: result.data.date,
      auteur: 'Mariama Sow',
      action: 'COTISATION_ENREGISTREE',
      membre: 'Awa Diallo',
      montant: 100,
      referenceRecu: 'AUDIT-ONE',
      statutPresence: 'PRESENT',
      forfaitPresence: 100,
      totalEncaisse: 200,
    });
  });

  it('ne permet pas à une membre de consulter l’audit', async () => {
    const result = await call('/api/audit', { userId: 'u3' });
    assert.equal(result.status, 403);
    assert.equal(typeof result.data.erreur, 'string');
  });
});

describe('POST /api/cotisations — unicité des références', () => {
  it('normalise la référence, refuse un doublon et laisse le solde inchangé', async () => {
    const initialSummary = await call('/api/summary');
    const created = await call('/api/cotisations', {
      method: 'POST',
      body: payment({ montant: 750, referenceRecu: '  unique-ref  ' }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.referenceRecu, 'UNIQUE-REF');

    const summaryAfterCreate = await call('/api/summary');
    assert.equal(summaryAfterCreate.data.soldeGlobal, initialSummary.data.soldeGlobal + 750);

    for (const referenceRecu of ['UNIQUE-REF', 'unique-ref', '   Unique-Ref   ']) {
      const duplicate = await call('/api/cotisations', {
        method: 'POST',
        body: payment({ montant: 900, referenceRecu }),
      });
      assert.equal(duplicate.status, 409);
    }

    const finalSummary = await call('/api/summary');
    assert.equal(finalSummary.data.soldeGlobal, summaryAfterCreate.data.soldeGlobal);
    assert.equal((await getAudit()).length, 4);
  });
});

describe('confidentialité des cotisations pour une membre', () => {
  it('ne révèle que les cotisations personnelles, même avec ?membreId=u4', async () => {
    const all = await call('/api/cotisations', { userId: 'u1' });
    assert.equal(all.status, 200);
    assert.ok(all.data.some((cotisation) => cotisation.membreId === 'u4'));

    for (const path of ['/api/cotisations', '/api/cotisations?membreId=u4']) {
      const result = await call(path, { userId: 'u3' });
      assert.equal(result.status, 200);
      assert.ok(result.data.length > 0);
      assert.ok(result.data.every((cotisation) => cotisation.membreId === 'u3'));
      assert.ok(result.data.every((cotisation) => cotisation.membreId !== 'u4'));
    }
  });
});

describe('RM-06 — forfaits de présence', () => {
  it('calcule le forfait séparément de l’épargne et trace le total encaissé', async () => {
    const created = await call('/api/cotisations', {
      method: 'POST',
      body: payment({ montant: 500, referenceRecu: 'PRESENCE-ABSENTE', statutPresence: 'ABSENT' }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.montant, 500);
    assert.equal(created.data.forfaitPresence, 300);
    assert.equal(created.data.totalEncaisse, 800);

    const summary = await call('/api/summary');
    assert.equal(summary.data.soldeGlobal, 45_500);
    assert.equal(summary.data.cumulForfaitsPresence, 800);

    const audit = await getAudit();
    assert.equal(audit.at(-1).statutPresence, 'ABSENT');
    assert.equal(audit.at(-1).forfaitPresence, 300);
    assert.equal(audit.at(-1).totalEncaisse, 800);
    const store = createStore();
    createCotisation(store, store.users[0], payment({ referenceRecu: 'FROZEN-AUDIT' }));
    assert.equal(Object.isFrozen(store.audit.at(-1)), true);
  });

  it('refuse un statut manquant ou invalide sans ajouter un audit', async () => {
    const before = (await getAudit()).length;
    for (const body of [
      { membreId: 'u3', montant: 100, referenceRecu: 'NO-STATUS' },
      payment({ statutPresence: 'LATE', referenceRecu: 'BAD-STATUS' }),
    ]) {
      assert.equal((await call('/api/cotisations', { method: 'POST', body })).status, 400);
    }
    assert.equal((await getAudit()).length, before);
  });
});

describe('RM-07 — gestion des membres', () => {
  it('permet aux gestionnaires de créer un compte sans exposer son mot de passe', async () => {
    const created = await call('/api/members', {
      method: 'POST',
      body: {
        nom: '  Khady   Ba ', email: 'khady@example.sn', role: 'MEMBRE',
        motDePasseInitial: 'mot-de-passe-initial',
      },
    });
    assert.equal(created.status, 201);
    assert.equal(created.data.nom, 'Khady Ba');
    assert.equal(created.data.actif, true);
    assert.equal('passwordHash' in created.data, false);
    assert.equal('passwordSalt' in created.data, false);

    const duplicate = await call('/api/members', {
      method: 'POST',
      body: {
        nom: 'khady ba', telephone: '+221770000000', role: 'MEMBRE',
        motDePasseInitial: 'autre-mot-de-passe',
      },
    });
    assert.equal(duplicate.status, 409);
  });

  it('réserve création, liste et changement de statut aux gestionnaires', async () => {
    for (const [path, method, body] of [
      ['/api/management/members', 'GET'],
      ['/api/members', 'POST', { nom: 'Test Membre', email: 'test@example.sn', role: 'MEMBRE', motDePasseInitial: '123' }],
      ['/api/members/u4/status', 'PATCH', { actif: false }],
    ]) {
      assert.equal((await call(path, { userId: 'u3', method, body })).status, 403);
    }

    assert.equal((await call('/api/members/u4', { method: 'DELETE' })).status, 405);
  });

  it('désactive et réactive une membre, et refuse ses nouvelles cotisations', async () => {
    const disabled = await call('/api/members/u4/status', { method: 'PATCH', body: { actif: false } });
    assert.equal(disabled.status, 200);
    assert.equal(disabled.data.actif, false);
    assert.equal((await call('/api/cotisations', {
      method: 'POST',
      body: payment({ membreId: 'u4', referenceRecu: 'INACTIVE-MEMBER' }),
    })).status, 400);

    const enabled = await call('/api/members/u4/status', { method: 'PATCH', body: { actif: true } });
    assert.equal(enabled.status, 200);
    assert.equal(enabled.data.actif, true);
  });
});

describe('RM-08 — authentification par session', () => {
  it('protège les routes par défaut et renvoie une session HttpOnly sans secrets', async () => {
    const unauthenticated = await fetch(`${baseUrl}/api/summary`);
    assert.equal(unauthenticated.status, 401);

    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifiant: demoAccounts.u1, motDePasse: 'incorrect' }),
    });
    assert.equal(badLogin.status, 401);

    const response = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ identifiant: demoAccounts.u1, motDePasse: demoPassword }),
    });
    assert.equal(response.status, 200);
    const cookie = response.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    const data = await response.json();
    assert.equal(data.utilisateur.role, 'TRESORIERE');
    assert.equal('passwordHash' in data.utilisateur, false);
    assert.equal('passwordSalt' in data.utilisateur, false);

    const me = await fetch(`${baseUrl}/api/auth/me`, { headers: { cookie: cookie.split(';')[0] } });
    assert.equal(me.status, 200);
  });

  it('logout invalide le cookie côté client', async () => {
    const cookie = await loginAs('u3');
    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: 'POST',
      headers: { cookie: cookie.split(';')[0] },
    });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get('set-cookie'), /Max-Age=0/i);
  });
});
