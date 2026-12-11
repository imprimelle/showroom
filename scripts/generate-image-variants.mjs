#!/usr/bin/env node
/**
 * Batch — génère les variantes webp pour toutes les images du bucket `images`.
 *
 * Contexte : Supabase image transformations est indisponible (403 FeatureNotEnabled),
 * les originaux pèsent 300-675 Ko. Ce script produit des variantes redimensionnées
 * (160/400/600/900/1200 px) en webp dans le bucket `images-derived`.
 *
 * Idempotent : une variante déjà présente dans `images-derived` est sautée.
 *
 * Variables d'environnement :
 *   SUPABASE_URL              ex: https://xxx.supabase.co
 *   SUPABASE_SERVICE_ROLE_KEY clé service role (bypass RLS)
 *   BUCKET          (défaut: images)
 *   DERIVED_BUCKET  (défaut: images-derived)
 *   LIMIT           (optionnel) nombre max d'images à traiter
 *   CONCURRENCY     (défaut: 4)
 *
 * Usage : node scripts/generate-image-variants.mjs [--dry-run]
 */

import { createClient } from '@supabase/supabase-js';
import sharp from 'sharp';

const VARIANTS = [160, 400, 600, 900, 1200];
const BUCKET = process.env.BUCKET || 'images';
const DERIVED_BUCKET = process.env.DERIVED_BUCKET || 'images-derived';
const CONCURRENCY = Number(process.env.CONCURRENCY || 4);
const LIMIT = process.env.LIMIT ? Number(process.env.LIMIT) : Infinity;
const DRY_RUN = process.argv.includes('--dry-run');

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error('ERREUR: SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY sont requis.');
  process.exit(1);
}

const admin = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false } });

const stats = { scanned: 0, done: 0, skipped: 0, failed: 0, variantsCreated: 0, bytesIn: 0, bytesOut: 0 };
const failures = [];

/** Liste récursivement les fichiers d'un bucket (pagination incluse). */
async function listAll(bucket, prefix = '') {
  const out = [];
  let offset = 0;
  const pageSize = 1000;
  for (;;) {
    const { data, error } = await admin.storage.from(bucket).list(prefix, {
      limit: pageSize,
      offset,
      sortBy: { column: 'name', order: 'asc' },
    });
    if (error) throw new Error(`list ${bucket}/${prefix}: ${error.message}`);
    if (!data || data.length === 0) break;

    for (const item of data) {
      const full = prefix ? `${prefix}/${item.name}` : item.name;
      // Les dossiers ont metadata = null
      if (item.id === null || item.metadata === null) {
        out.push(...(await listAll(bucket, full)));
      } else {
        out.push({ path: full, size: item.metadata?.size ?? 0 });
      }
    }
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return out;
}

/** Garantit l'existence du bucket dérivé (public). */
async function ensureBucket() {
  const { data: buckets } = await admin.storage.listBuckets();
  const exists = buckets?.some((b) => b.name === DERIVED_BUCKET);
  if (!exists) {
    const { error } = await admin.storage.createBucket(DERIVED_BUCKET, { public: true });
    if (error && !/already exists/i.test(error.message)) {
      throw new Error(`createBucket ${DERIVED_BUCKET}: ${error.message}`);
    }
    console.log(`Bucket '${DERIVED_BUCKET}' créé (public).`);
  } else {
    console.log(`Bucket '${DERIVED_BUCKET}' présent.`);
  }
}

function derivedKey(srcPath, width) {
  const base = srcPath.replace(/\.[a-zA-Z0-9]+$/, '');
  return `${base}-${width}.webp`;
}

function isImage(path) {
  return /\.(jpe?g|png|webp|avif|tiff?)$/i.test(path);
}

async function processOne(src, existingKeys) {
  const variants = VARIANTS.map((w) => ({ w, key: derivedKey(src.path, w) }));
  const missing = variants.filter((v) => !existingKeys.has(v.key));

  if (missing.length === 0) {
    stats.skipped++;
    return;
  }

  const { data: blob, error } = await admin.storage.from(BUCKET).download(src.path);
  if (error || !blob) throw new Error(`download: ${error?.message ?? 'vide'}`);

  const input = Buffer.from(await blob.arrayBuffer());
  stats.bytesIn += input.length;

  const meta = await sharp(input).metadata();
  const srcWidth = meta.width ?? 0;

  for (const v of missing) {
    // Toutes les largeurs sont générées, y compris au-delà de la source : le front
    // construit l'URL de la variante sans connaître la dimension d'origine, donc
    // une variante manquante produirait un 404. sharp plafonne naturellement
    // l'upscale (l'image est agrandie sans gain de détail, poids minime).
    const buf = await sharp(input)
      .rotate()
      .resize({ width: v.w, withoutEnlargement: true })
      .webp({ quality: 80, effort: 4 })
      .toBuffer();

    if (DRY_RUN) {
      stats.variantsCreated++;
      stats.bytesOut += buf.length;
      continue;
    }

    const { error: upErr } = await admin.storage
      .from(DERIVED_BUCKET)
      .upload(v.key, buf, { contentType: 'image/webp', upsert: true });
    if (upErr) throw new Error(`upload ${v.key}: ${upErr.message}`);

    stats.variantsCreated++;
    stats.bytesOut += buf.length;
  }

  stats.done++;
}

async function main() {
  console.log(`Source: ${BUCKET} → dérivé: ${DERIVED_BUCKET}${DRY_RUN ? ' [DRY-RUN]' : ''}`);
  const all = (await listAll(BUCKET)).filter((f) => isImage(f.path)).slice(0, LIMIT);
  console.log(`${all.length} images à examiner.`);

  if (!DRY_RUN) await ensureBucket();

  // Index des variantes déjà présentes
  const existing = new Set();
  if (!DRY_RUN) {
    const derived = (await listAll(DERIVED_BUCKET)).map((f) => f.path);
    derived.forEach((p) => existing.add(p));
    console.log(`Variantes déjà présentes: ${existing.size}`);
  }

  const queue = [...all];
  const workers = Array.from({ length: CONCURRENCY }, async () => {
    while (queue.length) {
      const src = queue.shift();
      if (!src) break;
      stats.scanned++;
      try {
        await processOne(src, existing);
      } catch (e) {
        stats.failed++;
        failures.push({ path: src.path, error: e.message });
      }
      if (stats.scanned % 20 === 0) {
        process.stdout.write(
          `  ${stats.scanned}/${all.length} — ok=${stats.done} sautés=${stats.skipped} échecs=${stats.failed}\n`
        );
      }
    }
  });
  await Promise.all(workers);

  console.log('\n=== RAPPORT ===');
  console.log(`Images examinées      : ${stats.scanned}`);
  console.log(`Images traitées       : ${stats.done}`);
  console.log(`Ignorées (déjà faites): ${stats.skipped}`);
  console.log(`Échecs                : ${stats.failed}`);
  console.log(`Variantes créées      : ${stats.variantsCreated}`);
  console.log(`Poids entrée          : ${(stats.bytesIn / 1048576).toFixed(1)} Mo`);
  console.log(`Poids variantes       : ${(stats.bytesOut / 1048576).toFixed(1)} Mo`);
  if (failures.length) {
    console.log('\nÉchecs détaillés:');
    failures.slice(0, 20).forEach((f) => console.log(`  ${f.path}: ${f.error}`));
  }
}

main().catch((e) => {
  console.error('ERREUR FATALE:', e.message);
  process.exit(1);
});
