import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, formatDate, formatFcfa } from './api/client.js';

const profiles = [
  { id: 'u1', name: 'Mariama Sow', role: 'Trésorière', mark: 'MS' },
  { id: 'u2', name: 'Aminata Fall', role: 'Présidente', mark: 'AF' },
  { id: 'u3', name: 'Awa Diallo', role: 'Membre', mark: 'AD' },
];

const initialSummary = {
  soldeGlobal: 0,
  soldePersonnel: 0,
  nombreCotisations: 0,
  nombreMembres: 0,
};

function App() {
  const [profileId, setProfileId] = useState('u1');
  const [summary, setSummary] = useState(initialSummary);
  const [members, setMembers] = useState([]);
  const [cotisations, setCotisations] = useState([]);
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [formMessage, setFormMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({ membreId: '', montant: '', referenceRecu: '', libelle: 'Épargne régulière' });
  const loadSequence = useRef(0);

  const profile = profiles.find((item) => item.id === profileId);
  const isTreasurer = profileId === 'u1';
  const canSeeAudit = profileId === 'u1' || profileId === 'u2';

  const loadDashboard = useCallback(async (userId) => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setPageError('');
    try {
      const requests = [
        apiRequest('/api/summary', userId),
        apiRequest('/api/members', userId),
        apiRequest('/api/cotisations', userId),
      ];
      if (userId !== 'u3') requests.push(apiRequest('/api/audit', userId));
      const responses = await Promise.all(requests);
      if (sequence !== loadSequence.current) return;
      const failed = responses.find(({ response }) => !response.ok);
      if (failed) throw new Error(failed.data.erreur || 'Impossible de charger les données.');

      setSummary(responses[0].data);
      setMembers(responses[1].data);
      setCotisations(responses[2].data);
      setAudit(userId === 'u3' ? [] : responses[3].data);
      if (userId === 'u1') {
        setForm((current) => ({ ...current, membreId: current.membreId || responses[1].data[0]?.id || '' }));
      }
    } catch (error) {
      if (sequence === loadSequence.current) {
        setPageError(error.message || 'Le serveur est injoignable. Vérifie que l’API est démarrée.');
      }
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard(profileId);
  }, [profileId, loadDashboard]);

  function changeProfile(event) {
    const nextProfileId = event.target.value;
    setSummary(initialSummary);
    setMembers([]);
    setCotisations([]);
    setAudit([]);
    setFormMessage(null);
    setPageError('');
    setProfileId(nextProfileId);
  }

  async function submitContribution(event) {
    event.preventDefault();
    setSubmitting(true);
    setFormMessage(null);
    try {
      const { response, data } = await apiRequest('/api/cotisations', profileId, {
        method: 'POST',
        body: JSON.stringify({
          membreId: form.membreId,
          montant: form.montant === '' ? '' : Number(form.montant),
          referenceRecu: form.referenceRecu,
          libelle: form.libelle,
        }),
      });
      if (!response.ok) {
        setFormMessage({ type: 'error', text: data.erreur || `Erreur HTTP ${response.status}.` });
        return;
      }
      setFormMessage({
        type: 'success',
        text: `Cotisation enregistrée pour ${data.membre} : ${formatFcfa(data.montant)}.`,
      });
      await loadDashboard(profileId);
    } catch {
      setFormMessage({ type: 'error', text: 'Le serveur est injoignable. Vérifie que l’API est démarrée.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function testUnauthorized() {
    setSubmitting(true);
    setFormMessage(null);
    try {
      const { response, data } = await apiRequest('/api/cotisations', profileId, {
        method: 'POST',
        body: JSON.stringify({
          membreId: profileId,
          montant: 1,
          referenceRecu: `TEST-REFUS-${profileId}`,
          libelle: 'Test de refus',
        }),
      });
      if (!response.ok) {
        setFormMessage({ type: 'error', text: data.erreur || `Erreur HTTP ${response.status}.` });
        return;
      }
      setFormMessage({ type: 'error', text: 'La requête a été acceptée alors qu’elle devait être refusée.' });
    } catch {
      setFormMessage({ type: 'error', text: 'Le serveur est injoignable. Vérifie que l’API est démarrée.' });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#accueil" aria-label="Femmes Espoir, accueil">
          <span className="brand-mark" aria-hidden="true">FE</span>
          <span className="brand-copy"><strong>Femmes Espoir</strong><small>Caisse sociale</small></span>
        </a>
        <div className="profile-control">
          <label htmlFor="profile-select">Profil de démonstration</label>
          <select id="profile-select" value={profileId} onChange={changeProfile}>
            {profiles.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.role}</option>)}
          </select>
        </div>
      </header>

      <main className="main-content" id="accueil">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">ESPACE DE GESTION</p>
            <h1>Bonjour, {profile.name.split(' ')[0]} <span aria-hidden="true">✳</span></h1>
            <p className="welcome-note">Suivez les cotisations et la vie de la caisse en toute simplicité.</p>
          </div>
          <div className="identity-pill"><span>{profile.mark}</span><div><strong>{profile.name}</strong><small>{profile.role}</small></div></div>
        </section>

        {pageError && <div className="notice error-notice" role="alert">{pageError}</div>}

        <section className="summary-grid" aria-label="Résumé de la caisse">
          <article className="summary-card primary-card">
            <div className="card-label"><span>Solde global</span><span className="card-icon">↗</span></div>
            <p className="summary-value">{loading ? '—' : formatFcfa(summary.soldeGlobal)}</p>
            <span className="card-footnote">Total de la caisse</span>
          </article>
          {profileId === 'u3' && (
            <article className="summary-card personal-card">
              <div className="card-label"><span>Mon solde</span><span className="card-icon">♡</span></div>
              <p className="summary-value">{loading ? '—' : formatFcfa(summary.soldePersonnel)}</p>
              <span className="card-footnote">Vos cotisations enregistrées</span>
            </article>
          )}
          <article className="summary-card">
            <div className="card-label"><span>Cotisations</span><span className="card-icon">▤</span></div>
            <p className="summary-value">{loading ? '—' : summary.nombreCotisations}</p>
            <span className="card-footnote">{profileId === 'u3' ? 'Vos opérations' : 'Opérations enregistrées'}</span>
          </article>
          <article className="summary-card">
            <div className="card-label"><span>Membres inscrites</span><span className="card-icon">◎</span></div>
            <p className="summary-value">{loading ? '—' : summary.nombreMembres}</p>
            <span className="card-footnote">Dans le groupement</span>
          </article>
        </section>

        {isTreasurer ? (
          <section className="panel contribution-panel">
            <div className="section-heading">
              <div><p className="eyebrow">NOUVELLE OPÉRATION</p><h2>Enregistrer une cotisation</h2></div>
              <span className="section-badge">✦ Saisie trésorière</span>
            </div>
            <form className="contribution-form" onSubmit={submitContribution}>
              <label className="field"><span>Membre</span>
                <select required value={form.membreId} onChange={(event) => setForm({ ...form, membreId: event.target.value })}>
                  <option value="" disabled>Choisir une membre</option>
                  {members.map((member) => <option key={member.id} value={member.id}>{member.nom}</option>)}
                </select>
              </label>
              <label className="field"><span>Montant <small>(FCFA)</small></span>
                <input type="number" inputMode="numeric" step="any" placeholder="Ex. 5 000" value={form.montant} onChange={(event) => setForm({ ...form, montant: event.target.value })} />
              </label>
              <label className="field"><span>Référence du reçu</span>
                <input type="text" placeholder="Ex. REC-2026-004" value={form.referenceRecu} onChange={(event) => setForm({ ...form, referenceRecu: event.target.value })} />
              </label>
              <label className="field"><span>Libellé</span>
                <select value={form.libelle} onChange={(event) => setForm({ ...form, libelle: event.target.value })}>
                  <option>Épargne régulière</option>
                  <option>Épargne volontaire</option>
                </select>
              </label>
              <div className="form-actions">
                <p className="form-hint">La référence est reprise telle qu’elle est saisie, puis normalisée par le serveur.</p>
                <button className="button primary-button" type="submit" disabled={submitting || loading || members.length === 0}>
                  {submitting ? <><span className="spinner" /> Envoi…</> : <>Enregistrer la cotisation <span aria-hidden="true">→</span></>}
                </button>
              </div>
            </form>
            {formMessage && <div className={`notice ${formMessage.type === 'success' ? 'success-notice' : 'error-notice'}`} role="status">{formMessage.text}</div>}
          </section>
        ) : (
          <section className="permission-banner">
            <div className="permission-symbol" aria-hidden="true">⌁</div>
            <div><strong>Consultation de votre espace</strong><p>Votre rôle permet de suivre la caisse et les cotisations. L’enregistrement est réservé à la trésorière.</p></div>
            <button className="button secondary-button" type="button" onClick={testUnauthorized} disabled={submitting}>
              {submitting ? 'Envoi…' : 'Tester une saisie non autorisée'}
            </button>
            {formMessage && <div className={`notice ${formMessage.type === 'success' ? 'success-notice' : 'error-notice'}`} role="status">{formMessage.text}</div>}
          </section>
        )}

        <section className="content-grid">
          <section className="panel table-panel">
            <div className="section-heading table-heading"><div><p className="eyebrow">MOUVEMENTS RÉCENTS</p><h2>Historique des cotisations</h2></div><span className="count-chip">{cotisations.length} opérations</span></div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Membre</th><th>Date</th><th>Libellé</th><th>Référence</th><th className="amount-cell">Montant</th></tr></thead>
                <tbody>
                  {loading ? <tr><td className="empty-cell" colSpan="5">Chargement de l’historique…</td></tr> : cotisations.length === 0 ? <tr><td className="empty-cell" colSpan="5">Aucune cotisation à afficher.</td></tr> : cotisations.map((item) => (
                    <tr key={`${item.referenceRecu}-${item.date}`}>
                      <td><span className="member-cell"><span className="member-avatar">{item.membre?.split(' ').map((part) => part[0]).join('')}</span><strong>{item.membre}</strong></span></td>
                      <td>{formatDate(item.date)}</td><td>{item.libelle || 'Cotisation'}</td><td><span className="reference-tag">{item.referenceRecu}</span></td><td className="amount-cell amount-positive">+ {formatFcfa(item.montant)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {canSeeAudit && (
            <section className="panel audit-panel">
              <div className="section-heading table-heading"><div><p className="eyebrow">TRAÇABILITÉ</p><h2>Journal d’audit</h2></div><span className="audit-lock" aria-label="Accès autorisé">◉</span></div>
              <div className="audit-list">
                {loading ? <p className="empty-cell">Chargement du journal…</p> : audit.length === 0 ? <p className="empty-cell">Aucune entrée d’audit.</p> : [...audit].reverse().map((entry, index) => (
                  <article className="audit-entry" key={`${entry.referenceRecu}-${index}`}>
                    <span className="audit-dot" />
                    <div className="audit-entry-copy"><strong>{entry.action === 'COTISATION_ENREGISTREE' ? 'Cotisation enregistrée' : entry.action}</strong><p>{entry.auteur} · {entry.membre}</p><small>{formatDate(entry.date)} · reçu {entry.referenceRecu}</small></div>
                    <b>{formatFcfa(entry.montant)}</b>
                  </article>
                ))}
              </div>
            </section>
          )}
        </section>
        <footer className="footer"><span>Femmes Espoir</span><span>Une caisse commune, une confiance partagée.</span></footer>
      </main>
    </div>
  );
}

export default App;
