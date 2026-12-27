// api/produit.js — Page produit lisible par Google : /display-pokemon-m2-mega-inferno-x-japonais
// Le catalogue (noms, photos, textes) vient de lib/catalogue-seo.json (régénéré par scripts/catalogue-seo.js),
// le prix et le stock sont lus EN DIRECT dans l'admin (Vercel KV), comme sur la boutique.
const CATALOGUE = require('../lib/catalogue-seo.json');
const SITE = 'https://www.edenprojecttcg.com';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const euros = n => Number(n).toLocaleString('fr-FR', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 }) + ' €';
const LANGUE = { jp: 'japonais', cn: 'chinois', fr: 'français' };

async function donneesAdmin() {
  try {
    const { kv } = require('@vercel/kv');
    const [prices, stocks, flashsale] = await Promise.all([kv.get('admin:prices'), kv.get('admin:stocks'), kv.get('admin:flashsale')]);
    return { prices: prices || {}, stocks: stocks || {}, flashsale: flashsale || {} };
  } catch { return { prices: {}, stocks: {}, flashsale: {} }; }
}

function etat(p, a) {
  let prix = a.prices[p.id] != null ? a.prices[p.id] : p.prix;
  const fs = a.flashsale[p.id];
  if (fs && fs.active && (!fs.endTime || fs.endTime > Date.now()) && fs.salePrice != null) prix = fs.salePrice;
  const stock = a.stocks[p.id] != null ? a.stocks[p.id] : p.stock;
  return { prix, dispo: prix != null && !(stock != null && stock <= 0), stock };
}

function texte(p) {
  const l = LANGUE[p.langue] || '';
  const nom = p.code ? `${p.code} ${p.serie}` : p.nom;
  const type = /coffret/i.test(p.nom) ? 'Coffret' : 'Display';
  return {
    titre: `${type} Pokémon ${nom}${l ? ' ' + l : ''} scellé`,
    intro: `${type} Pokémon ${nom} en édition ${l || 'originale'}, scellé d'origine. ${p.sous ? p.sous + '. ' : ''}`
      + `Chaque produit est vérifié avant l'envoi et expédié depuis Brest, en point relais ou à domicile partout en France.`,
  };
}

function page(p, e, autres) {
  const t = texte(p);
  const url = `${SITE}/${p.slug}`;
  const titreSeo = `${t.titre}${e.prix != null ? ' – ' + euros(e.prix) : ''} | Eden Project TCG`;
  const descSeo = `${t.titre} : ${p.desc || p.sous}`.slice(0, 155);
  const ld = {
    '@context': 'https://schema.org', '@type': 'Product', name: t.titre, description: p.desc || t.intro,
    image: [p.image.startsWith('/') ? SITE + p.image : p.image], sku: 'eden-' + p.id, brand: { '@type': 'Brand', name: 'Pokémon' },
    ...(p.code ? { mpn: p.code } : {}), url,
    ...(e.prix != null ? { offers: { '@type': 'Offer', url, priceCurrency: 'EUR', price: Number(e.prix).toFixed(2),
      availability: e.dispo ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition', seller: { '@type': 'Organization', name: 'Eden Project TCG' } } } : {}),
  };
  const fil = { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
    { '@type': 'ListItem', position: 1, name: 'Boutique', item: SITE + '/' },
    { '@type': 'ListItem', position: 2, name: t.titre, item: url }] };
  const img = p.image.startsWith('/') ? p.image : p.image;
  return `<!DOCTYPE html>
<html lang="fr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(titreSeo)}</title>
<meta name="description" content="${esc(descSeo)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="product">
<meta property="og:site_name" content="Eden Project TCG">
<meta property="og:title" content="${esc(titreSeo)}">
<meta property="og:description" content="${esc(descSeo)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${esc(p.image.startsWith('/') ? SITE + p.image : p.image)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#0a0a0c">
<link rel="icon" href="/favicon.ico" sizes="48x48">
<link rel="icon" href="/image/brand/eden-icon-192.png" type="image/png" sizes="192x192">
<link rel="apple-touch-icon" href="/image/brand/eden-icon-180.png">
<link href="/fonts/fonts.css" rel="stylesheet">
<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>
<script type="application/ld+json">${JSON.stringify(fil).replace(/</g, '\\u003c')}</script>
<style>
  :root{--bg:#0a0a0c;--carte:#14141a;--trait:rgba(255,255,255,.09);--txt:#ecebf2;--muted:#9a99a8;--grad:linear-gradient(90deg,#7fd9ff,#c9a8ff,#ffb3e6,#a8ffd4)}
  *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--txt);font:400 16px/1.6 Manrope,system-ui,sans-serif}
  a{color:inherit}header{display:flex;align-items:center;gap:1rem;justify-content:space-between;padding:1rem clamp(1rem,4vw,3rem);border-bottom:1px solid var(--trait)}
  .marque{font:600 1.3rem Fraunces,serif;text-decoration:none}.marque b{background:var(--grad);-webkit-background-clip:text;background-clip:text;color:transparent}
  header nav a{margin-left:1.2rem;text-decoration:none;color:var(--muted)}header nav a:hover{color:var(--txt)}
  main{max-width:1100px;margin:0 auto;padding:2rem clamp(1rem,4vw,3rem) 4rem}.fil{font-size:.88rem;color:var(--muted);margin-bottom:1.5rem}
  .haut{display:grid;grid-template-columns:1fr 1fr;gap:clamp(1.5rem,5vw,4rem);align-items:start}
  .visuel{background:radial-gradient(circle at 50% 40%,#23233a,#101016);border:1px solid var(--trait);border-radius:20px;padding:2rem;display:grid;place-items:center}
  .visuel img{max-width:100%;max-height:440px;object-fit:contain}
  .badge{display:inline-block;font-size:.75rem;letter-spacing:.08em;text-transform:uppercase;border:1px solid var(--trait);border-radius:999px;padding:.25rem .7rem;color:var(--muted)}
  h1{font:500 clamp(1.8rem,4vw,2.7rem)/1.15 Fraunces,serif;margin:.8rem 0}
  .prix{font:600 2.2rem Fraunces,serif;margin:1rem 0 .3rem}.dispo{font-weight:600}.dispo.ok{color:#8ff0b8}.dispo.ko{color:#ffb3a8}
  .btn{display:inline-block;margin-top:1.4rem;padding:.95rem 1.8rem;border-radius:999px;background:var(--grad);color:#0a0a0c;font-weight:700;text-decoration:none}
  ul.infos{list-style:none;padding:0;margin:1.5rem 0 0}ul.infos li{padding:.5rem 0;border-bottom:1px solid var(--trait);color:var(--muted)}
  h2{font:500 1.5rem Fraunces,serif;margin:3rem 0 .8rem}.autres{display:flex;flex-wrap:wrap;gap:.6rem}
  .autres a{padding:.5rem 1rem;border:1px solid var(--trait);border-radius:999px;text-decoration:none;font-size:.92rem;background:var(--carte)}
  footer{border-top:1px solid var(--trait);padding:2rem clamp(1rem,4vw,3rem);color:var(--muted);font-size:.9rem;text-align:center}
  @media(max-width:780px){.haut{grid-template-columns:1fr}header nav{display:none}}
</style>
</head>
<body>
<header><a class="marque" href="/">Eden Project <b>TCG</b></a><nav><a href="/">Boutique</a><a href="/?produit=${p.id}">Ce produit sur la boutique</a></nav></header>
<main>
  <p class="fil"><a href="/">Boutique</a> › ${esc(t.titre)}</p>
  <div class="haut">
    <div class="visuel"><img src="${esc(img)}" alt="${esc(t.titre)}" width="440" height="440"></div>
    <div>
      ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
      <h1>${esc(t.titre)}</h1>
      <p>${esc(t.intro)}</p>
      ${e.prix != null ? `<p class="prix">${euros(e.prix)}</p>` : '<p class="prix">Prix sur demande</p>'}
      <p class="dispo ${e.dispo ? 'ok' : 'ko'}">${e.dispo ? 'En stock, expédié sous 24 h ouvrées' : 'Épuisé pour le moment, bientôt de retour'}</p>
      <a class="btn" href="/?produit=${p.id}">${e.dispo ? 'Acheter sur la boutique' : 'Voir sur la boutique'}</a>
      <ul class="infos">
        <li>Produit scellé d'origine, édition ${esc(LANGUE[p.langue] || 'originale')}</li>
        <li>Expédition depuis Brest · point relais dès 4,90 €</li>
        <li>Paiement sécurisé par carte bancaire (Stripe)</li>
      </ul>
    </div>
  </div>
  ${p.desc ? `<h2>Le produit</h2><p>${esc(p.desc)}</p>` : ''}
  <h2>Autres displays ${esc(LANGUE[p.langue] || '')}</h2>
  <p class="autres">${autres.map(o => `<a href="/${o.slug}">${esc(o.code ? o.code + ' ' + o.serie : o.nom)}</a>`).join('')}</p>
</main>
<footer>Eden Project TCG · Displays Pokémon japonais et chinois scellés · Brest, France · <a href="/">Retour à la boutique</a></footer>
<script src="/js/vacances-2027-01.js"></script>
</body>
</html>`;
}

module.exports = async (req, res) => {
  const slug = String((req.query && req.query.slug) || new URL(req.url, 'http://x').searchParams.get('slug') || '').toLowerCase();
  const p = CATALOGUE.find(x => x.slug === slug);
  if (!p) { res.statusCode = 302; res.setHeader('Location', '/'); return res.end(); }
  const a = await donneesAdmin();
  const e = etat(p, a);
  const autres = CATALOGUE.filter(x => x.id !== p.id && x.langue === p.langue && x.prix != null).slice(0, 12);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  res.end(page(p, e, autres));
};
