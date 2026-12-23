import { afterEach, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../app.js';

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

async function call(path, { userId = 'u1', method = 'GET', body } = {}) {
  const headers = { 'x-user-id': userId };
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
        headers: { 'x-user-id': 'u2', 'content-type': 'application/json' },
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
