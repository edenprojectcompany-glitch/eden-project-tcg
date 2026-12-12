/*
 * Extrait le catalogue de index.html (const products = [...]) vers lib/catalogue-seo.json
 * et régénère sitemap.xml avec une page par produit.
 * À relancer après tout ajout/retrait de produit :   node scripts/catalogue-seo.js
 * (prix et stocks ne sont PAS figés ici : la page produit les lit en direct dans l'admin)
 */
const fs = require('fs');
const path = require('path');
const R = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(R, 'index.html'), 'utf8');
const debut = html.indexOf('const products = [');
const fin = html.indexOf('\n  ];', debut);
if (debut < 0 || fin < 0) throw new Error('Catalogue introuvable dans index.html');
const products = Function('return ' + html.slice(debut + 'const products = '.length, fin + 4))();

const IMG_BASE = 'https://raw.githubusercontent.com/edenprojectcompany-glitch/catalogue-pokemon/main/img/';
const sansAccents = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const slugifier = s => sansAccents(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const liste = products.map(p => {
  const m = /^([A-Z]{1,3}\d+[a-zA-Z]?)\s+—\s+(.+)$/.exec(p.name);
  const code = m ? m[1] : null;
  const coffret = /coffret/i.test(p.name);
  const slug = (coffret ? 'coffret-pokemon-' + slugifier(p.name.replace(/^coffret\s*/i, '')) : 'display-pokemon-' + slugifier(p.name))
    + (p.lang === 'cn' && !/cn/i.test(p.name) ? '-chinois' : p.lang === 'jp' ? '-japonais' : '');
  return {
    id: p.id, slug, nom: p.name, code, serie: m ? m[2] : p.name, sous: p.sub || '', desc: p.desc || '',
    langue: p.lang, badge: p.rare || '', image: /^(\/|https?:)/.test(p.img || '') ? p.img : IMG_BASE + p.img,
    prix: p.tiers && p.tiers[0] && p.tiers[0].p != null ? p.tiers[0].p : p.price, stock: p.stock ?? null,
  };
});
fs.writeFileSync(path.join(R, 'lib', 'catalogue-seo.json'), JSON.stringify(liste, null, 1));

const jour = new Date().toISOString().slice(0, 10);
const urls = ['https://www.edenprojecttcg.com/', ...liste.filter(p => p.prix != null).map(p => 'https://www.edenprojecttcg.com/' + p.slug)];
fs.writeFileSync(path.join(R, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u, i) => `  <url><loc>${u}</loc><lastmod>${jour}</lastmod><priority>${i ? '0.8' : '1.0'}</priority></url>`).join('\n')}
</urlset>
`);
console.log(liste.length, 'produits,', urls.length - 1, 'pages dans le sitemap');
liste.forEach(p => console.log(' ', p.id, p.slug));
