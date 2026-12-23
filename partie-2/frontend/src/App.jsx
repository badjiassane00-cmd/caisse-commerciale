import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest, formatDate, formatFcfa } from './api/client.js';

const demoPassword = 'FemmesEspoir-cours-2026!';
const demoAccounts = [
  { name: 'Mariama Sow', role: 'Trésorière', identifiant: 'mariama.sow@femmes-espoir.demo' },
  { name: 'Aminata Fall', role: 'Présidente', identifiant: 'aminata.fall@femmes-espoir.demo' },
  { name: 'Awa Diallo', role: 'Membre', identifiant: 'awa.diallo@femmes-espoir.demo' },
];

const initialSummary = {
  soldeGlobal: 0,
  soldePersonnel: 0,
  nombreCotisations: 0,
  nombreMembres: 0,
  cumulForfaitsPresence: 0,
};

function App() {
  const [currentUser, setCurrentUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [loginForm, setLoginForm] = useState({ identifiant: '', motDePasse: '' });
  const [loginError, setLoginError] = useState('');
  const [loginSubmitting, setLoginSubmitting] = useState(false);
  const [summary, setSummary] = useState(initialSummary);
  const [members, setMembers] = useState([]);
  const [managementMembers, setManagementMembers] = useState([]);
  const [cotisations, setCotisations] = useState([]);
  const [audit, setAudit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pageError, setPageError] = useState('');
  const [formMessage, setFormMessage] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [memberMessage, setMemberMessage] = useState(null);
  const [memberSubmitting, setMemberSubmitting] = useState(false);
  const [memberForm, setMemberForm] = useState({ nom: '', email: '', telephone: '', role: '', motDePasseInitial: '' });
  const [form, setForm] = useState({ membreId: '', montant: '', referenceRecu: '', libelle: 'Épargne régulière', statutPresence: '' });
  const loadSequence = useRef(0);

  const isTreasurer = currentUser?.role === 'TRESORIERE';
  const isMember = currentUser?.role === 'MEMBRE';
  const canSeeAudit = isTreasurer || currentUser?.role === 'PRESIDENTE';
  const canManageMembers = canSeeAudit;
  const profileName = currentUser?.nom ?? '';
  const profileRole = currentUser?.role === 'TRESORIERE' ? 'Trésorière' : currentUser?.role === 'PRESIDENTE' ? 'Présidente' : 'Membre';
  const profileMark = profileName.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase();
  const amountForPreview = form.montant === '' ? NaN : Number(form.montant);
  const forfaitForPreview = form.statutPresence === 'PRESENT' ? 100 : form.statutPresence === 'ABSENT' ? 300 : null;
  const totalEncaissePreview = Number.isInteger(amountForPreview) && forfaitForPreview !== null
    ? amountForPreview + forfaitForPreview
    : null;

  const loadDashboard = useCallback(async (user) => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setPageError('');
    try {
      const requests = [
        apiRequest('/api/summary'),
        apiRequest('/api/members'),
        apiRequest('/api/cotisations'),
      ];
      if (user.role !== 'MEMBRE') requests.push(apiRequest('/api/audit'));
      if (user.role !== 'MEMBRE') requests.push(apiRequest('/api/management/members'));
      const responses = await Promise.all(requests);
      if (sequence !== loadSequence.current) return;
      const failed = responses.find(({ response }) => !response.ok);
      if (failed?.response.status === 401) {
        setCurrentUser(null);
        setLoginError('Votre session a expiré. Connectez-vous à nouveau.');
        return;
      }
      if (failed) throw new Error(failed.data.erreur || 'Impossible de charger les données.');

      setSummary(responses[0].data);
      setMembers(responses[1].data);
      setCotisations(responses[2].data);
      setAudit(user.role === 'MEMBRE' ? [] : responses[3].data);
      setManagementMembers(user.role === 'MEMBRE' ? [] : responses[4].data);
      if (user.role === 'TRESORIERE') {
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
    let mounted = true;
    apiRequest('/api/auth/me')
      .then(({ response, data }) => {
        if (mounted && response.ok) setCurrentUser(data.utilisateur);
      })
      .catch(() => {})
      .finally(() => { if (mounted) setAuthLoading(false); });
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    if (currentUser) {
      loadDashboard(currentUser);
      return;
    }
    setSummary(initialSummary);
    setMembers([]);
    setManagementMembers([]);
    setCotisations([]);
    setAudit([]);
    setLoading(false);
  }, [currentUser, loadDashboard]);

  async function login(credentials = loginForm) {
    setLoginSubmitting(true);
    setLoginError('');
    try {
      const { response, data } = await apiRequest('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      if (!response.ok) {
        setLoginError(data.erreur || `Erreur HTTP ${response.status}.`);
        return;
      }
      setLoginForm({ identifiant: '', motDePasse: '' });
      setCurrentUser(data.utilisateur);
    } catch {
      setLoginError('Le serveur est injoignable. Vérifie que l’API est démarrée.');
    } finally {
      setLoginSubmitting(false);
      setAuthLoading(false);
    }
  }

  async function logout() {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // L’écran local est fermé même si la requête réseau échoue.
    } finally {
      setCurrentUser(null);
      setLoginForm({ identifiant: '', motDePasse: '' });
      setLoginError('');
      setFormMessage(null);
      setMemberMessage(null);
    }
  }

  async function submitContribution(event) {
    event.preventDefault();
    setSubmitting(true);
    setFormMessage(null);
    try {
      const { response, data } = await apiRequest('/api/cotisations', {
        method: 'POST',
        body: JSON.stringify({
          membreId: form.membreId,
          montant: form.montant === '' ? '' : Number(form.montant),
          referenceRecu: form.referenceRecu,
          libelle: form.libelle,
          statutPresence: form.statutPresence,
        }),
      });
      if (!response.ok) {
        setFormMessage({ type: 'error', text: data.erreur || `Erreur HTTP ${response.status}.` });
        return;
      }
      setFormMessage({
        type: 'success',
        text: `Cotisation enregistrée pour ${data.membre} : ${formatFcfa(data.montant)} d’épargne, ${formatFcfa(data.forfaitPresence)} de forfait, ${formatFcfa(data.totalEncaisse)} encaissés.`,
      });
      setForm((current) => ({ ...current, statutPresence: '' }));
      await loadDashboard(currentUser);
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
      const { response, data } = await apiRequest('/api/cotisations', {
        method: 'POST',
        body: JSON.stringify({
          membreId: currentUser.id,
          montant: 1,
          referenceRecu: `TEST-REFUS-${currentUser.id}`,
          libelle: 'Test de refus',
          statutPresence: 'PRESENT',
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

  async function createMember(event) {
    event.preventDefault();
    setMemberSubmitting(true);
    setMemberMessage(null);
    try {
      const { response, data } = await apiRequest('/api/members', {
        method: 'POST',
        body: JSON.stringify(memberForm),
      });
      if (!response.ok) {
        setMemberMessage({ type: 'error', text: data.erreur || `Erreur HTTP ${response.status}.` });
        return;
      }
      setMemberForm({ nom: '', email: '', telephone: '', role: '', motDePasseInitial: '' });
      setMemberMessage({ type: 'success', text: `${data.nom} a été ajoutée au groupement.` });
      await loadDashboard(currentUser);
    } catch {
      setMemberMessage({ type: 'error', text: 'Le serveur est injoignable. Vérifie que l’API est démarrée.' });
    } finally {
      setMemberSubmitting(false);
    }
  }

  async function toggleMemberActive(member) {
    setMemberSubmitting(true);
    setMemberMessage(null);
    try {
      const { response, data } = await apiRequest(`/api/members/${member.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ actif: !member.actif }),
      });
      if (!response.ok) {
        setMemberMessage({ type: 'error', text: data.erreur || `Erreur HTTP ${response.status}.` });
        return;
      }
      setManagementMembers((current) => current.map((entry) => entry.id === member.id ? data : entry));
      setMembers((current) => current.map((entry) => entry.id === member.id ? data : entry));
      setMemberMessage({
        type: 'success',
        text: `${data.nom} est maintenant ${data.actif ? 'active' : 'désactivée'}.`,
      });
    } catch {
      setMemberMessage({ type: 'error', text: 'Le serveur est injoignable. Vérifie que l’API est démarrée.' });
    } finally {
      setMemberSubmitting(false);
    }
  }

  if (authLoading) {
    return <main className="login-shell"><div className="auth-loading"><span className="spinner" /> Vérification de la session…</div></main>;
  }

  if (!currentUser) {
    return (
      <main className="login-shell">
        <section className="login-card">
          <div className="login-brand"><span className="brand-mark">FE</span><div><strong>Femmes Espoir</strong><small>Caisse sociale</small></div></div>
          <p className="eyebrow">ESPACE SÉCURISÉ</p>
          <h1>Bienvenue</h1>
          <p className="login-description">Connectez-vous pour consulter la caisse et vos opérations.</p>
          <form className="login-form" onSubmit={(event) => { event.preventDefault(); login(); }}>
            <label className="field"><span>Email ou téléphone</span>
              <input required autoComplete="username" type="text" value={loginForm.identifiant} onChange={(event) => setLoginForm({ ...loginForm, identifiant: event.target.value })} placeholder="votre@email.sn" />
            </label>
            <label className="field"><span>Mot de passe</span>
              <input required autoComplete="current-password" type="password" value={loginForm.motDePasse} onChange={(event) => setLoginForm({ ...loginForm, motDePasse: event.target.value })} />
            </label>
            {loginError && <div className="notice error-notice login-error" role="alert">{loginError}</div>}
            <button className="button primary-button login-submit" type="submit" disabled={loginSubmitting}>
              {loginSubmitting ? <><span className="spinner" /> Connexion…</> : <>Se connecter <span aria-hidden="true">→</span></>}
            </button>
          </form>
          <div className="demo-shortcuts">
            <div className="demo-heading"><strong>Accès rapide aux comptes de démo</strong><span>MODE DÉMO COURS</span></div>
            {demoAccounts.map((account) => (
              <button className="demo-account" type="button" key={account.identifiant} disabled={loginSubmitting} onClick={() => login({ identifiant: account.identifiant, motDePasse: demoPassword })}>
                <span className="demo-avatar">{account.name.split(' ').map((part) => part[0]).join('')}</span>
                <span><strong>{account.name}</strong><small>{account.role}</small></span>
                <span className="demo-arrow" aria-hidden="true">↗</span>
              </button>
            ))}
          </div>
        </section>
        <p className="login-footer">Les accès rapides utilisent des comptes de démonstration réservés au cours.</p>
      </main>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#accueil" aria-label="Femmes Espoir, accueil">
          <span className="brand-mark" aria-hidden="true">FE</span>
          <span className="brand-copy"><strong>Femmes Espoir</strong><small>Caisse sociale</small></span>
        </a>
        <div className="session-control">
          <div className="identity-pill"><span>{profileMark}</span><div><strong>{profileName}</strong><small>{profileRole}</small></div></div>
          <button className="button logout-button" type="button" onClick={logout}>Déconnexion</button>
        </div>
      </header>

      <main className="main-content" id="accueil">
        <section className="welcome-row">
          <div>
            <p className="eyebrow">ESPACE DE GESTION</p>
            <h1>Bonjour, {profileName.split(' ')[0]} <span aria-hidden="true">✳</span></h1>
            <p className="welcome-note">Suivez les cotisations et la vie de la caisse en toute simplicité.</p>
          </div>
          <div className="identity-pill"><span>{profileMark}</span><div><strong>{profileName}</strong><small>{profileRole}</small></div></div>
        </section>

        {pageError && <div className="notice error-notice" role="alert">{pageError}</div>}

        <section className="summary-grid" aria-label="Résumé de la caisse">
          <article className="summary-card primary-card">
            <div className="card-label"><span>Solde global</span><span className="card-icon">↗</span></div>
            <p className="summary-value">{loading ? '—' : formatFcfa(summary.soldeGlobal)}</p>
            <span className="card-footnote">Total de la caisse</span>
          </article>
          {isMember && (
            <article className="summary-card personal-card">
              <div className="card-label"><span>Mon solde</span><span className="card-icon">♡</span></div>
              <p className="summary-value">{loading ? '—' : formatFcfa(summary.soldePersonnel)}</p>
              <span className="card-footnote">Vos cotisations enregistrées</span>
            </article>
          )}
          <article className="summary-card">
            <div className="card-label"><span>Cotisations</span><span className="card-icon">▤</span></div>
            <p className="summary-value">{loading ? '—' : summary.nombreCotisations}</p>
            <span className="card-footnote">{isMember ? 'Vos opérations' : 'Opérations enregistrées'}</span>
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
          <div className="presence-summary" aria-label="Cumul des forfaits de présence">
              <span className="presence-summary-icon" aria-hidden="true">＋</span>
              <span><small>Cumul des forfaits de présence</small><strong>{loading ? '—' : formatFcfa(summary.cumulForfaitsPresence)}</strong></span>
            </div>
            <form className="contribution-form" onSubmit={submitContribution}>
              <label className="field"><span>Membre</span>
                <select required value={form.membreId} onChange={(event) => setForm({ ...form, membreId: event.target.value })}>
                  <option value="" disabled>Choisir une membre</option>
                  {members.map((member) => <option key={member.id} value={member.id} disabled={member.actif === false}>{member.nom}{member.actif === false ? ' · désactivée' : ''}</option>)}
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
              <label className="field"><span>Statut de présence</span>
                <select required value={form.statutPresence} onChange={(event) => setForm({ ...form, statutPresence: event.target.value })}>
                  <option value="" disabled>Choisir un statut</option>
                  <option value="PRESENT">Présente · 100 FCFA</option>
                  <option value="ABSENT">Absente · 300 FCFA</option>
                </select>
              </label>
              <div className="form-actions">
                <div className="contribution-preview" aria-live="polite">
                  <small>Aperçu du total encaissé</small>
                  <strong>{totalEncaissePreview === null ? 'Saisir le montant et la présence' : formatFcfa(totalEncaissePreview)}</strong>
                  {forfaitForPreview !== null && <span>Forfait de présence : {formatFcfa(forfaitForPreview)}</span>}
                </div>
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

        {canManageMembers && (
          <section className="panel member-management-panel">
            <div className="section-heading">
              <div><p className="eyebrow">ADMINISTRATION DU GROUPEMENT</p><h2>Gestion des membres</h2></div>
              <span className="section-badge">Présidente et Trésorière</span>
            </div>
            <form className="member-create-form" onSubmit={createMember}>
              <label className="field"><span>Nom complet</span>
                <input required type="text" autoComplete="name" value={memberForm.nom} onChange={(event) => setMemberForm({ ...memberForm, nom: event.target.value })} placeholder="Ex. Khady Ba" />
              </label>
              <label className="field"><span>Email <small>(facultatif)</small></span>
                <input type="email" autoComplete="email" value={memberForm.email} onChange={(event) => setMemberForm({ ...memberForm, email: event.target.value })} placeholder="khady@example.com" />
              </label>
              <label className="field"><span>Téléphone <small>(facultatif)</small></span>
                <input type="tel" autoComplete="tel" value={memberForm.telephone} onChange={(event) => setMemberForm({ ...memberForm, telephone: event.target.value })} placeholder="+221 77 000 00 00" />
              </label>
              <label className="field"><span>Rôle</span>
                <select required value={memberForm.role} onChange={(event) => setMemberForm({ ...memberForm, role: event.target.value })}>
                  <option value="" disabled>Choisir un rôle</option>
                  <option value="MEMBRE">Membre</option>
                  <option value="PRESIDENTE">Présidente</option>
                  <option value="TRESORIERE">Trésorière</option>
                </select>
              </label>
              <label className="field"><span>Mot de passe initial</span>
                <input required type="password" autoComplete="new-password" value={memberForm.motDePasseInitial} onChange={(event) => setMemberForm({ ...memberForm, motDePasseInitial: event.target.value })} />
              </label>
              <button className="button primary-button member-submit" type="submit" disabled={memberSubmitting || loading}>
                {memberSubmitting ? 'Enregistrement…' : 'Ajouter la membre'}
              </button>
            </form>
            {memberMessage && <div className={`notice member-notice ${memberMessage.type === 'success' ? 'success-notice' : 'error-notice'}`} role={memberMessage.type === 'success' ? 'status' : 'alert'}>{memberMessage.text}</div>}
            <div className="managed-members-list">
              <div className="managed-members-head"><h3>Membres inscrites</h3><span>{managementMembers.length}</span></div>
              {managementMembers.length === 0 && <p className="empty-cell">Aucune membre inscrite.</p>}
              {managementMembers.map((member) => (
                <article className={`managed-member ${member.actif === false ? 'inactive' : ''}`} key={member.id}>
                  <div className="managed-member-identity">
                    <span className="member-avatar">{member.nom.split(' ').map((part) => part[0]).join('')}</span>
                    <div><strong>{member.nom}</strong><small>{member.email || member.telephone || 'Contact non renseigné'} · {member.role}</small></div>
                  </div>
                  <span className={`member-status ${member.actif === false ? 'status-inactive' : 'status-active'}`}>{member.actif === false ? 'Désactivée' : 'Active'}</span>
                  <button className="button member-status-button" type="button" onClick={() => toggleMemberActive(member)} disabled={memberSubmitting}>
                    {member.actif === false ? 'Activer' : 'Désactiver'}
                  </button>
                </article>
              ))}
            </div>
          </section>
        )}

        <section className="content-grid">
          <section className="panel table-panel">
            <div className="section-heading table-heading"><div><p className="eyebrow">MOUVEMENTS RÉCENTS</p><h2>Historique des cotisations</h2></div><span className="count-chip">{cotisations.length} opérations</span></div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Membre</th><th>Date</th><th>Libellé</th><th>Référence</th><th>Présence</th><th className="amount-cell">Épargne / encaissé</th></tr></thead>
                <tbody>
                  {loading ? <tr><td className="empty-cell" colSpan="6">Chargement de l’historique…</td></tr> : cotisations.length === 0 ? <tr><td className="empty-cell" colSpan="6">Aucune cotisation à afficher.</td></tr> : cotisations.map((item) => (
                    <tr key={`${item.referenceRecu}-${item.date}`}>
                      <td><span className="member-cell"><span className="member-avatar">{item.membre?.split(' ').map((part) => part[0]).join('')}</span><strong>{item.membre}</strong></span></td>
                      <td>{formatDate(item.date)}</td><td>{item.libelle || 'Cotisation'}</td><td><span className="reference-tag">{item.referenceRecu}</span></td>
                      <td><span className={`presence-pill ${item.statutPresence === 'ABSENT' ? 'absent' : 'present'}`}>{item.statutPresence === 'ABSENT' ? 'Absente' : 'Présente'} · {formatFcfa(item.forfaitPresence)}</span></td>
                      <td className="amount-cell"><strong className="amount-positive">+ {formatFcfa(item.montant)}</strong><small className="collected-total">Total encaissé : {formatFcfa(item.totalEncaisse)}</small></td>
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
                    <div className="audit-entry-copy"><strong>{entry.action === 'COTISATION_ENREGISTREE' ? 'Cotisation enregistrée' : entry.action}</strong><p>{entry.auteur} · {entry.membre} · {entry.statutPresence === 'ABSENT' ? 'Absente' : 'Présente'}</p><small>{formatDate(entry.date)} · reçu {entry.referenceRecu} · forfait {formatFcfa(entry.forfaitPresence)} · encaissé {formatFcfa(entry.totalEncaisse)}</small></div>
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
