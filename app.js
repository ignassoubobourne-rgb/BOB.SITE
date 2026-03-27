// ============================================
// HOTEL GRAND LUXE - APPLICATION JS
// ============================================

const App = {
  user: null,
  currentPage: null,
  notifInterval: null,

  // ---- INIT ----
  async init() {
    await this.checkSession();
    this.renderApp();
    this.initToasts();
  },

  async checkSession() {
    try {
      const res = await this.api('php/auth.php', { action: 'check' }, 'GET');
      if (res.logged_in) {
        this.user = res.user;
      }
    } catch (e) {}
  },

  // ---- RENDER MAIN ----
  renderApp() {
    const app = document.getElementById('app');
    if (!this.user) {
      app.innerHTML = Views.landing();
      this.bindLandingEvents();
    } else if (this.user.role === 'admin') {
      app.innerHTML = Views.adminLayout(this.user);
      this.navigateTo('dashboard');
      this.startNotifPolling();
    } else {
      app.innerHTML = Views.clientLayout(this.user);
      this.navigateTo('rooms');
      this.startNotifPolling();
    }
  },

  navigateTo(page, params = {}) {
    this.currentPage = page;
    // Update nav active
    document.querySelectorAll('.nav-item').forEach(el => {
      el.classList.toggle('active', el.dataset.page === page);
    });
    const content = document.getElementById('page-content');
    if (content) {
      content.innerHTML = '<div class="loading-overlay"><div class="loader"></div></div>';
    }
    this.loadPage(page, params);
  },

  async loadPage(page, params) {
    const isAdmin = this.user?.role === 'admin';
    switch (page) {
      case 'dashboard':   await Pages.adminDashboard(); break;
      case 'reservations_admin': await Pages.adminReservations(params.statut); break;
      case 'clients':     await Pages.adminClients(); break;
      case 'chambres_admin': await Pages.adminChambres(); break;
      case 'notifs':      await Pages.notifications(); break;
      case 'rooms':       await Pages.clientRooms(); break;
      case 'mes_reservations': await Pages.clientReservations(); break;
      case 'notifs_client': await Pages.notifications(); break;
      default: await Pages.clientRooms();
    }
  },

  // ---- AUTH ----
  showLogin() {
    const overlay = document.createElement('div');
    overlay.id = 'auth-overlay';
    overlay.innerHTML = Views.loginForm();
    document.body.appendChild(overlay);
    this.bindAuthEvents('login');
  },

  showRegister() {
    const overlay = document.getElementById('auth-overlay') || (() => { const d = document.createElement('div'); d.id = 'auth-overlay'; document.body.appendChild(d); return d; })();
    overlay.innerHTML = Views.registerForm();
    this.bindAuthEvents('register');
  },

  closeAuth() {
    const el = document.getElementById('auth-overlay');
    if (el) el.remove();
  },

  bindAuthEvents(mode) {
    const el = document.getElementById('auth-overlay');
    if (!el) return;
    el.addEventListener('click', (e) => {
      if (e.target === el) this.closeAuth();
    });
    const form = el.querySelector('form');
    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const btn = form.querySelector('[type=submit]');
        btn.disabled = true;
        btn.textContent = mode === 'login' ? 'Connexion...' : 'Création...';
        const data = Object.fromEntries(new FormData(form));
        data.action = mode === 'login' ? 'login' : 'register';
        try {
          const res = await this.api('php/auth.php', data);
          if (res.success) {
            this.showToast(res.message, 'success');
            if (mode === 'login') {
              this.user = res.user;
              this.closeAuth();
              this.renderApp();
            } else {
              this.closeAuth();
              setTimeout(() => this.showLogin(), 300);
            }
          } else {
            this.showToast(res.message, 'error');
            btn.disabled = false;
            btn.textContent = mode === 'login' ? 'Se connecter' : 'Créer mon compte';
          }
        } catch(e) {
          this.showToast('Erreur serveur. Vérifiez la configuration PHP.', 'error');
          btn.disabled = false;
          btn.textContent = mode === 'login' ? 'Se connecter' : 'Créer mon compte';
        }
      });
    }
    // Toggle switch
    const switchLink = el.querySelector('[data-switch]');
    if (switchLink) {
      switchLink.addEventListener('click', (e) => {
        e.preventDefault();
        if (mode === 'login') this.showRegister();
        else this.showLogin();
      });
    }
  },

  async logout() {
    try { await this.api('php/auth.php', { action: 'logout' }); } catch(e) {}
    this.user = null;
    if (this.notifInterval) { clearInterval(this.notifInterval); this.notifInterval = null; }
    document.getElementById('modal-overlay')?.remove();
    document.getElementById('notif-dropdown')?.remove();
    this.showToast('Déconnexion réussie.', 'success');
    this.renderApp();
  },

  confirmLogout() {
    this.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">🚪 Déconnexion</h2>
        <button class="modal-close" onclick="App.closeModal()">✕</button>
      </div>
      <div class="modal-body" style="text-align:center;padding:40px 28px">
        <div style="font-size:3.5rem;margin-bottom:16px">👋</div>
        <h3 style="font-family:'Playfair Display',serif;font-size:1.3rem;color:var(--navy);margin-bottom:10px">Voulez-vous vous déconnecter ?</h3>
        <p style="color:var(--gray-600);font-size:0.9rem">Vous pourrez vous reconnecter à tout moment avec vos identifiants.</p>
      </div>
      <div class="modal-footer" style="justify-content:center;gap:16px">
        <button class="btn btn-ghost btn-lg" onclick="App.closeModal()">Annuler</button>
        <button class="btn btn-lg" onclick="App.closeModal();App.logout()" style="background:#c0392b;color:white;border:none">🚪 Oui, me déconnecter</button>
      </div>
    `);
  },

  // ---- NOTIFICATIONS ----
  startNotifPolling() {
    this.updateNotifCount();
    this.notifInterval = setInterval(() => this.updateNotifCount(), 30000);
  },

  async updateNotifCount() {
    try {
      const res = await this.api('php/notifications.php', { action: 'count' }, 'GET');
      if (res.success) {
        const badges = document.querySelectorAll('.notif-badge');
        badges.forEach(b => {
          b.textContent = res.count;
          b.style.display = res.count > 0 ? 'flex' : 'none';
        });
      }
    } catch(e) {}
  },

  async toggleNotifDropdown() {
    let dropdown = document.getElementById('notif-dropdown');
    if (dropdown) { dropdown.remove(); return; }

    try {
      const res = await this.api('php/notifications.php', { action: 'list' }, 'GET');
      if (!res.success) return;

      dropdown = document.createElement('div');
      dropdown.id = 'notif-dropdown';
      dropdown.className = 'notif-dropdown';
      dropdown.innerHTML = `
        <div class="notif-header">
          <h3>🔔 Notifications</h3>
          <button class="btn btn-sm btn-ghost" onclick="App.markAllRead()">Tout lire</button>
        </div>
        <div class="notif-list">
          ${res.notifications.length === 0
            ? '<div class="empty-state" style="padding:32px"><div class="empty-state-icon">🔕</div><p>Aucune notification</p></div>'
            : res.notifications.map(n => `
              <div class="notif-item ${n.lu == 0 ? 'unread' : ''}" onclick="App.markRead(${n.id}, this)">
                <div class="notif-title">${this.escHtml(n.titre)}</div>
                <div class="notif-msg">${this.escHtml(n.message)}</div>
                <div class="notif-time">${this.timeAgo(n.date_creation)}</div>
              </div>`).join('')
          }
        </div>
      `;

      const btn = document.querySelector('.notif-bell-btn');
      if (btn) {
        btn.parentElement.style.position = 'relative';
        btn.parentElement.appendChild(dropdown);
      }

      // Close on outside click
      setTimeout(() => {
        document.addEventListener('click', function handler(e) {
          if (!dropdown.contains(e.target) && !btn?.contains(e.target)) {
            dropdown.remove();
            document.removeEventListener('click', handler);
          }
        });
      }, 100);

    } catch(e) {
      this.showToast('Erreur chargement notifications', 'error');
    }
  },

  async markAllRead() {
    await this.api('php/notifications.php', { action: 'mark_read', id: 0 });
    document.getElementById('notif-dropdown')?.remove();
    this.updateNotifCount();
  },

  async markRead(id, el) {
    await this.api('php/notifications.php', { action: 'mark_read', id });
    el?.classList.remove('unread');
    this.updateNotifCount();
  },

  // ---- RESERVATION ----
  async showReservationModal(chambreId) {
    if (!this.user) { this.showLogin(); return; }
    try {
      const res = await this.api(`php/chambres.php?action=detail&id=${chambreId}`, {}, 'GET');
      if (!res.success) { this.showToast(res.message, 'error'); return; }

      const c = res.chambre;
      const today = new Date().toISOString().split('T')[0];
      const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0];

      this.showModal(`
        <div class="modal-header">
          <h2 class="modal-title">🛏️ Réserver - Chambre ${this.escHtml(c.numero)}</h2>
          <button class="modal-close" onclick="App.closeModal()">✕</button>
        </div>
        <div class="modal-body">
          <div class="resa-price-box" style="margin-bottom:20px">
            <div style="color:rgba(255,255,255,0.7);font-size:0.8rem;text-transform:uppercase;letter-spacing:0.1em">${this.escHtml(c.type)} · Étage ${c.etage}</div>
            <div class="price-total">${c.prix_nuit}€ <span style="font-size:1rem;color:rgba(255,255,255,0.5)">/ nuit</span></div>
          </div>
          <form id="resa-form">
            <input type="hidden" name="chambre_id" value="${c.id}">
            <input type="hidden" name="action" value="create">
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">Date d'arrivée *</label>
                <input type="date" name="date_arrivee" class="form-control" required min="${today}" id="date-arrivee" value="${today}">
              </div>
              <div class="form-group">
                <label class="form-label">Date de départ *</label>
                <input type="date" name="date_depart" class="form-control" required min="${tomorrow}" id="date-depart" value="${tomorrow}">
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">Nombre de personnes (max: ${c.capacite})</label>
              <select name="nb_personnes" class="form-control">
                ${Array.from({length: c.capacite}, (_,i) => `<option value="${i+1}">${i+1} personne${i>0?'s':''}</option>`).join('')}
              </select>
            </div>
            <div class="form-group">
              <label class="form-label">Message / Demandes spéciales</label>
              <textarea name="message_client" class="form-control" rows="3" placeholder="Allergies, préférences, heure d'arrivée approximative..."></textarea>
            </div>
            <div id="price-preview" class="resa-price-box">
              <div class="price-detail">Sélectionnez les dates pour voir le total</div>
            </div>
          </form>
        </div>
        <div class="modal-footer">
          <button class="btn btn-ghost" onclick="App.closeModal()">Annuler</button>
          <button class="btn btn-primary btn-lg" onclick="App.submitReservation(${c.prix_nuit})">✨ Confirmer la réservation</button>
        </div>
      `);

      // Price preview
      ['date-arrivee','date-depart'].forEach(id => {
        document.getElementById(id)?.addEventListener('change', () => {
          const arr = document.getElementById('date-arrivee')?.value;
          const dep = document.getElementById('date-depart')?.value;
          if (arr && dep) {
            const nuits = Math.round((new Date(dep) - new Date(arr)) / 86400000);
            const total = nuits * c.prix_nuit;
            document.getElementById('price-preview').innerHTML = nuits > 0
              ? `<div class="price-detail" style="color:rgba(255,255,255,0.7)">${nuits} nuit${nuits>1?'s':''} × ${c.prix_nuit}€</div><div class="price-total">${total.toFixed(2)}€</div>`
              : `<div class="price-detail" style="color:#e87a8a">⚠️ Dates invalides</div>`;
          }
        });
      });
      document.getElementById('date-arrivee')?.dispatchEvent(new Event('change'));

    } catch(e) {
      this.showToast('Erreur chargement chambre', 'error');
    }
  },

  async submitReservation(prixNuit) {
    const form = document.getElementById('resa-form');
    if (!form) return;
    const data = Object.fromEntries(new FormData(form));
    const btn = document.querySelector('.modal-footer .btn-primary');
    if (btn) { btn.disabled = true; btn.textContent = 'Envoi...'; }
    try {
      const res = await this.api('php/reservations.php', data);
      if (res.success) {
        this.showToast(res.message, 'success');
        this.closeModal();
        this.updateNotifCount();
        if (this.currentPage === 'rooms') await Pages.clientRooms();
      } else {
        this.showToast(res.message, 'error');
        if (btn) { btn.disabled = false; btn.textContent = '✨ Confirmer la réservation'; }
      }
    } catch(e) {
      this.showToast('Erreur serveur', 'error');
      if (btn) { btn.disabled = false; btn.textContent = '✨ Confirmer la réservation'; }
    }
  },

  async cancelReservation(id) {
    if (!confirm('Êtes-vous sûr de vouloir annuler cette réservation ?')) return;
    try {
      const res = await this.api('php/reservations.php', { action: 'annuler', id });
      if (res.success) {
        this.showToast(res.message, 'success');
        await Pages.clientReservations();
        this.updateNotifCount();
      } else {
        this.showToast(res.message, 'error');
      }
    } catch(e) {
      this.showToast('Erreur serveur', 'error');
    }
  },

  async updateReservationStatut(id, statut) {
    const msgAdmin = document.getElementById('msg-admin-' + id)?.value || '';
    try {
      const res = await this.api('php/reservations.php', { action: 'update_statut', id, statut, message_admin: msgAdmin });
      if (res.success) {
        this.showToast(res.message, 'success');
        this.closeModal();
        await Pages.adminReservations();
        this.updateNotifCount();
      } else {
        this.showToast(res.message, 'error');
      }
    } catch(e) {
      this.showToast('Erreur serveur', 'error');
    }
  },

  showReservationDetail(resa) {
    const statutLabels = {
      en_attente: { label: '⏳ En attente', class: 'warning' },
      approuvee:  { label: '✅ Approuvée', class: 'success' },
      refusee:    { label: '❌ Refusée', class: 'danger' },
      annulee:    { label: '🚫 Annulée', class: 'gray' },
      terminee:   { label: '✔️ Terminée', class: 'info' },
    };
    const s = statutLabels[resa.statut] || { label: resa.statut, class: 'gray' };
    const nuits = Math.round((new Date(resa.date_depart) - new Date(resa.date_arrivee)) / 86400000);
    const isAdmin = this.user?.role === 'admin';

    this.showModal(`
      <div class="modal-header">
        <h2 class="modal-title">Réservation #${resa.id}</h2>
        <button class="modal-close" onclick="App.closeModal()">✕</button>
      </div>
      <div class="modal-body">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:20px">
          <span class="badge badge-${s.class}" style="font-size:0.85rem;padding:6px 14px">${s.label}</span>
          <span style="color:var(--gray-400);font-size:0.8rem">${this.formatDate(resa.date_reservation)}</span>
        </div>

        ${isAdmin ? `
        <div style="background:var(--gray-100);border-radius:var(--radius);padding:16px;margin-bottom:20px">
          <div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.08em;color:var(--gray-400);margin-bottom:6px">Client</div>
          <div style="font-weight:600;color:var(--navy)">${this.escHtml(resa.prenom + ' ' + resa.nom)}</div>
          <div style="color:var(--gray-600);font-size:0.85rem">${this.escHtml(resa.email)}</div>
          ${resa.telephone ? `<div style="color:var(--gray-600);font-size:0.85rem">${this.escHtml(resa.telephone)}</div>` : ''}
        </div>` : ''}

        <div class="resa-detail">
          <div class="resa-detail-item"><div class="resa-detail-label">Chambre</div><div class="resa-detail-value">N° ${this.escHtml(resa.numero)} - ${this.escHtml(resa.type)}</div></div>
          <div class="resa-detail-item"><div class="resa-detail-label">Étage</div><div class="resa-detail-value">${resa.etage}ème étage</div></div>
          <div class="resa-detail-item"><div class="resa-detail-label">Arrivée</div><div class="resa-detail-value">${this.formatDateSimple(resa.date_arrivee)}</div></div>
          <div class="resa-detail-item"><div class="resa-detail-label">Départ</div><div class="resa-detail-value">${this.formatDateSimple(resa.date_depart)}</div></div>
          <div class="resa-detail-item"><div class="resa-detail-label">Durée</div><div class="resa-detail-value">${nuits} nuit${nuits>1?'s':''}</div></div>
          <div class="resa-detail-item"><div class="resa-detail-label">Personnes</div><div class="resa-detail-value">${resa.nb_personnes}</div></div>
        </div>

        <div class="resa-price-box">
          <div class="price-detail" style="color:rgba(255,255,255,0.6)">${nuits} nuit${nuits>1?'s':''} × ${resa.prix_nuit}€</div>
          <div class="price-total">${parseFloat(resa.prix_total).toFixed(2)}€</div>
        </div>

        ${resa.message_client ? `
          <div class="form-group">
            <div class="form-label">Message du client</div>
            <div style="background:var(--gray-100);border-radius:var(--radius);padding:12px;font-size:0.875rem;color:var(--gray-600)">${this.escHtml(resa.message_client)}</div>
          </div>` : ''}

        ${resa.message_admin ? `
          <div class="form-group">
            <div class="form-label">Note de l'hôtel</div>
            <div style="background:rgba(201,168,76,0.08);border:1px solid rgba(201,168,76,0.2);border-radius:var(--radius);padding:12px;font-size:0.875rem;color:var(--navy)">${this.escHtml(resa.message_admin)}</div>
          </div>` : ''}

        ${isAdmin && resa.statut === 'en_attente' ? `
          <hr class="divider">
          <div class="form-group">
            <label class="form-label">Message pour le client (optionnel)</label>
            <textarea id="msg-admin-${resa.id}" class="form-control" rows="3" placeholder="Informations complémentaires, conditions, etc."></textarea>
          </div>` : ''}
      </div>

      ${isAdmin && resa.statut === 'en_attente' ? `
      <div class="modal-footer">
        <button class="btn btn-ghost" onclick="App.closeModal()">Fermer</button>
        <button class="btn btn-danger" onclick="App.updateReservationStatut(${resa.id},'refusee')">❌ Refuser</button>
        <button class="btn btn-success" onclick="App.updateReservationStatut(${resa.id},'approuvee')">✅ Approuver</button>
      </div>` : `
      <div class="modal-footer">
        <button class="btn btn-primary" onclick="App.closeModal()">Fermer</button>
      </div>`}
    `);
  },

  // ---- MODAL ----
  showModal(html) {
    let overlay = document.getElementById('modal-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'modal-overlay';
      overlay.className = 'modal-overlay';
      document.body.appendChild(overlay);
      overlay.addEventListener('click', (e) => { if (e.target === overlay) this.closeModal(); });
    }
    overlay.innerHTML = `<div class="modal">${html}</div>`;
  },

  closeModal() {
    document.getElementById('modal-overlay')?.remove();
  },

  // ---- LANDING EVENTS ----
  bindLandingEvents() {
    document.getElementById('btn-login')?.addEventListener('click', () => this.showLogin());
    document.getElementById('btn-register')?.addEventListener('click', () => this.showRegister());
    document.getElementById('btn-register-hero')?.addEventListener('click', () => this.showRegister());
    document.querySelectorAll('[data-page-nav]').forEach(el => {
      el.addEventListener('click', () => this.showLogin());
    });
  },

  // ---- API ----
  async api(url, data = {}, method = 'POST') {
    const options = { method, headers: {} };
    if (method === 'POST') {
      const fd = new FormData();
      Object.entries(data).forEach(([k,v]) => fd.append(k, v));
      options.body = fd;
    } else if (method === 'GET' && Object.keys(data).length) {
      const params = new URLSearchParams(data);
      url += (url.includes('?') ? '&' : '?') + params;
    }
    const res = await fetch(url, options);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  },

  // ---- TOAST ----
  initToasts() {
    const tc = document.createElement('div');
    tc.id = 'toast-container';
    tc.className = 'toast-container';
    document.body.appendChild(tc);
  },

  showToast(msg, type = 'info') {
    const icons = { success: '✅', error: '❌', warning: '⚠️', info: 'ℹ️' };
    const tc = document.getElementById('toast-container');
    if (!tc) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.innerHTML = `
      <span class="toast-icon">${icons[type] || 'ℹ️'}</span>
      <span class="toast-msg">${this.escHtml(msg)}</span>
      <button class="toast-close" onclick="this.parentElement.remove()">✕</button>
    `;
    tc.appendChild(toast);
    setTimeout(() => toast.style.animation = 'slideInRight 0.3s ease reverse', 3500);
    setTimeout(() => toast.remove(), 4000);
  },

  // ---- HELPERS ----
  escHtml(str) {
    if (!str) return '';
    return String(str).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
  },
  formatDate(d) {
    if (!d) return '';
    return new Date(d).toLocaleDateString('fr-FR', { day:'2-digit', month:'long', year:'numeric', hour:'2-digit', minute:'2-digit' });
  },
  formatDateSimple(d) {
    if (!d) return '';
    return new Date(d).toLocaleDateString('fr-FR', { day:'2-digit', month:'long', year:'numeric' });
  },
  timeAgo(d) {
    const diff = Date.now() - new Date(d);
    const m = Math.floor(diff/60000), h = Math.floor(diff/3600000), days = Math.floor(diff/86400000);
    if (days > 0) return `il y a ${days} jour${days>1?'s':''}`;
    if (h > 0) return `il y a ${h} heure${h>1?'s':''}`;
    if (m > 0) return `il y a ${m} minute${m>1?'s':''}`;
    return 'à l\'instant';
  },
  statutBadge(statut) {
    const map = {
      disponible: 'success', occupee: 'danger', maintenance: 'warning',
      en_attente: 'warning', approuvee: 'success', refusee: 'danger',
      annulee: 'gray', terminee: 'info'
    };
    const labels = {
      disponible: '✅ Disponible', occupee: '🚫 Occupée', maintenance: '🔧 Maintenance',
      en_attente: '⏳ En attente', approuvee: '✅ Approuvée', refusee: '❌ Refusée',
      annulee: '🚫 Annulée', terminee: '✔️ Terminée'
    };
    return `<span class="badge badge-${map[statut]||'gray'}">${labels[statut]||statut}</span>`;
  }
};

// ============================================
// VIEWS
// ============================================
const Views = {
  landing() {
    return `
    <div class="landing">
      <header class="landing-header">
        <div class="landing-logo">
          <span class="landing-logo-icon">🏨</span>
          <div class="landing-logo-text">
            <h1>Grand Luxe</h1>
            <span>Hôtel & Resort</span>
          </div>
        </div>
        <div class="landing-header-actions">
          <button class="btn btn-dark" id="btn-login">Se connecter</button>
          <button class="btn btn-primary" id="btn-register">Créer un compte</button>
        </div>
      </header>
      <div class="landing-hero">
        <div class="hero-content">
          <div class="hero-badge">⭐⭐⭐⭐⭐ &nbsp; Établissement 5 étoiles</div>
          <h1 class="hero-title">L'Art de Vivre<br>l'<span>Hôtellerie</span><br>de Luxe</h1>
          <p class="hero-desc">Découvrez une expérience d'hospitalité inégalée. Réservez votre séjour et laissez-vous envelopper par le raffinement absolu de notre établissement.</p>
          <div style="display:flex;gap:16px;margin-bottom:40px">
            <button class="btn btn-primary btn-lg" id="btn-register-hero">Réserver maintenant</button>
            <button class="btn btn-secondary btn-lg" data-page-nav>Voir les chambres</button>
          </div>
          <div class="hero-stats">
            <div><span class="hero-stat-num">12</span><span class="hero-stat-label">Chambres & Suites</span></div>
            <div><span class="hero-stat-num">5★</span><span class="hero-stat-label">Service Premium</span></div>
            <div><span class="hero-stat-num">24h</span><span class="hero-stat-label">Disponible</span></div>
          </div>
        </div>
        <div class="hero-visual">
          <div class="hero-rooms-preview">
            <div class="room-preview-card"><div class="room-preview-num">101</div><div class="room-preview-type">Chambre Simple</div><div class="room-preview-price">Dès 89€ / nuit</div></div>
            <div class="room-preview-card"><div class="room-preview-num">201</div><div class="room-preview-type">Chambre Double</div><div class="room-preview-price">Dès 139€ / nuit</div></div>
            <div class="room-preview-card"><div class="room-preview-num">301</div><div class="room-preview-type">Suite Luxe</div><div class="room-preview-price">Dès 289€ / nuit</div></div>
            <div class="room-preview-card"><div class="room-preview-num">401</div><div class="room-preview-type">Suite Présidentielle</div><div class="room-preview-price">Dès 599€ / nuit</div></div>
          </div>
        </div>
      </div>
      <div class="landing-features">
        <div class="feature-card"><div class="feature-icon">🛎️</div><h3 class="feature-title">Service Conciergerie</h3><p class="feature-desc">Notre équipe dédiée est à votre service 24h/24 pour répondre à toutes vos demandes.</p></div>
        <div class="feature-card"><div class="feature-icon">🍽️</div><h3 class="feature-title">Restaurant Gastronomique</h3><p class="feature-desc">Savourez une cuisine raffinée élaborée par notre chef étoilé dans un cadre élégant.</p></div>
        <div class="feature-card"><div class="feature-icon">💆</div><h3 class="feature-title">Spa & Bien-être</h3><p class="feature-desc">Détendez-vous dans notre espace spa avec piscine intérieure, sauna et soins exclusifs.</p></div>
      </div>
    </div>`;
  },

  loginForm() {
    return `
    <div class="auth-overlay" id="auth-overlay">
      <div class="auth-modal">
        <div class="auth-header">
          <div class="auth-header-icon">🔐</div>
          <h2>Connexion</h2>
          <p>Accédez à votre espace personnel</p>
        </div>
        <div class="auth-body">
          <form id="login-form">
            <div class="form-group">
              <label class="form-label">Adresse email</label>
              <input type="email" name="email" class="form-control" placeholder="votre@email.com" required autocomplete="email">
            </div>
            <div class="form-group">
              <label class="form-label">Mot de passe</label>
              <input type="password" name="mot_de_passe" class="form-control" placeholder="••••••••" required autocomplete="current-password">
            </div>
            <button type="submit" class="btn btn-primary btn-full btn-lg" style="margin-top:8px">Se connecter</button>
          </form>
        </div>
        <div class="auth-footer">
          Pas encore de compte ? <a href="#" data-switch>Créer un compte</a>
        </div>
      </div>
    </div>`;
  },

  registerForm() {
    return `
    <div class="auth-overlay" id="auth-overlay">
      <div class="auth-modal">
        <div class="auth-header">
          <div class="auth-header-icon">✨</div>
          <h2>Créer un compte</h2>
          <p>Rejoignez l'Hôtel Grand Luxe</p>
        </div>
        <div class="auth-body">
          <form id="register-form">
            <div class="form-row">
              <div class="form-group"><label class="form-label">Nom *</label><input type="text" name="nom" class="form-control" placeholder="Dupont" required></div>
              <div class="form-group"><label class="form-label">Prénom *</label><input type="text" name="prenom" class="form-control" placeholder="Marie" required></div>
            </div>
            <div class="form-group"><label class="form-label">Email *</label><input type="email" name="email" class="form-control" placeholder="marie@email.com" required></div>
            <div class="form-group"><label class="form-label">Téléphone</label><input type="tel" name="telephone" class="form-control" placeholder="+33 6 12 34 56 78"></div>
            <div class="form-group"><label class="form-label">Mot de passe * (min. 6 caractères)</label><input type="password" name="mot_de_passe" class="form-control" placeholder="••••••••" required minlength="6"></div>
            <button type="submit" class="btn btn-primary btn-full btn-lg" style="margin-top:8px">Créer mon compte</button>
          </form>
        </div>
        <div class="auth-footer">
          Déjà un compte ? <a href="#" data-switch>Se connecter</a>
        </div>
      </div>
    </div>`;
  },

  adminLayout(user) {
    const initials = (user.prenom[0] + user.nom[0]).toUpperCase();
    return `
    <div class="sidebar-backdrop" id="sidebar-backdrop" onclick="App.closeSidebar()"></div>
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-logo">
        <span class="logo-icon">🏨</span>
        <h2>Grand Luxe</h2>
        <span>Administration</span>
      </div>
      <nav class="sidebar-nav">
        <div class="nav-section-title">Tableau de bord</div>
        <button class="nav-item" data-page="dashboard" onclick="App.navigateTo('dashboard')"><span class="nav-icon">📊</span> Tableau de bord</button>
        <div class="nav-section-title" style="margin-top:8px">Réservations</div>
        <button class="nav-item" data-page="reservations_admin" onclick="App.navigateTo('reservations_admin',{statut:''})"><span class="nav-icon">📋</span> Toutes les réservations</button>
        <button class="nav-item" onclick="App.navigateTo('reservations_admin',{statut:'en_attente'})"><span class="nav-icon">⏳</span> En attente <span class="nav-badge" id="badge-attente">0</span></button>
        <button class="nav-item" onclick="App.navigateTo('reservations_admin',{statut:'approuvee'})"><span class="nav-icon">✅</span> Approuvées</button>
        <div class="nav-section-title" style="margin-top:8px">Hébergement</div>
        <button class="nav-item" data-page="chambres_admin" onclick="App.navigateTo('chambres_admin')"><span class="nav-icon">🛏️</span> Chambres</button>
        <div class="nav-section-title" style="margin-top:8px">Clients</div>
        <button class="nav-item" data-page="clients" onclick="App.navigateTo('clients')"><span class="nav-icon">👥</span> Clients</button>
        <div class="nav-section-title" style="margin-top:8px">Compte</div>
        <button class="nav-item" data-page="notifs" onclick="App.navigateTo('notifs')"><span class="nav-icon">🔔</span> Notifications <span class="nav-badge notif-badge" id="notif-nav-badge" style="display:none">0</span></button>
      </nav>
      <div class="sidebar-footer">
        <div class="user-info">
          <div class="user-avatar">${initials}</div>
          <div><div class="user-name">${App.escHtml(user.prenom + ' ' + user.nom)}</div><div class="user-role">Administrateur</div></div>
        </div>
        <button class="btn-logout" onclick="App.confirmLogout()">🚪 Se déconnecter</button>
      </div>
    </aside>
    <main class="main-content">
      <header class="top-bar">
        <div style="display:flex;align-items:center;gap:12px">
          <button class="sidebar-toggle" onclick="App.toggleSidebar()">☰</button>
          <h1 id="page-title">Tableau de bord</h1>
        </div>
        <div class="top-bar-actions">
          <div style="position:relative">
            <button class="notif-bell-btn" onclick="App.toggleNotifDropdown()">🔔<span class="notif-count notif-badge" style="display:none">0</span></button>
          </div>
          <div class="user-avatar" style="width:36px;height:36px;font-size:0.8rem;cursor:default;title='${App.escHtml(user.prenom)}'}">${initials}</div>
          <button class="btn btn-sm" onclick="App.confirmLogout()" style="background:rgba(139,38,53,0.12);color:#c0392b;border:1px solid rgba(139,38,53,0.25);border-radius:var(--radius);padding:7px 14px;font-size:0.8rem;cursor:pointer;display:flex;align-items:center;gap:6px;font-family:'Montserrat',sans-serif;font-weight:500;transition:var(--transition)" onmouseover="this.style.background='rgba(139,38,53,0.25)'" onmouseout="this.style.background='rgba(139,38,53,0.12)'">🚪 Déconnexion</button>
        </div>
      </header>
      <div class="page-content" id="page-content"></div>
    </main>`;
  },

  clientLayout(user) {
    const initials = (user.prenom[0] + user.nom[0]).toUpperCase();
    return `
    <div class="sidebar-backdrop" id="sidebar-backdrop" onclick="App.closeSidebar()"></div>
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-logo">
        <span class="logo-icon">🏨</span>
        <h2>Grand Luxe</h2>
        <span>Espace Client</span>
      </div>
      <nav class="sidebar-nav">
        <div class="nav-section-title">Réservations</div>
        <button class="nav-item" data-page="rooms" onclick="App.navigateTo('rooms')"><span class="nav-icon">🛏️</span> Nos Chambres</button>
        <button class="nav-item" data-page="mes_reservations" onclick="App.navigateTo('mes_reservations')"><span class="nav-icon">📋</span> Mes réservations</button>
        <div class="nav-section-title" style="margin-top:8px">Compte</div>
        <button class="nav-item" data-page="notifs_client" onclick="App.navigateTo('notifs_client')"><span class="nav-icon">🔔</span> Notifications <span class="nav-badge notif-badge" style="display:none">0</span></button>
      </nav>
      <div class="sidebar-footer">
        <div class="user-info">
          <div class="user-avatar">${initials}</div>
          <div><div class="user-name">${App.escHtml(user.prenom + ' ' + user.nom)}</div><div class="user-role">Client</div></div>
        </div>
        <button class="btn-logout" onclick="App.confirmLogout()">🚪 Se déconnecter</button>
      </div>
    </aside>
    <main class="main-content">
      <header class="top-bar">
        <div style="display:flex;align-items:center;gap:12px">
          <button class="sidebar-toggle" onclick="App.toggleSidebar()">☰</button>
          <h1 id="page-title">Nos Chambres</h1>
        </div>
        <div class="top-bar-actions">
          <div style="position:relative">
            <button class="notif-bell-btn" onclick="App.toggleNotifDropdown()">🔔<span class="notif-count notif-badge" style="display:none">0</span></button>
          </div>
          <div class="user-avatar" style="width:36px;height:36px;font-size:0.8rem;cursor:default">${initials}</div>
          <button class="btn btn-sm" onclick="App.confirmLogout()" style="background:rgba(139,38,53,0.12);color:#c0392b;border:1px solid rgba(139,38,53,0.25);border-radius:var(--radius);padding:7px 14px;font-size:0.8rem;cursor:pointer;display:flex;align-items:center;gap:6px;font-family:'Montserrat',sans-serif;font-weight:500;transition:var(--transition)" onmouseover="this.style.background='rgba(139,38,53,0.25)'" onmouseout="this.style.background='rgba(139,38,53,0.12)'">🚪 Déconnexion</button>
        </div>
      </header>
      <div class="page-content" id="page-content"></div>
    </main>`;
  },

  toggleSidebar() {
    document.getElementById('sidebar')?.classList.toggle('open');
    document.getElementById('sidebar-backdrop')?.classList.toggle('show');
  },

  closeSidebar() {
    document.getElementById('sidebar')?.classList.remove('open');
    document.getElementById('sidebar-backdrop')?.classList.remove('show');
  }
};

App.toggleSidebar = Views.toggleSidebar;
App.closeSidebar = Views.closeSidebar;

// ============================================
// PAGES
// ============================================
const Pages = {

  async adminDashboard() {
    document.getElementById('page-title').textContent = 'Tableau de bord';
    const content = document.getElementById('page-content');
    try {
      const [statsRes, resasRes] = await Promise.all([
        App.api('php/chambres.php?action=stats', {}, 'GET'),
        App.api('php/reservations.php?action=all&statut=en_attente', {}, 'GET')
      ]);
      const s = statsRes.stats;
      const resas = resasRes.reservations?.slice(0, 5) || [];

      // Update badge
      const badge = document.getElementById('badge-attente');
      if (badge) { badge.textContent = s.en_attente; badge.style.display = s.en_attente > 0 ? 'flex' : 'none'; }

      content.innerHTML = `
        <div class="stats-grid">
          <div class="stat-card"><div class="stat-icon gold">🛏️</div><div><div class="stat-value">${s.total}</div><div class="stat-label">Total chambres</div></div></div>
          <div class="stat-card"><div class="stat-icon success">✅</div><div><div class="stat-value">${s.disponibles}</div><div class="stat-label">Disponibles</div></div></div>
          <div class="stat-card"><div class="stat-icon danger">🚫</div><div><div class="stat-value">${s.occupees}</div><div class="stat-label">Occupées</div></div></div>
          <div class="stat-card"><div class="stat-icon warning">⏳</div><div><div class="stat-value">${s.en_attente}</div><div class="stat-label">En attente</div></div></div>
          <div class="stat-card"><div class="stat-icon info">📋</div><div><div class="stat-value">${s.approuvees}</div><div class="stat-label">Approuvées</div></div></div>
          <div class="stat-card"><div class="stat-icon navy">👥</div><div><div class="stat-value">${s.total_clients}</div><div class="stat-label">Clients</div></div></div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">⏳ Réservations en attente</h3>
            <button class="btn btn-primary btn-sm" onclick="App.navigateTo('reservations_admin',{statut:'en_attente'})">Voir tout</button>
          </div>
          <div class="card-body" style="padding:0">
            ${resas.length === 0
              ? '<div class="empty-state"><div class="empty-state-icon">✅</div><p>Aucune réservation en attente</p></div>'
              : `<div class="table-wrapper"><table>
                  <thead><tr><th>Client</th><th>Chambre</th><th>Arrivée</th><th>Départ</th><th>Montant</th><th>Action</th></tr></thead>
                  <tbody>
                    ${resas.map(r => `
                      <tr>
                        <td><strong>${App.escHtml(r.prenom+' '+r.nom)}</strong><br><small style="color:var(--gray-400)">${App.escHtml(r.email)}</small></td>
                        <td>N°${App.escHtml(r.numero)} <span class="badge badge-info">${App.escHtml(r.type)}</span></td>
                        <td>${App.formatDateSimple(r.date_arrivee)}</td>
                        <td>${App.formatDateSimple(r.date_depart)}</td>
                        <td class="price-highlight">${parseFloat(r.prix_total).toFixed(2)}€</td>
                        <td><button class="btn btn-primary btn-sm" onclick='App.showReservationDetail(${JSON.stringify(r).replace(/'/g,"&#39;")})'>Traiter</button></td>
                      </tr>`).join('')}
                  </tbody>
                </table></div>`
            }
          </div>
        </div>`;
    } catch(e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><h3>Erreur de connexion</h3><p>Vérifiez votre configuration PHP/MySQL dans php/config.php</p></div>`;
    }
  },

  async adminReservations(statut = '') {
    const titles = { '': 'Toutes les réservations', en_attente: 'Réservations en attente', approuvee: 'Réservations approuvées', refusee: 'Réservations refusées' };
    document.getElementById('page-title').textContent = titles[statut] || 'Réservations';
    const content = document.getElementById('page-content');
    try {
      const url = statut ? `php/reservations.php?action=all&statut=${statut}` : 'php/reservations.php?action=all';
      const res = await App.api(url, {}, 'GET');
      const resas = res.reservations || [];

      content.innerHTML = `
        <div class="section-header">
          <div><h2 class="section-title">${titles[statut] || 'Toutes les réservations'}</h2><div class="section-subtitle">${resas.length} réservation${resas.length !== 1 ? 's' : ''}</div></div>
          <div style="display:flex;gap:8px">
            <button class="btn ${!statut?'btn-primary':'btn-ghost'} btn-sm" onclick="App.navigateTo('reservations_admin',{statut:''})">Toutes</button>
            <button class="btn ${statut==='en_attente'?'btn-primary':'btn-ghost'} btn-sm" onclick="App.navigateTo('reservations_admin',{statut:'en_attente'})">En attente</button>
            <button class="btn ${statut==='approuvee'?'btn-primary':'btn-ghost'} btn-sm" onclick="App.navigateTo('reservations_admin',{statut:'approuvee'})">Approuvées</button>
          </div>
        </div>
        <div class="card">
          <div class="card-body" style="padding:0">
            ${resas.length === 0
              ? '<div class="empty-state"><div class="empty-state-icon">📋</div><p>Aucune réservation trouvée</p></div>'
              : `<div class="table-wrapper"><table>
                  <thead><tr><th>#</th><th>Client</th><th>Chambre</th><th>Arrivée</th><th>Départ</th><th>Montant</th><th>Statut</th><th>Action</th></tr></thead>
                  <tbody>
                    ${resas.map(r => `<tr>
                      <td style="color:var(--gray-400)">#${r.id}</td>
                      <td><strong>${App.escHtml(r.prenom+' '+r.nom)}</strong><br><small style="color:var(--gray-400)">${App.escHtml(r.email)}</small></td>
                      <td>N°${App.escHtml(r.numero)}<br><small class="badge badge-info">${App.escHtml(r.type)}</small></td>
                      <td>${App.formatDateSimple(r.date_arrivee)}</td>
                      <td>${App.formatDateSimple(r.date_depart)}</td>
                      <td class="price-highlight">${parseFloat(r.prix_total).toFixed(2)}€</td>
                      <td>${App.statutBadge(r.statut)}</td>
                      <td><button class="btn btn-primary btn-sm" onclick='App.showReservationDetail(${JSON.stringify(r).replace(/'/g,"&#39;")})'>Détails</button></td>
                    </tr>`).join('')}
                  </tbody>
                </table></div>`
            }
          </div>
        </div>`;
    } catch(e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><p>Erreur chargement</p></div>`;
    }
  },

  async adminClients() {
    document.getElementById('page-title').textContent = 'Gestion des clients';
    const content = document.getElementById('page-content');
    try {
      const res = await App.api('php/clients.php?action=list', {}, 'GET');
      const clients = res.clients || [];
      content.innerHTML = `
        <div class="section-header">
          <div><h2 class="section-title">Clients enregistrés</h2><div class="section-subtitle">${clients.length} client${clients.length !== 1 ? 's' : ''}</div></div>
        </div>
        <div class="card">
          <div class="card-body" style="padding:0">
            ${clients.length === 0
              ? '<div class="empty-state"><div class="empty-state-icon">👥</div><p>Aucun client enregistré</p></div>'
              : `<div class="table-wrapper"><table>
                  <thead><tr><th>Client</th><th>Email</th><th>Téléphone</th><th>Réservations</th><th>Approuvées</th><th>En attente</th><th>Dépenses totales</th><th>Inscrit le</th></tr></thead>
                  <tbody>
                    ${clients.map(c => `<tr>
                      <td><div style="display:flex;align-items:center;gap:10px"><div class="user-avatar" style="width:32px;height:32px;font-size:0.75rem;background:linear-gradient(135deg,var(--gold),var(--gold-light))">${(c.prenom[0]+c.nom[0]).toUpperCase()}</div><strong>${App.escHtml(c.prenom+' '+c.nom)}</strong></div></td>
                      <td>${App.escHtml(c.email)}</td>
                      <td>${App.escHtml(c.telephone||'—')}</td>
                      <td style="text-align:center">${c.total_reservations||0}</td>
                      <td style="text-align:center"><span class="badge badge-success">${c.reservations_approuvees||0}</span></td>
                      <td style="text-align:center"><span class="badge badge-warning">${c.reservations_attente||0}</span></td>
                      <td class="price-highlight">${c.total_depenses ? parseFloat(c.total_depenses).toFixed(2)+'€' : '—'}</td>
                      <td style="color:var(--gray-400);font-size:0.8rem">${App.formatDateSimple(c.date_inscription)}</td>
                    </tr>`).join('')}
                  </tbody>
                </table></div>`
            }
          </div>
        </div>`;
    } catch(e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><p>Erreur chargement</p></div>`;
    }
  },

  async adminChambres() {
    document.getElementById('page-title').textContent = 'Gestion des chambres';
    const content = document.getElementById('page-content');
    try {
      const res = await App.api('php/chambres.php?action=list', {}, 'GET');
      const chambres = res.chambres || [];
      content.innerHTML = `
        <div class="section-header">
          <div><h2 class="section-title">Chambres de l'hôtel</h2><div class="section-subtitle">${chambres.length} chambre${chambres.length !== 1 ? 's' : ''}</div></div>
        </div>
        <div class="rooms-grid">
          ${chambres.map(c => `
            <div class="room-card">
              <div class="room-card-image">
                <span class="room-card-number">${c.numero}</span>
                <span class="room-card-type-badge">${c.type}</span>
                <div class="room-card-status">${App.statutBadge(c.statut)}</div>
              </div>
              <div class="room-card-body">
                <div class="room-card-header">
                  <div class="room-card-title">Chambre ${c.numero}</div>
                  <div class="room-card-price"><div class="price-num">${c.prix_nuit}€</div><div class="price-label">/ nuit</div></div>
                </div>
                <div class="room-amenities">
                  ${c.climatisation ? '<span class="amenity-tag">❄️ Clim</span>' : ''}
                  ${c.wifi ? '<span class="amenity-tag">📶 WiFi</span>' : ''}
                  ${c.television ? '<span class="amenity-tag">📺 TV</span>' : ''}
                  ${c.balcon ? '<span class="amenity-tag">🌿 Balcon</span>' : ''}
                  ${c.vue_mer ? '<span class="amenity-tag">🌊 Vue mer</span>' : ''}
                  <span class="amenity-tag">👤×${c.capacite}</span>
                </div>
                <div style="display:flex;gap:8px;flex-wrap:wrap">
                  <select class="form-control" style="flex:1;min-width:120px" onchange="App.updateChambreStatut(${c.id},this.value)">
                    <option value="disponible" ${c.statut==='disponible'?'selected':''}>✅ Disponible</option>
                    <option value="occupee" ${c.statut==='occupee'?'selected':''}>🚫 Occupée</option>
                    <option value="maintenance" ${c.statut==='maintenance'?'selected':''}>🔧 Maintenance</option>
                  </select>
                </div>
              </div>
            </div>`).join('')}
        </div>`;
    } catch(e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><p>Erreur chargement</p></div>`;
    }
  },

  async clientRooms() {
    document.getElementById('page-title').textContent = 'Nos Chambres';
    const content = document.getElementById('page-content');
    try {
      const res = await App.api('php/chambres.php?action=list', {}, 'GET');
      const chambres = res.chambres || [];
      content.innerHTML = `
        <div class="section-header">
          <div><h2 class="section-title">Nos Chambres & Suites</h2><div class="section-subtitle">Découvrez notre sélection de ${chambres.length} hébergements d'exception</div></div>
        </div>
        <div class="filters-bar">
          <div class="filter-group"><label class="form-label">Type</label>
            <select class="form-control" id="filter-type" onchange="Pages.filterRooms()">
              <option value="">Tous les types</option>
              <option value="Simple">Simple</option><option value="Double">Double</option>
              <option value="Deluxe">Deluxe</option><option value="Suite">Suite</option>
              <option value="Présidentielle">Présidentielle</option>
            </select>
          </div>
          <div class="filter-group"><label class="form-label">Statut</label>
            <select class="form-control" id="filter-statut" onchange="Pages.filterRooms()">
              <option value="">Tous</option><option value="disponible">Disponible</option>
            </select>
          </div>
          <div class="filter-group"><label class="form-label">Prix max / nuit</label>
            <select class="form-control" id="filter-prix" onchange="Pages.filterRooms()">
              <option value="">Tous les prix</option>
              <option value="100">≤ 100€</option><option value="200">≤ 200€</option>
              <option value="300">≤ 300€</option><option value="600">≤ 600€</option>
            </select>
          </div>
          <button class="btn btn-ghost btn-sm" onclick="Pages.resetFilters()">↺ Réinitialiser</button>
        </div>
        <div class="rooms-grid" id="rooms-grid">
          ${chambres.map(c => `
            <div class="room-card" data-type="${c.type}" data-statut="${c.statut}" data-prix="${c.prix_nuit}" onclick="App.showReservationModal(${c.id})">
              <div class="room-card-image">
                <span class="room-card-number">${c.numero}</span>
                <span class="room-card-type-badge">${c.type}</span>
                <div class="room-card-status">${App.statutBadge(c.statut)}</div>
              </div>
              <div class="room-card-body">
                <div class="room-card-header">
                  <div><div class="room-card-title">Chambre ${c.numero}</div><small style="color:var(--gray-400)">Étage ${c.etage} · ${c.capacite} pers. max</small></div>
                  <div class="room-card-price"><div class="price-num">${c.prix_nuit}€</div><div class="price-label">/ nuit</div></div>
                </div>
                <p class="room-card-desc">${App.escHtml(c.description)}</p>
                <div class="room-amenities">
                  ${c.climatisation ? '<span class="amenity-tag">❄️ Clim</span>' : ''}
                  ${c.wifi ? '<span class="amenity-tag">📶 WiFi</span>' : ''}
                  ${c.television ? '<span class="amenity-tag">📺 TV</span>' : ''}
                  ${c.balcon ? '<span class="amenity-tag">🌿 Balcon</span>' : ''}
                  ${c.vue_mer ? '<span class="amenity-tag">🌊 Vue mer</span>' : ''}
                </div>
                <button class="btn ${c.statut === 'disponible' ? 'btn-primary' : 'btn-ghost'} btn-full btn-sm" ${c.statut !== 'disponible' ? 'disabled' : ''}>
                  ${c.statut === 'disponible' ? '✨ Réserver cette chambre' : c.statut === 'occupee' ? '🚫 Non disponible' : '🔧 En maintenance'}
                </button>
              </div>
            </div>`).join('')}
        </div>`;
    } catch(e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><p>Erreur chargement. Vérifiez la config PHP.</p></div>`;
    }
  },

  filterRooms() {
    const type   = document.getElementById('filter-type')?.value;
    const statut = document.getElementById('filter-statut')?.value;
    const prix   = document.getElementById('filter-prix')?.value;
    document.querySelectorAll('#rooms-grid .room-card').forEach(card => {
      let show = true;
      if (type && card.dataset.type !== type) show = false;
      if (statut && card.dataset.statut !== statut) show = false;
      if (prix && parseFloat(card.dataset.prix) > parseFloat(prix)) show = false;
      card.style.display = show ? '' : 'none';
    });
  },

  resetFilters() {
    ['filter-type','filter-statut','filter-prix'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    document.querySelectorAll('#rooms-grid .room-card').forEach(c => c.style.display = '');
  },

  async clientReservations() {
    document.getElementById('page-title').textContent = 'Mes réservations';
    const content = document.getElementById('page-content');
    try {
      const res = await App.api('php/reservations.php?action=mes_reservations', {}, 'GET');
      const resas = res.reservations || [];
      content.innerHTML = `
        <div class="section-header">
          <div><h2 class="section-title">Mes réservations</h2><div class="section-subtitle">${resas.length} réservation${resas.length !== 1 ? 's' : ''}</div></div>
        </div>
        ${resas.length === 0
          ? `<div class="empty-state"><div class="empty-state-icon">🛏️</div><h3>Aucune réservation</h3><p>Vous n'avez pas encore effectué de réservation.</p><button class="btn btn-primary" style="margin-top:16px" onclick="App.navigateTo('rooms')">Voir les chambres</button></div>`
          : `<div style="display:flex;flex-direction:column;gap:16px">
              ${resas.map(r => {
                const nuits = Math.round((new Date(r.date_depart) - new Date(r.date_arrivee)) / 86400000);
                return `<div class="card">
                  <div class="card-body">
                    <div style="display:flex;align-items:flex-start;justify-content:space-between;gap:16px;flex-wrap:wrap">
                      <div>
                        <div style="display:flex;align-items:center;gap:10px;margin-bottom:8px">
                          <strong>Chambre N°${App.escHtml(r.numero)}</strong>
                          <span class="badge badge-info">${App.escHtml(r.type)}</span>
                          ${App.statutBadge(r.statut)}
                        </div>
                        <div style="color:var(--gray-600);font-size:0.875rem">
                          📅 Du ${App.formatDateSimple(r.date_arrivee)} au ${App.formatDateSimple(r.date_depart)} · ${nuits} nuit${nuits>1?'s':''}
                          · ${r.nb_personnes} personne${r.nb_personnes>1?'s':''}
                        </div>
                        ${r.message_admin ? `<div style="margin-top:8px;font-size:0.8rem;color:var(--navy);background:rgba(201,168,76,0.08);padding:8px 12px;border-radius:6px;border-left:3px solid var(--gold)">💬 ${App.escHtml(r.message_admin)}</div>` : ''}
                      </div>
                      <div style="text-align:right">
                        <div class="price-highlight" style="font-size:1.4rem">${parseFloat(r.prix_total).toFixed(2)}€</div>
                        <div style="color:var(--gray-400);font-size:0.75rem">${r.prix_nuit}€ × ${nuits} nuit${nuits>1?'s':''}</div>
                        ${['en_attente','approuvee'].includes(r.statut)
                          ? `<button class="btn btn-danger btn-sm" style="margin-top:8px" onclick="App.cancelReservation(${r.id})">Annuler</button>` : ''}
                      </div>
                    </div>
                  </div>
                </div>`;
              }).join('')}
            </div>`
        }`;
    } catch(e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><p>Erreur chargement</p></div>`;
    }
  },

  async notifications() {
    const isAdmin = App.user?.role === 'admin';
    document.getElementById('page-title').textContent = 'Notifications';
    const content = document.getElementById('page-content');
    try {
      const res = await App.api('php/notifications.php?action=list', {}, 'GET');
      const notifs = res.notifications || [];
      await App.api('php/notifications.php', { action: 'mark_read', id: 0 });
      App.updateNotifCount();

      content.innerHTML = `
        <div class="section-header">
          <div><h2 class="section-title">Notifications</h2><div class="section-subtitle">${notifs.length} notification${notifs.length !== 1 ? 's' : ''}</div></div>
        </div>
        ${notifs.length === 0
          ? '<div class="empty-state"><div class="empty-state-icon">🔕</div><h3>Aucune notification</h3></div>'
          : `<div style="display:flex;flex-direction:column;gap:10px">
              ${notifs.map(n => `
                <div class="card">
                  <div class="card-body" style="display:flex;gap:16px;align-items:flex-start">
                    <div style="font-size:1.5rem">${{nouvelle_reservation:'🛎️',approbation:'✅',refus:'❌',annulation:'🚫',systeme:'ℹ️'}[n.type]||'🔔'}</div>
                    <div style="flex:1">
                      <div style="font-weight:600;margin-bottom:4px">${App.escHtml(n.titre)}</div>
                      <div style="color:var(--gray-600);font-size:0.875rem">${App.escHtml(n.message)}</div>
                      <div style="color:var(--gray-400);font-size:0.75rem;margin-top:6px">${App.timeAgo(n.date_creation)}</div>
                    </div>
                  </div>
                </div>`).join('')}
            </div>`
        }`;
    } catch(e) {
      content.innerHTML = `<div class="empty-state"><div class="empty-state-icon">⚠️</div><p>Erreur chargement</p></div>`;
    }
  }
};

// Add missing App methods
App.updateChambreStatut = async function(id, statut) {
  try {
    const res = await this.api('php/chambres.php', { action: 'update_statut', id, statut });
    if (res.success) this.showToast(res.message, 'success');
    else this.showToast(res.message, 'error');
  } catch(e) { this.showToast('Erreur serveur', 'error'); }
};

App.formatDateSimple = function(d) {
  if (!d) return '';
  return new Date(d).toLocaleDateString('fr-FR', { day:'2-digit', month:'long', year:'numeric' });
};

// Initialize
document.addEventListener('DOMContentLoaded', () => App.init());
