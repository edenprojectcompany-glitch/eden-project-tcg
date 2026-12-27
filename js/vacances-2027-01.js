/* Eden Project TCG : bandeau et popup « vacances », disparaissent tout seuls le jour de la reprise.
   Prochaines vacances : changer REPRISE ET renommer le fichier (js/ est en cache 1 an), puis
   mettre à jour la balise <script> dans index.html et api/produit.js. */
(function () {
  'use strict';
  const REPRISE = new Date('2027-01-07T00:00:00+01:00'); // reprise des envois, heure de Paris
  if (Date.now() >= REPRISE.getTime()) return;

  const T = {
    fr: {
      bandeau: '🎄 Nous sommes en vacances : les envois reprennent le <b>7 janvier</b>. Les commandes restent ouvertes.',
      titre: 'Nous sommes en vacances', date: 'Reprise des envois le <b>7 janvier</b>',
      texte: 'Vous pouvez toujours commander sur le site : votre colis partira <b>à partir du 7 janvier</b>.',
      fin: 'Belles fêtes de fin d’année !', ok: 'J’ai compris', fermer: 'Fermer',
      panier: 'Vacances : votre commande partira <b>à partir du 7 janvier</b>.' },
    en: {
      bandeau: '🎄 We are on holiday: shipping resumes on <b>7 January</b>. You can still order.',
      titre: 'We are on holiday', date: 'Shipping resumes on <b>7 January</b>',
      texte: 'You can still order on the site: your parcel will ship <b>from 7 January</b>.',
      fin: 'Happy holidays!', ok: 'Got it', fermer: 'Close',
      panier: 'Holidays: your order will ship <b>from 7 January</b>.' }
  };
  const t = () => T[window._lang] || T.fr;

  const css = document.createElement('style');
  css.textContent = `
  .vac-bandeau{margin:0;padding:9px 16px;text-align:center;font:500 13.5px/1.4 Manrope,system-ui,sans-serif;background:#1d1830;color:#f4f4f6;border-bottom:1px solid rgba(201,168,255,.35)}
  .vac-bandeau b,.vac-panier b{color:#ffd97f}
  .vac-fixe .vac-bandeau{position:fixed;top:0;left:0;right:0;z-index:51}
  .vac-fixe body{padding-top:var(--vac-h,0px)}
  .vac-fixe body>nav{top:var(--vac-h,0px)}
  .vac-fixe .mobile-menu{top:calc(69px + var(--vac-h,0px))}
  .vac-panier{margin:0 0 12px;padding:10px 12px;border-radius:10px;text-align:center;font-size:13px;line-height:1.45;background:rgba(255,217,127,.1);border:1px solid rgba(255,217,127,.3);color:#f4f4f6}
  .vac-popup{margin:auto;width:min(450px,calc(100vw - 32px));max-height:calc(100dvh - 32px);overflow:auto;padding:36px 28px 30px;text-align:center;border:1px solid rgba(201,168,255,.4);border-radius:22px;background:#15131f;color:#f4f4f6;font:400 15px/1.6 Manrope,system-ui,sans-serif;box-shadow:0 30px 90px rgba(0,0,0,.6);animation:vac-entree .3s ease-out}
  .vac-popup::backdrop{background:rgba(4,4,8,.8)}
  .vac-popup .vac-sapin{font-size:46px;line-height:1;margin:0 0 14px}
  .vac-popup h2{font:500 28px/1.2 Fraunces,serif;margin:0 0 8px}
  .vac-popup p{margin:0 0 14px}.vac-popup .vac-date{font-size:17px}.vac-popup .vac-date b{color:#ffd97f}
  .vac-popup .vac-ok{margin-top:6px;padding:14px 34px;border:0;border-radius:100px;background:#f4f4f6;color:#0a0a0c;font:600 15px Manrope,system-ui,sans-serif;cursor:pointer}
  .vac-popup .vac-x{position:absolute;top:8px;right:8px;width:44px;height:44px;border:0;border-radius:50%;background:none;color:#c3cbdc;font-size:26px;line-height:1;cursor:pointer}
  .vac-popup .vac-x:hover{background:rgba(255,255,255,.08)}
  .vac-popup button:focus-visible{outline:2px solid #7fd9ff;outline-offset:2px}
  html:has(.vac-popup[open]){overflow:hidden}
  @keyframes vac-entree{from{opacity:0;transform:translateY(14px)}}
  @media(prefers-reduced-motion:reduce){.vac-popup{animation:none}}`;
  document.head.appendChild(css);

  // Pendant les congés, les promesses « expédié sous 24 h » affichées près de l'achat donnent la vraie date.
  function corrigerDelais() {
    document.querySelectorAll('.ship-track span,[data-i18n="checkout.trust.auth"],[data-i18n="confirm.p"],.dispo.ok').forEach((el) => {
      el.childNodes.forEach((n) => {
        if (n.nodeType !== 3) return;
        const v = n.nodeValue
          .replace(/sous 24 ?h ouvrées/, 'à partir du 7 janvier')
          .replace('Expédition 24h', 'Expédition dès le 7 janvier')
          .replace('within 24 working hours', 'from 7 January')
          .replace('24h dispatch', 'Dispatch from 7 January');
        if (v !== n.nodeValue) n.nodeValue = v;
      });
    });
  }

  let bandeau;
  const notes = [];
  function ecrire() {
    bandeau.innerHTML = t().bandeau;
    notes.forEach((n) => { n.innerHTML = t().panier; });
    corrigerDelais();
    mesurer();
  }
  function mesurer() {
    document.documentElement.style.setProperty('--vac-h', bandeau.offsetHeight + 'px');
  }

  function poser() {
    bandeau = document.createElement('p');
    bandeau.className = 'vac-bandeau';
    bandeau.setAttribute('role', 'status');
    document.body.insertBefore(bandeau, document.body.firstChild);
    // la boutique a un menu fixe en haut : le bandeau se fixe au-dessus et décale le reste
    const nav = document.querySelector('body > nav');
    if (nav && getComputedStyle(nav).position === 'fixed') document.documentElement.classList.add('vac-fixe');
    // rappel juste avant de commander (panier) et avant de payer (caisse)
    ['goCheckout', 'payBtn'].forEach((id) => {
      const b = document.getElementById(id);
      if (!b) return;
      const n = document.createElement('p');
      n.className = 'vac-panier';
      if (id === 'payBtn') n.style.marginTop = '14px';
      b.parentNode.insertBefore(n, b);
      notes.push(n);
    });
    ecrire();
    addEventListener('resize', mesurer);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(mesurer);
    document.addEventListener('click', (e) => { if (e.target.closest('.lt-btn')) setTimeout(ecrire, 0); });
    ouvrirPopup();
  }

  // une seule fois par visite, jamais au retour d'un paiement ou d'un lien reçu par e-mail
  function ouvrirPopup() {
    if (/payment|paypal|payer|token|reset|verif|delete|confirm/i.test(location.search)) return;
    const CLE = 'edn_vacances_vu';
    try { if (sessionStorage.getItem(CLE)) return; } catch (e) { /* stockage bloqué : on affiche */ }
    const d = document.createElement('dialog');
    if (typeof d.showModal !== 'function') return; // vieux navigateur : le bandeau suffit
    d.className = 'vac-popup';
    d.setAttribute('aria-labelledby', 'vac-titre');
    d.innerHTML = `<button type="button" class="vac-x" aria-label="${t().fermer}">×</button>
      <p class="vac-sapin" aria-hidden="true">🎄</p>
      <h2 id="vac-titre">${t().titre}</h2>
      <p class="vac-date">${t().date}</p>
      <p>${t().texte}</p><p>${t().fin}</p>
      <button type="button" class="vac-ok" autofocus>${t().ok}</button>`;
    const retenir = () => { try { sessionStorage.setItem(CLE, '1'); } catch (e) { /* rien */ } };
    d.addEventListener('click', (e) => {
      const r = d.getBoundingClientRect();
      const dehors = e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom);
      if (!dehors && !e.target.closest('button')) return;
      retenir(); d.close();
    });
    d.addEventListener('cancel', retenir);
    d.addEventListener('close', () => { retenir(); d.remove(); });
    document.body.appendChild(d);
    d.showModal();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', poser); else poser();
})();
