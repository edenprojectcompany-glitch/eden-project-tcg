// api/create-payment.js — Stripe Checkout Session avec validation prix serveur
// Env requis : STRIPE_SECRET_KEY, SITE_URL, KV_REST_API_URL, KV_REST_API_TOKEN

const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const jwt = require('jsonwebtoken');
const { PROMO_CODES, PRIZE_CODES, FIRST_ORDER_CODES, WHEEL_ONLY_CODES, effectiveDiscountPct, getServerPrice, computeLangPools, CASE_CATALOG, getCasePrice } = require('../lib/prices');
const { wonCodeValid } = require('../lib/gift');

const CORS_ORIGIN = process.env.SITE_URL || 'https://edenprojecttcg.com';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const IMG_BASE = 'https://raw.githubusercontent.com/edenprojectcompany-glitch/catalogue-pokemon/main/img/';

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', CORS_ORIGIN);
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method not allowed' });

  try {
    const { items, shippingCost, promoCode, customerEmail, successUrl, cancelUrl, mondialRelayPoint, shippingMode, colissimoAddress, chronoPoint, domtomCountry } = req.body || {};
    if (!items?.length) return res.status(400).json({ error: 'Panier vide' });
    if (items.length > 50) return res.status(400).json({ error: 'Trop d\'articles' });

    const code = (promoCode || '').toUpperCase();
    const promoCodePct = PROMO_CODES[code] || 0;
    const isShipFree = code === 'SHIP0';
    const isPrizeCode = PRIZE_CODES.has(code);
    const wheelCodeConfig = WHEEL_ONLY_CODES[code];

    // ── Auth JWT obligatoire pour tout achat ──
    const authHeader = (req.headers.authorization || '').replace('Bearer ', '');
    if (!authHeader) {
      return res.status(401).json({ error: 'Connexion requise pour passer commande' });
    }
    let decoded;
    try { decoded = jwt.verify(authHeader, process.env.JWT_SECRET); } catch {
      return res.status(401).json({ error: 'Session expirée — reconnectez-vous' });
    }
    const verifiedUserEmail = decoded.email;

    // 1 seul appel KV — inclut flash sale prices + user + shipping config
    let adminPrices = {};
    let verifiedUser = null;
    let shippingCfg = { relay: 4.90, colissimo: 7.90, express: 14.90, outremer: 20.00, freeForAll: false };
    let adminStocks = {};
    let kvFailed = false;
    try {
      const { kv } = require('@vercel/kv');
      const [prices, stocks, flashsale, userFromKv, shippingFromKv] = await Promise.all([
        kv.get('admin:prices'),
        kv.get('admin:stocks'),
        kv.get('admin:flashsale'),
        kv.get(`user:${verifiedUserEmail}`),
        kv.get('admin:shipping'),
      ]);
      adminStocks = stocks || {};
      if (shippingFromKv) shippingCfg = shippingFromKv;
      verifiedUser = userFromKv || null;
      // Vérification tokenVersion : rejeter les sessions révoquées (ex: après reset mot de passe)
      if (verifiedUser && verifiedUser.tokenVersion != null && decoded.tokenVersion !== verifiedUser.tokenVersion) {
        return res.status(401).json({ error: 'Session révoquée — reconnectez-vous' });
      }
      adminPrices = prices || {};
      // Appliquer les prix flash actifs (priorité sur admin:prices)
      if (flashsale) {
        const now = Date.now();
        for (const [id, fs] of Object.entries(flashsale)) {
          if (fs.active && fs.salePrice != null && (!fs.endTime || fs.endTime > now)) {
            adminPrices[id] = +parseFloat(fs.salePrice).toFixed(2);
          }
        }
      }
    } catch (e) {
      kvFailed = true;
      console.error('[create-payment] KV load failed:', e.message);
    }

    // Validation livraison côté serveur : le tarif doit correspondre EXACTEMENT au mode choisi
    // (tarifs admin:shipping, sinon tarifs par défaut). Corrige le 05/12/2026 : le Relais Europe (10 €)
    // était refusé, et un tarif moins cher que le mode choisi était accepté.
    const SHIP_DEFAULTS = { shop2shop: 4.90, relais13: 7.90, europe: 10.00, outremer: 20.00 };
    const mode = Object.prototype.hasOwnProperty.call(SHIP_DEFAULTS, shippingMode) ? shippingMode : 'shop2shop';
    const parsedShip = +(parseFloat(shippingCost || 0).toFixed(2));
    const isFreeForAll = !!shippingCfg.freeForAll;
    const legacy = { shop2shop: shippingCfg.relay, relais13: shippingCfg.colissimo };
    let expectedShip = +(shippingCfg[mode] ?? legacy[mode] ?? SHIP_DEFAULTS[mode]);
    // Livraison offerte (option admin « offerte pour tous » ou code SHIP0) : Relais Éco uniquement, comme sur le site
    if (mode === 'shop2shop' && (isFreeForAll || isShipFree)) expectedShip = 0;
    if (Math.abs(parsedShip - expectedShip) >= 0.01) {
      return res.status(400).json({ error: 'Frais de livraison invalides — rechargez la page et réessayez' });
    }
    const ship = expectedShip;

    // ── Code première commande (WELCOME5) ──
    if (FIRST_ORDER_CODES.has(code)) {
      if (kvFailed) {
        return res.status(503).json({ error: 'Service temporairement indisponible, réessayez dans quelques secondes' });
      }
      const existingOrders = Array.isArray(verifiedUser?.orders) ? verifiedUser.orders.length : 0;
      if (existingOrders > 0) {
        return res.status(403).json({ error: `Le code ${code} est réservé à votre première commande` });
      }
      // Email doit être vérifié (emailVerified undefined = ancien compte, toujours autorisé)
      if (verifiedUser && verifiedUser.emailVerified === false) {
        return res.status(403).json({ error: 'Confirmez votre adresse email pour utiliser ce code. Vérifiez votre boîte mail.' });
      }
    }

    // Palier groupé par langue : les produits CN s'additionnent entre eux, JP entre eux
    const langPools = computeLangPools(items.map(i => ({ id: i.id, qty: parseInt(i.qty) || 0 })));

    // Passe 1 : calcul du sous-total brut (avant remise) pour déterminer l'auto-promo
    let rawSubtotal = 0;
    const rawItems = [];
    for (const item of items) {
      const qty = parseInt(item.qty);
      if (item.id == null || !qty || qty < 1 || qty > 1000) continue;

      // Cases : prix forfaitaire (prix/unité × qty + surcharge logistique), override admin possible
      if (item.isCaseItem) {
        const caseInfo = CASE_CATALOG.find(c => c.id === item.id);
        if (!caseInfo || qty % caseInfo.qty !== 0) continue;
        const nbCases = qty / caseInfo.qty;
        if (nbCases < 1 || nbCases > 50) continue;
        const casePrice = getCasePrice(item.id, adminPrices);
        if (casePrice === null) continue;
        // Vérification stock côté serveur (stock exprimé en nombre de cases)
        const availableCaseStock = adminStocks['case_' + item.id];
        if (availableCaseStock != null && availableCaseStock > 0 && nbCases > availableCaseStock) {
          return res.status(400).json({ error: `Stock insuffisant pour ${item.name || 'article'} — ${availableCaseStock} case${availableCaseStock > 1 ? 's' : ''} disponible${availableCaseStock > 1 ? 's' : ''}` });
        }
        if (availableCaseStock != null && availableCaseStock === 0) {
          return res.status(400).json({ error: `${item.name || 'Article'} n'est plus en stock` });
        }
        rawSubtotal += casePrice * nbCases;
        rawItems.push({ item, qty: nbCases, serverPrice: casePrice, stockQty: qty });
        continue;
      }

      const { PRODUCT_LANG, DEFAULT_STOCKS } = require('../lib/prices');
      const lang = PRODUCT_LANG[item.id];
      const pooledQty = lang && langPools[lang] ? langPools[lang] : qty;
      const serverPrice = getServerPrice(item.id, qty, adminPrices, pooledQty);
      if (serverPrice === null) continue;
      // Vérification stock côté serveur
      const stockKey = String(item.id);
      const availableStock = adminStocks[stockKey] ?? DEFAULT_STOCKS[item.id];
      // Mystery Box (id 0) : fermée par défaut, vente possible uniquement si explicitement activée en admin
      if (item.id === 0 && !(availableStock > 0)) {
        return res.status(400).json({ error: `${item.name || 'Mystery Box'} n'est plus en stock` });
      }
      if (availableStock != null && availableStock > 0 && qty > availableStock) {
        return res.status(400).json({ error: `Stock insuffisant pour ${item.name || 'article'} — ${availableStock} disponible${availableStock > 1 ? 's' : ''}` });
      }
      if (availableStock != null && availableStock === 0) {
        return res.status(400).json({ error: `${item.name || 'Article'} n'est plus en stock` });
      }
      rawSubtotal += serverPrice * qty;
      rawItems.push({ item, qty, serverPrice, pooledQty });
    }
    if (!rawItems.length) return res.status(400).json({ error: 'Aucun article valide' });

    // Validation code roue : vérifier wonCodes dans KV
    let wonCodeIndex = -1;
    if (wheelCodeConfig) {
      if (!verifiedUser) return res.status(401).json({ error: 'Utilisateur introuvable' });
      const wonCodes = verifiedUser.wonCodes || [];
      const now = Date.now();
      wonCodeIndex = wonCodes.findIndex(w =>
        w.code === code && !w.used && wonCodeValid(w, now) &&
        (!w.reserved || now - new Date(w.reservedAt || 0).getTime() > 2 * 60 * 60 * 1000)
      );
      if (wonCodeIndex === -1) {
        const expired = wonCodes.some(w => w.code === code && !w.used && !wonCodeValid(w, now));
        return res.status(403).json({ error: expired ? `Code ${code} expiré (valable 30 jours après le gain)` : `Code ${code} invalide — gagné via le booster cadeau uniquement et utilisable une seule fois` });
      }
      if (wheelCodeConfig.minAmount > 0 && rawSubtotal < wheelCodeConfig.minAmount) {
        return res.status(400).json({ error: `Code ${code} utilisable à partir de ${wheelCodeConfig.minAmount}€ d'achat` });
      }
    }

    // Remise effective : uniquement via code promo explicite — aucune remise automatique
    // Plafond (-5 % max 15 €) ou remise fixe (-10 €) convertis en pourcentage appliqué à chaque article
    const discountPct = effectiveDiscountPct(code, promoCodePct, rawSubtotal);

    // Réserver le code roue avant de créer la session (anti double-usage)
    if (wheelCodeConfig && wonCodeIndex !== -1 && verifiedUserEmail) {
      if (kvFailed) {
        return res.status(503).json({ error: 'Service temporairement indisponible, réessayez dans quelques secondes' });
      }
      try {
        const { kv } = require('@vercel/kv');
        const freshUser = await kv.get(`user:${verifiedUserEmail}`);
        if (freshUser && freshUser.wonCodes && freshUser.wonCodes[wonCodeIndex]) {
          freshUser.wonCodes[wonCodeIndex].reserved = true;
          freshUser.wonCodes[wonCodeIndex].reservedAt = new Date().toISOString();
          await kv.set(`user:${verifiedUserEmail}`, freshUser);
        }
      } catch (e) {
        console.error('[create-payment] wheel reservation failed:', e.message);
      }
    }

    // Passe 2 : construction des line items avec remise effective
    const lineItems = [];
    const itemsSummary = [];
    for (const { item, qty, serverPrice } of rawItems) {
      const finalPrice = Math.round(serverPrice * (1 - discountPct / 100) * 100);
      const productData = {
        name: String(item.name || '').slice(0, 255),
        description: String(item.sub || '').slice(0, 255),
      };
      if (item.img) {
        const img = String(item.img);
        productData.images = [/^https?:\/\//.test(img) ? img : img.startsWith('/') ? `https://www.edenprojecttcg.com${img}` : `${IMG_BASE}${img}`];
      }
      lineItems.push({
        price_data: { currency: 'eur', product_data: productData, unit_amount: finalPrice },
        quantity: qty,
      });
      itemsSummary.push({ n: String(item.name || '').slice(0, 40), q: qty, p: +(serverPrice * (1 - discountPct / 100)).toFixed(2) });
    }
    if (!lineItems.length) return res.status(400).json({ error: 'Aucun article valide' });

    if (ship > 0) {
      lineItems.push({
        price_data: {
          currency: 'eur',
          product_data: { name: 'Livraison' },
          unit_amount: Math.round(ship * 100),
        },
        quantity: 1,
      });
    }

    const session = await stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      line_items: lineItems,
      mode: 'payment',
      customer_email: verifiedUserEmail,
      success_url: successUrl || `${CORS_ORIGIN}?payment=success`,
      cancel_url: cancelUrl || `${CORS_ORIGIN}?payment=cancel`,
      metadata: {
        promoCode: code,
        prizeCode: isPrizeCode ? code : '',
        discountPct: String(discountPct),
        source: 'eden-project-tcg',
        items_json: JSON.stringify(itemsSummary.slice(0, 8).map(i => ({ n: i.n.slice(0, 20), q: i.q, p: i.p }))).slice(0, 490),
        items_ids: JSON.stringify(rawItems.slice(0, 12).map(i => ({ id: i.item.id, q: i.stockQty ?? i.qty }))).slice(0, 490),
        userEmail: verifiedUserEmail || '',
        shippingMode:   mode,
        mrPoint:        mondialRelayPoint ? JSON.stringify(mondialRelayPoint).slice(0, 490) : '',
        coAddr:         colissimoAddress  ? JSON.stringify(colissimoAddress).slice(0, 490)  : '',
        chronoPoint:    chronoPoint       ? JSON.stringify(chronoPoint).slice(0, 490)       : '',
        domtomCountry:  String(domtomCountry || '').slice(0, 5),
      },
      // Adresse collectée directement sur le site (formulaire Colissimo) — pas besoin de Stripe
      // shipping_address_collection supprimé pour éviter la double saisie
      locale: 'fr',
    });

    return res.status(200).json({ url: session.url, sessionId: session.id });
  } catch (err) {
    console.error('Stripe error:', err.message);
    return res.status(500).json({ error: 'Erreur lors de la création du paiement' });
  }
};
