# Plan d'exécution — Table connectée (assistant vocal) — `showroom` — **v2 (connexion par QR)**

> **Date** : 28/11/2026 · **Révision** : v2 — modèle « QR = identité de la table », compte membre créé **après** le scan via Google OAuth.
> **Périmètre** : connecter une table physique à un client le plus simplement possible (un scan), puis la faire converser et la piloter.
> **Principe directeur** : **la table est sa propre identité.** Un QR unique (id + jeton de claim) suffit à la connecter. **Possession physique = autorisation.** Le compte membre n'est **pas** un prérequis : il se crée après le scan, via Google.

---

## 0. Pourquoi on révise (ce qui change)

| | Ancien modèle (v1) | Nouveau modèle (v2) |
|---|---|---|
| Accès à l'assistant | Connexion espace membre **OTP téléphone via WhatsApp** | **Scan du QR de la table** → session table |
| Compte membre | Obligatoire avant usage | **Créé après le scan**, via **Google OAuth** (existant) |
| Bloqueur n°1 | Bridge WhatsApp (émettre vers un numéro arbitraire) | **Supprimé** du chemin critique |
| Friction client | Numéro → code → saisie | **Un scan**, puis Google en option |

**Conséquence** : l'espace membre subsiste (Google OAuth déjà codé dans `src/lib/member/oauth.ts`), mais il n'est **plus la porte d'entrée** de l'assistant. Le QR ouvre l'accès immédiat ; Google arrive **ensuite** pour persister l'identité (retrouver la table partout, historique, affiliation).

---

## 1. État des lieux (vérifié dans le code le 28/11/2026 + relecture du profil `default`)

### Déjà codé et commité (réutilisable)
| Brique | Fichiers | Statut |
|---|---|---|
| Assistant V1 (ElevenLabs + DeepSeek + 6 outils) | `src/lib/assistant/*`, `src/app/api/member/assistant/*`, `src/components/assistant/TableVoiceAssistant.tsx` | ✅ à **ré-auth** (Phase 1) |
| Tables connectées (`showroom_tables`) | `src/app/api/member/tables/route.ts`, `scripts/migration-tables.sql` | ✅ à **étendre** (colonnes claim) |
| **Google OAuth** (Authorization Code + upsert membre) | `src/lib/member/oauth.ts`, `src/app/api/member/oauth/google/{route,callback}/route.ts` | ✅ **réutilisé tel quel** pour D2 |
| Espace membre OTP (démoté en option) | `src/lib/member/*`, `src/app/compte/*`, `scripts/migration-members.sql` | ✅ conservé, hors chemin critique |
| Middleware | `src/middleware.ts` | ✅ à **étendre** (`/t/*`) |

### Corrections factuelles (relecture du profil `default`) — à intégrer
1. **Bug fail-open OTP** (`src/app/api/member/request-otp/route.ts`) : ignore le retour de `sendOtp()` → répond `{ok:true}` même si rien n'est parti. À corriger (l'OTP reste un repli téléphone).
2. **Env vars incomplètes** : le code utilise 16 `process.env` distincts. Manquent dans le compose : `ADMIN_JWT_SECRET`, `FEDAPAY_API_KEY/BASE/ENV`, `DEEPSEEK_API_KEY`, `ELEVENLABS_API_KEY`, `MEMBER_JWT_SECRET`, `SITE_URL`, `TABLE_SESSION_SECRET` (nouveau). Incohérence `ADMIN_PIN` (compose) vs `ADMIN_JWT_SECRET` (code).
3. **Déploiement** : image `ghcr.io/assoai/showroom:latest` (Dockerfile multi-stage + `scripts/github-publish.sh`) → `docker compose up -d --force-recreate showroom`. **Pas** de « tar + SCP ».
4. **Migrations** : pas de dossier `supabase/` → exécution **manuelle** des `.sql` idempotents via SQL Editor / Management API.

---

## 2. Le parcours de connexion (le cœur du produit)

```
Le client reçoit sa table (un QR imprimé dessus)
        │
        ▼
Scanne le QR → https://imprimelle.com/t/claim?table={id}&c={jeton}
        │
        ▼
Le serveur vérifie : table existe + jeton valide + non déjà claimée
        │
        ▼
Claim OK → table « active », jeton consommé/roté,
          cookie de session table (table_token) posé
        │
        ▼
Redirection → /t/{id}  → le client parle à sa table immédiatement
        │
        ▼  (proposé à l'écran — « Plus tard » possible, jamais bloquant)
Connexion Google (OAuth existant) → le compte membre est créé
et lié à la table (showroom_tables.member_id) → retrouve sa table
partout + historique + affiliation
```

**Un scan suffit.** Le compte Google est **optionnel et proposé après** le scan, pas avant.

---

## 3. Modèle de données & authentification

### 3.1 Schéma — `showroom_tables` (extension)
Nouvelle migration `scripts/migration-tables-claim.sql` (idempotente) :
```sql
alter table public.showroom_tables
  add column if not exists claim_token_hash text,          -- sha256(claim_token)
  add column if not exists claim_token_expires_at timestamptz, -- null = valide jusqu'au claim
  add column if not exists claimed_at timestamptz,
  add column if not exists owner_label text;               -- prénom/alias libre (optionnel)
create index if not exists idx_tables_claim on public.showroom_tables (claim_token_hash);
```
> Le `claim_token` (128 bits, généré serveur) n'est **jamais stocké en clair** ; seul son hash l'est. Il est **consommé** au claim. `member_id` (déjà présent) est renseigné **après** la connexion Google.

### 3.2 Session table (JWT, cookie `table_token`)
- `src/lib/table/secret.ts` : `TABLE_SESSION_SECRET` + `TABLE_SESSION_COOKIE = "table_token"`.
- `src/lib/table/auth.ts` : `signTableSession(tableId)` (JWT `{role:"table_owner", table_id}`), `verifyTableSession(token)`, `setTableCookie()/clearTableCookie()`, `getTableIdFromRequest()`.
- Durée : 30 j. La session est **scopée à une seule table**.

### 3.3 Middleware (`src/middleware.ts`) — extensions
- Protéger `/t/:path*` (sauf `/t/claim`) et `/api/tables/:path*` (sauf `claim`) via `verifyTableSession`.
- Rediriger `/t/*` sans session vers la page « scanner le QR de votre table ».

### 3.4 Routes
| Route | Rôle |
|---|---|
| `GET/POST /api/tables/claim` | Valide `table` + `c`, consomme le jeton, pose le cookie `table_token` |
| `GET /api/tables/[id]` | Infos + état de la table (scopé session) |
| `POST /api/tables/[id]/assistant/{transcribe,speak,respond}` | Assistant vocal (scopé session) — **déplacé** depuis `/api/member/assistant/*` |
| `POST /api/tables/[id]/link-google` | Après OAuth Google, lie `showroom_tables.member_id` à la session table courante |
| `GET /t/claim`, `GET /t/[id]` | Pages : claim + contrôle/assistant |

### 3.5 QR code
- Le QR encode l'URL de claim : `https://imprimelle.com/t/claim?table={id}&c={jeton}`.
- Génération : dépendance QR à ajouter — `qrcode` (serveur, label à l'impression) ou `qrcode.react` (client, démo virtuelle).
- **Table physique** : QR généré au provisionnement, imprimé sur un label fourni avec la table.
- **Démo virtuelle** (V1, sans matériel) : une table « test » est créée, son QR s'affiche à l'écran, un 2ᵉ appareil le scanne pour valider le flux de bout en bout.

### 3.6 Liaison table → compte Google (D2)
- Réutilise le flux OAuth existant : `/api/member/oauth/google/route.ts` (redirect) + `/callback` → `upsertOAuthMember()` renvoie un `member_id`.
- Nouveau : après retour OAuth, associer le `member_id` au `table_id` de la session courante (`update showroom_tables set member_id = …`).
- Le hub `/compte/tables` liste alors la table ; l'OTP téléphone reste un **repli** pour les clients sans Google.

---

## 4. Décisions (tranchées)

| # | Décision | Statut |
|---|---|---|
| **D1** | Identité = la table (possession = autorisation), pas de compte obligatoire | ✅ **Décidé** |
| **D2** | Compte membre créé **après** le scan, via **Google OAuth** (existant) | ✅ **Décidé** (OTP téléphone = repli) |
| **D3** | Transport table↔serveur | ✅ **Décidé** : **MQTT (état/commandes) + WebSocket (audio)** |
| **D4** | Ré-appairage si perte de session / re-scan | ✅ **Décidé** : **bouton physique** sur la table |
| **D5** | Sécurité du claim | Jeton 128 bits + hash + consommé + rate-limit ; scratch-off PIN en option V2 |

---

## 5. Phases détaillées

### Phase 0 — Consolidation & mise en service (J0 → J2)
> Rendre ce qui existe **exécutable**, sans dépendance WhatsApp.
- **T0.1** Appliquer les migrations (`migration-members.sql`, `migration-tables.sql`, puis `migration-tables-claim.sql`) manuellement (SQL Editor / Management API).
- **T0.2** Compléter `docker-compose.yml` + créer un `.env.example` : `ADMIN_JWT_SECRET`, `FEDAPAY_*`, `DEEPSEEK_API_KEY`, `ELEVENLABS_API_KEY`, `MEMBER_JWT_SECRET`, `SITE_URL`, `TABLE_SESSION_SECRET`. Corriger `ADMIN_PIN`→`ADMIN_JWT_SECRET`.
- **T0.3** Corriger le bug fail-open OTP (`request-otp/route.ts` : tester le retour de `sendOtp()`, renvoyer une erreur si échec).
- **T0.4** Déployer : build image `ghcr.io/assoai/showroom:latest` → `docker compose up -d --force-recreate showroom` → HTTP 200.
- **T0.5** Spike STT accent ivoirien : 10–20 échantillons réels, **deux formats** (`webm` navigateur ET `PCM 16 kHz mono` proche du firmware), Scribe vs Deepgram. **Gate** avant le hardware.

### Phase 1 — Connexion par QR (le nouveau cœur) (J2 → J7)
> Le feature qui rend la connexion « un scan ». Testable **sans matériel** (table virtuelle).
1. **T1.1** Migration claim + colonnes (cf. T0.1).
2. **T1.2** `src/lib/table/secret.ts` + `auth.ts` (session table).
3. **T1.3** `src/app/api/tables/claim/route.ts` : valide, consomme le jeton, pose le cookie, redirige.
4. **T1.4** Génération du jeton + hash au provisionnement (`src/lib/table/claim.ts`) + génération QR.
5. **T1.5** Pages `src/app/t/claim/page.tsx` + `src/app/t/[id]/page.tsx` (contrôle + assistant).
6. **T1.6** Middleware `/t/*` + `/api/tables/*`.
7. **T1.7** **Déplacer** l'assistant : `/api/member/assistant/*` → `/api/tables/[id]/assistant/*`, auth par session table (check `member_id` → `table_id`).
8. **T1.8** **Connexion Google après claim** (D2) : bouton « Se connecter avec Google » sur `/t/[id]` → OAuth existant → `POST /api/tables/[id]/link-google` lie `member_id`.
9. **T1.9** Test E2E : table virtuelle → afficher le QR → scanner depuis un 2ᵉ appareil → claim → parler → (option) connexion Google → la table apparaît dans `/compte/tables`. **Jalon « wow » n°1**.

### Phase 2 — Table physique (ESP32 + MQTT) (J5 → J17)
> Le QR de la Phase 1 devient le mécanisme d'appairage réel.
- **T2.0** Commander le matériel (gate) : ESP32-S3, micro I²S INMP441, ampli MAX98357A, HP 4 Ω, LED + MOSFET, bouton push-to-talk, **bouton physique de ré-appairage** (D4).
- **T2.1** Broker Mosquitto **TLS** sur le VPS (docker-compose, réseau `assoai_network`).
- **T2.2** Firmware ESP32 : capture micro → envoi audio, réception → HP, LED (LEDC), bouton push-to-talk. Transport : **MQTT (état/commandes)** + **WebSocket (audio)**.
- **T2.3** Relais serveur : route WebSocket qui relaie audio ESP32 ↔ ElevenLabs ↔ LLM ↔ TTS + commandes lumière.
- **T2.4** QR physique : généré au provisionnement, imprimé sur label fourni avec la table.
- **T2.5** Ré-appairage : **bouton physique** → régénère un jeton de claim → nouveau QR (ou mode AP) → re-scan (D4).
- **T2.6** État temps réel : `tables/{id}/state` → fan-out vers `/t/[id]`.
- **Vérif** : table neuve → scan → claim → on parle, elle répond et allume sa lumière.

### Phase 3 — Outils réels « faciles » (J14 → J18)
- **T3.1** `get_weather` réel (Open-Meteo, sans clé) — remplacer le mock dans `src/lib/assistant/tools.ts`.
- **T3.2** `get_route` réel (OSRM/Valhalla, 0 € ; Google Maps en option payante si trafic live).

### Phase 4 — Comptes clients (post-Google) (J18 → J24)
> Le compte est déjà créé en Phase 1 (Google). Ici : l'enrichir.
- **T4.1** Hub `/compte/tables` : retrouver sa table sur un autre appareil (déjà possible via `member_id`), renommer, historique.
- **T4.2** Musique (`play_music`) via Spotify Connect (compte client).
- **T4.3** Domotique (`control_device`) via Home Assistant/Matter (ESP32 = pont local).

### Phase 5 — Partenaires (J22 → J26)
- **T5.1** `order_ride` (Yango) **deep-link** (pas d'API publique).
- **T5.2** `order_groceries` (Glovo) **deep-link**.

### Transverse — Streaming temps réel (en parallèle Phase 2)
- **T6.1** Remplacer la boucle HTTP tour-par-tour par un WebSocket temps réel (ElevenLabs Conversational AI ou boucle custom), avec barge-in. **Nécessaire pour la table physique.**

---

## 6. Ordre d'exécution & jalons

```
Phase 0 (consolidation, léger) ──► Phase 1 (QR claim + Google) ──► jalon « un scan, on parle » (sans matériel)
        │
        ├─► Phase 3 (outils réels faciles)   ← parallèle, sans hardware
        │
        └─► Phase 2 (table physique) ──► Transverse (streaming) ──► Phase 4 → Phase 5
```

- **Jalon « wow » n°1** : fin Phase 1 — un QR suffit à connecter et converser (table virtuelle), Google en option.
- **Jalon « wow » n°2** : fin Phase 2 — une vraie table, un scan, on parle et la lumière s'allume.
- **Effort indicatif** : Phase 0 ~2 j · Phase 1 ~5 j · Phase 3 ~1 sem · Phase 2 ~3–4 sem (dont firmware) · Phase 4/5 ~1–2 sem chacune.

---

## 7. Risques & garde-fous

| Risque | Gravité | Mitigation |
|---|---|---|
| STT faible sur accent ivoirien | 🔴 Élevée | Spike T0.5 **avant** le hardware, sur les 2 formats audio ; repli Deepgram |
| Claim détourné (QR photographié avant le client) | 🟡 Moyenne | Jeton 128 bits consommé au 1ᵉʳ claim + rate-limit ; scratch-off PIN en V2 |
| Perte de session / re-scan après claim | 🟡 Moyenne | Cookie 30 j ; **bouton physique de ré-appairage** (D4) |
| Écho / duplex audio ESP32 | 🟡 Moyenne | V2.0 en **push-to-talk** |
| Coût voix qui dérive | 🟡 Moyenne | Quotas + estimation coût (à ajouter) |
| RGPD (voix = biométrie) | 🔴 Élevée | Aucun stockage audio, consentement explicite |

---

## 8. Ce que ce modèle simplifie (résumé)

1. **Plus de bridge WhatsApp** dans le chemin critique → le bloqueur n°1 disparaît.
2. **Plus de compte obligatoire** → le client reçoit, scanne, utilise. **Le compte Google arrive après, en option.**
3. **Le QR est la clé** : à la fois identifiant unique et mécanisme d'appairage.
4. **Ré-appairage** simple via bouton physique (pas de support nécessaire).
5. **Réutilisation maximale** : l'OAuth Google, l'assistant, les tables et l'espace membre existent déjà — on les ré-agence, on ne les réécrit pas.
