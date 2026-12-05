# Plan d'exécution — Table connectée (assistant vocal) — **v3 (QR + Xiaozhi)**

> **Date** : 04/12/2026 · **Révision** : v3 — fusion du pivot **QR-first** (28/11, v2) et du pivot **Xiaozhi** (03/12).
> **Périmètre** : connecter une table physique (un scan), la faire converser en français ivoirien, la piloter (éclairage/musique), puis outiller météo/itinéraire/musique/domotique/Yango/Glovo.
> **Source de vérité** : ce document remplace `2026-11-28-plan-execution-table-assistant.md` (stack MQTT+ElevenLabs **obsolète**). L'étude `2026-11-06-assistant-vocal-table-etude-faisabilite.md` reste la spec de référence (matériel §6.2, décisions §14).

---

## 0. Ce qui change vs le plan v2 (28/11)

| Sujet | Plan v2 (28/11) | Plan v3 (04/12) |
|---|---|---|
| Firmware table | code custom ESP-IDF + ESP-SR | **`xiaozhi-esp32`** (open-source, profil board custom) |
| Serveur temps réel | FastAPI custom + relais | **`xiaozhi-esp32-server`** (Docker) |
| Transport | MQTT (état) + WebSocket (audio) | **WebSocket WSS unique** (Opus + JSON-RPC/MCP) — **MQTT abandonné** |
| ASR | ElevenLabs Scribe | **Groq Whisper** (défaut, **secondaire** — Scribe a déjà validé le nouchi à 0,995) |
| LLM | DeepSeek (inchangé) | DeepSeek direct — **Hermès abandonné** (05/12) |
| TTS | ElevenLabs Flash v2.5 | **FishAudio `s3-pro`** (défaut, clonage ivoirien hébergé sans GPU, **conditionné latence ≈ OpenAI TTS**) · free `s3-pro-free` (test) · fallback OpenAI `gpt-4o-mini-tts` / ElevenLabs (VIP) |
| Wake-word / AEC / barge-in | à réécrire (ESP-SR) | **natif** Xiaozhi (wake-word « Kora », SileroVAD, AEC, full-duplex) |

> **D3 du plan v2 (MQTT) est donc RÉVOQUÉE** : on ne construit jamais MQTT. Tout ce qui était « à écrire » côté firmware/transport (le gros du risque) est **fourni par Xiaozhi** ; le travail se concentre sur l'adaptation au **board custom Imprimelle**, la **validation du clonage TTS ivoirien** (le vrai point dur) et une **vérification rapide du STT nouchi** (secondaire).
>
> Capacités natives xiaozhi (wake-word, AEC, full-duplex/barge-in, VAD SileroVAD, streaming, mémoire, voiceprint, RAG, MCP, OTA) : détaillées dans le skill `esp32-voice-assistant-table` → `references/xiaozhi-framework-capabilities.md`.

---

## 1. État de l'existant (vérifié dans le code le 04/12/2026)

**Branche `main`, HEAD = `b47276c`.** Deux phases sont déjà livrées et déployées :

| Phase | Contenu | Commit |
|---|---|---|
| **P1 — Espace membre + tables** | auth OTP WhatsApp + OAuth Google/Facebook, `showroom_tables`, « ajouter une table », `/compte/tables[/id]` | `692825d` |
| **P2 — Assistant V1** | boucle HTTP turn-based `transcribe→respond→speak` (Scribe STT + DeepSeek + Flash TTS), 6 outils **mockés**, jargon ivoirien, `TableVoiceAssistant.tsx` | `b47276c` |

**Fichiers clés existants :**
- Assistant : `src/lib/assistant/{elevenlabs,llm,prompt,tools}.ts` · `src/app/api/member/assistant/{transcribe,speak,respond}/route.ts` · `src/components/assistant/TableVoiceAssistant.tsx`
- Membre : `src/lib/member/{auth,otp,secret,link,oauth}.ts` · `src/app/api/member/*` · `src/app/compte/*`
- Migrations : `scripts/migration-members.sql`, `scripts/migration-tables.sql`

**Work-in-progress non commité (Phase 0 déjà préparée le 28/11, à finaliser) :**

```
 M .gitignore                                   (ajout `!.env.example`)
 M docker-compose.yml                           (env vars complétées)
 M src/app/api/member/request-otp/route.ts      (fix fail-open OTP → 502 si échec)
?? .env.example                                 (les ~20 process.env groupés)
?? docs/plans/2026-11-28-plan-execution-table-assistant.md
?? scripts/migration-tables-claim.sql           (colonnes claim — non appliquée)
?? scripts/poster-upload.py                     (hors périmètre table)
```

**Ce qui n'existe PAS encore** (Phase 1 QR) : routes `/t/*` et `/api/tables/*`, session table `src/lib/table/*`, déplacement de l'assistant vers `/api/tables/[id]/assistant/*`.

---

## 2. Décisions verrouillées (ne pas rouvrir)

| # | Décision | Statut |
|---|---|---|
| **D1** | Identité = la table (possession = autorisation), pas de compte obligatoire | ✅ (28/11) |
| **D2** | Compte membre créé **après** le scan, via Google OAuth (OTP = repli) | ✅ (28/11) |
| **D3'** | Transport = **WebSocket WSS (Xiaozhi)** — **MQTT abandonné** | ✅ (03/12, remplace D3) |
| **D4** | Ré-appairage = **bouton physique** sur la table | ✅ (28/11) |
| **D5** | Sécurité claim : jeton 128 bits hashé + consommé + rate-limit | ✅ (28/11) |
| **D6** | Firmware `xiaozhi-esp32` (ESP-IDF ≥ 6.0.1, branche `release/v6.1`) | ✅ (03/12) |
| **D7** | ASR Groq Whisper (secondaire) · LLM DeepSeek · TTS **FishAudio `s3-pro`** défaut (gratuit `s3-pro-free` pour tests), conditionné latence ≈ OpenAI TTS | ✅ (04/12) |
| **D8** | Outils MCP : device-side (éclairage, réactivité audio, état) + server-side (deep-links, WhatsApp) | ✅ (03/12) |
| **D9** | **Le TTS est le vrai point dur** (accent ivoirien + prononciation du nouchi) ; le STT est secondaire (Scribe 0,995 déjà validé) | ✅ (04/12) |
| **D10** | **Full-duplex d'emblée** (Xiaozhi, barge-in natif `SendAbortSpeaking`) — implique un board custom **AEC-capable** (ES7210+ES8311+2 mics), PAS le `NoAudioCodec` INMP441 | ✅ (05/12) |
| **D11** | **Hermès abandonné** — le LLM est **DeepSeek direct** (Xiaozhi fournit déjà mémoire/voiceprint/knowledge base) | ✅ (05/12) |

---

## 3. Feuille de route — 6 phases

### Phase 0 — Consolidation & mise en service (J0 → J2) · *débloquante*
> Rendre l'existant **exécutable et déployé**, sans nouvelle feature.

- **T0.1** ✅ **RÉSOLU (04/12)** — procédure de déploiement = **`tar + scp` du standalone Next.js** (vérifié en prod : conteneur `showroom` sur `node:22-alpine` + bind-mount `/opt/showroom/standalone/showroom:/app` + `node server.js`). L'image `ghcr.io/assoai/showroom:latest` du `docker-compose.yml` du repo est **vestigiale** (jamais utilisée en prod) ; `ci.yml` ne fait que build+typecheck et `github-publish.sh` ne publie que le dépôt Git. Procédure exacte : `vps-operations` → `references/nextjs-standalone-deploy.md`.
- **T0.2** Committer le WIP Phase 0 (`request-otp/route.ts`, `docker-compose.yml`, `.gitignore`, `.env.example`, `scripts/migration-tables-claim.sql`) — en vérifiant via `git diff` que chaque fichier ne contient que les changements attendus. ⚠️ **Les env vars de prod vivent dans `/opt/showroom/docker-compose.yml` sur le VPS** (pas dans le `docker-compose.yml` du repo, qui est vestigial) : y injecter les clés manquantes `ADMIN_JWT_SECRET`, `FEDAPAY_*`, `ELEVENLABS_VOICE_ID`, `SITE_URL`, `TABLE_SESSION_SECRET`.
- **T0.3** Appliquer les migrations à Supabase (SQL Editor / Management API — pas de dossier `supabase/`) : `migration-tables.sql` (déjà appliquée) → `migration-tables-claim.sql` (**nouvelle** : `claim_token_hash`, `claim_token_expires_at`, `claimed_at`, `owner_label`).
- **T0.4** Déployer + vérifier (HTTP 200, CSS compilé, admin login `{pin:2020}` → `{success:true}`).
- **T0.5** **Spike STT nouchi (secondaire, rapide)** : 10–20 échantillons ivoiriens réels, **2 formats** (webm navigateur ET PCM 16 kHz mono proche du firmware), **Groq Whisper uniquement** (⚠️ FunASR/SenseVoice ne fait pas le français). Objectif : confirmer que Whisper suit la baseline Scribe (0,995) — risque faible, le LLM compense les petites erreurs.
- **T0.6** **Spike TTS (🔴 le vrai go/no-go)** : ✅ **clonage validé (04/12)** — voix ivoirienne clonée (gratuit), **Voice ID `123cf2b9b63a4b30abbb43898ddd048a`** (`trained`), accent jugé **naturel** par le client ; (b) **latence ✅ mesurée (04/12)** — `s3-pro-free` : **TTFB streaming ~350 ms, synthèse ~1,2 s/phrase**. **Décision : FishAudio `s3-pro` pour la prod** (qualité + `latency:"low"`), abonnement/crédit **différé** par le client (à provisionner avant Phase 2) ; fallback OpenAI `gpt-4o-mini-tts`.

**Livrable :** site en prod avec migrations claim appliquées + verdicts STT nouchi ET TTS (clonage ivoirien + latence) documentés.

---

### Phase 1 — Connexion par QR (J2 → J7) · *100 % logiciel, sans matériel*
> « Un scan suffit. » Testable bout-en-bout avec une **table virtuelle** (2ᵉ appareil).

- **T1.1** `src/lib/table/secret.ts` + `src/lib/table/auth.ts` : `TABLE_SESSION_SECRET`, JWT `{role:"table_owner", table_id}`, cookie `table_token` (30 j), `signTableSession`/`verifyTableSession`.
- **T1.2** `src/lib/table/claim.ts` : génération `claim_token` (128 bits) + hash sha256 (jamais en clair) + génération QR (dépendance `qrcode` serveur / `qrcode.react` client). **Le QR encode l'URL complète** `{root}/t/claim?table=…&c=…` (pas le jeton seul — piège connu).
- **T1.3** `src/app/api/tables/claim/route.ts` : valide `table` + `c`, consomme le jeton, pose le cookie, redirige `/t/[id]`. Rate-limit.
- **T1.4** Pages `src/app/t/claim/page.tsx` + `src/app/t/[id]/page.tsx` (contrôle + assistant).
- **T1.5** `src/middleware.ts` : protéger `/t/:path*` (sauf `/t/claim`) et `/api/tables/:path*` (sauf `claim`) via `verifyTableSession`.
- **T1.6** **Déplacer** l'assistant : `/api/member/assistant/*` → `/api/tables/[id]/assistant/*`, auth par session table (`member_id → table_id`).
- **T1.7** `POST /api/tables/[id]/link-google` : après OAuth Google (réutilisé tel quel), lier `showroom_tables.member_id`.
- **T1.8** **Test E2E** : table virtuelle → QR à l'écran → scan depuis un 2ᵉ appareil → claim → on parle → (option) Google → la table apparaît dans `/compte/tables`. **Jalon « wow » n°1.**

**Livrable :** un QR connecte et fait converser, sans matériel ni compte obligatoire.

---

### Phase 2 — Table physique Xiaozhi (J7 → J21) · *hardware + serveur*
> Le QR devient l'appairage réel ; Xiaozhi fournit la fluidité (wake-word, AEC, barge-in).

- **T2.0** Commander le matériel (gates T0.5 + T0.6 validés) : **ESP32-S3-WROOM-1-N16R8**, **codec full-duplex ES7210 (ADC 2 mics) + ES8311 (DAC)** (décision O3 — PAS le `NoAudioCodec` INMP441), 2× **HP 4 Ω/3 W**, **MOSFET logic-level** (AO3400A/IRLZ44N — jamais IRFZ44N en 3,3 V), **TTP223**, rubans LED COB/néon (PWM LEDC 4 canaux), alim 12 V + buck 5 V, **bouton physique de ré-appairage** (D4). *(BOM ≈ 40–50 $/table.)*
- **T2.1** Déployer **`xiaozhi-esp32-server`** (Docker, réseau `assoai_network`) : config ASR **Groq Whisper**, LLM **DeepSeek**, TTS **FishAudio `s3-pro` (clonage ivoirien hébergé, Voice ID `123cf2b9b63a4b30abbb43898ddd048a`)** — fallback OpenAI `gpt-4o-mini-tts` / EdgeTTS (démarrage). FishAudio s'intègre via l'adaptateur `custom` (pas de backend natif). ⚠️ le modèle se passe en **header** `model:` (pas dans le corps). OTA + console de gestion.
- **T2.2** **Profil board custom Imprimelle** (`xiaozhi-esp32`, ESP-IDF ≥ 6.0.1, branche `release/v6.1` — pas le tag, bug Wi-Fi C3) : `git submodule update --init --recursive` + `export.sh` + `idf.py fullclean`. Câblage **par numéro de GPIO** (jamais le schéma physique du DevKit) ; strapping GPIO0/3/45/46.
- **T2.3** **MCP device-side** (`McpServer::AddTool`) : `table_set_lighting(mode, color_hex, brightness)`, `table_audio_reactive(enabled, sensitivity)`, `table_get_status()`.
- **T2.4** Connexion WSS + wake-word « Kora » + VAD + OTA. **Full-duplex d'emblée** (décision O3) : board custom **ES7210 + ES8311 + 2 mics** (AEC-capable), barge-in natif `SendAbortSpeaking`. Valider l'AEC en salle réelle.
- **T2.5** QR physique : généré au provisionnement, imprimé sur label fourni avec la table. Ré-appairage par **bouton physique** → nouveau jeton → re-scan.
- **T2.6** État temps réel : fan-out vers `/t/[id]`.

**Livrable (jalon « wow » n°2) :** une table neuve → scan → « Kora » → conversation fluide + éclairage piloté.

---

### Phase 3 — Outils réels « faciles » (J18 → J24) · *parallèle possible à la fin de Phase 2*
- **T3.1** `get_weather` réel (**Open-Meteo**, sans clé) — remplacer le mock dans `src/lib/assistant/tools.ts`.
- **T3.2** `get_route` réel (**OSRM/Valhalla**, 0 € ; Google Maps en option payante si trafic live requis).

---

### Phase 4 — Comptes clients (J22 → J30)
- **T4.1** Hub `/compte/tables` : retrouver sa table sur un autre appareil, renommer, historique.
- **T4.2** Musique via **Spotify Connect** (compte client) · **T4.3** Domotique via **Home Assistant/Matter** (ESP32 = pont local).

---

### Phase 5 — Partenaires (J26 → J34)
- **T5.1** `order_ride` (Yango) **deep-link** · **T5.2** `order_groceries` (Glovo) **deep-link**. (Pas d'API publique → pas de serveur-à-serveur ; prospection B2B en parallèle, non bloquante.)

---

### Transverse (en continu dès Phase 2)
- **RGPD** : aucun stockage audio (voix = biométrie), consentement explicite.
- **Coût** : quota + suivi — ~7 FCFA/conversation (~5 $/table/mois à 15 min/jour ; flotte 100 tables ≈ 510 $/mois avec FishAudio). **Tarif FishAudio = 15 $/M octets UTF-8** (≈180 000 mots / 12 h de parole) pour tous les modèles TTS standard. Financé par abonnement client (**5 000 FCFA/mois/table**, tranché 04/12). ⚠️ **Concurrence** : pay-as-you-go = 5 requêtes simultanées ; Starter 20 $/mois = 10 ; Scale 500 $/mois = 50 — une flotte en prod devra monter de plan.
- **Voix** : bascule table par table (FishAudio défaut / OpenAI / ElevenLabs VIP) via config serveur.
- **Sécurité serveur** : le serveur xiaozhi n'a pas passé d'évaluation de sécurité réseau (README) — durcir (auth, TLS, rate-limit) avant exposition publique.

---

## 4. Chemin critique & parallélisation

```
Phase 0 (2 j) ──► Phase 1 (5 j, logiciel) ──► jalon « un scan, on parle »
        │                                        │
        └─► T0.6 TTS (gate) + T0.5 STT (rapide) ────┴──► Phase 2 (3–4 sem, hardware)
                                                          │
              Phase 3 (1 sem, logiciel) ◄─────────────────┘  ──► Phase 4 → Phase 5
```

- **Chemin critique** : T0.6 (TTS, gate) → Phase 1 → Phase 2 → Phase 3 → 4 → 5.
- **Parallélisable** : Phase 1 (logiciel), T0.5 (STT) et T0.6 (TTS) tournent en même temps ; Phase 3 démarre dès que Phase 2 est verrouillée côté serveur.
- **Effort indicatif** : Phase 0 ~2–3 j (dont spikes STT + TTS) · Phase 1 ~5 j · Phase 2 ~3–4 sem (serveur ~1–2 j + **firmware board custom ~1–2 sem** + validation AEC) · Phase 3 ~1 sem · Phase 4 ~1–2 sem · Phase 5 ~1–2 sem (+ délai commercial).

---

## 5. Questions ouvertes / décisions à trancher (bloquantes)

| # | Question | Impact | Réponse attendue |
|---|---|---|---|
| **O1** | ~~Procédure de déploiement~~ → **RÉSOLU (04/12)** : `tar + scp` du standalone (prod = `node:22-alpine` + bind-mount) ; l'image `ghcr.io` est vestigiale | — | ✅ résolu |
| **O2** | ~~Voix TTS finale~~ → **DÉCIDÉ (04/12)** : FishAudio Fish Speech 1.5 (défaut), conditionné latence ≈ OpenAI TTS (spike T0.6) ; fallback OpenAI `gpt-4o-mini-tts` / ElevenLabs VIP | — | ✅ résolu |
| **O3** | ~~Full-duplex strict vs half-duplex~~ → **RÉSOLU (05/12) : full-duplex d'emblée** (Xiaozhi) — board custom AEC-capable ES7210+ES8311+2 mics | — | ✅ résolu |
| **O4** | **Budget matériel** (≈ 40–50 $/table) | Débloque Phase 2 | ✅ **l'utilisateur commande lui-même** (04/12) |
| **O5** | ~~Hermès comme cerveau~~ → **RÉSOLU (05/12) : DeepSeek direct, Hermès abandonné** | — | ✅ résolu |

---

## 6. Risques & garde-fous

| Risque | Gravité | Mitigation |
|---|---|---|
| **Clonage ivoirien FishAudio non naturel / prononciation nouchi mauvaise / latence > OpenAI TTS** | 🔴 Élevée | Spike T0.6 (clonage + `tts-latency-test.py`) ; fallback OpenAI `gpt-4o-mini-tts` / ElevenLabs VIP |
| Modèle TTS FishAudio mal nommé (`fish-speech-1.5` = génération S1 dépréciée) | ✅ Résolu | S1 retiré 31/12/2026 → **`s3-pro`** (recommandé) / `s3-pro-free` ; modèle passé en header `model:` |
| STT Whisper faible sur le nouchi | 🟡 Moyenne | Spike T0.5 (rapide) ; repli Scribe ; le LLM compense |
| AEC/écho full-duplex en salle bruyante | 🟡 Moyenne | board custom ES7210+ES8311+2 mics d'emblée (D10) ; valider l'AEC sur site réel |
| Adaptation firmware au board custom sous-estimée | 🟡 Moyenne | 1–2 sem budgétées ; profil minimal d'abord (éclairage + présence) |
| Claim détourné (QR photographié) | 🟡 Moyenne | jeton 128 bits consommé + rate-limit ; scratch-off PIN en V2 |
| EdgeTTS (non officiel) en fallback | 🟡 Moyenne | fallback OpenAI TTS ; EdgeTTS jamais en prod standard |
| Coût voix qui dérive | 🟡 Moyenne | quotas + suivi par table |
| RGPD (voix = biométrie) | 🔴 Élevée | aucun stockage audio, consentement explicite |
| Deux procédures de déploiement coexistantes | ✅ Résolu | `tar + scp` en vigueur ; image `ghcr.io` vestigiale à nettoyer plus tard |

---

## 7. Résumé en une ligne

> **Terminer la consolidation (Phase 0) → connexion QR (Phase 1, logiciel) → table physique Xiaozhi (Phase 2, `xiaozhi-esp32` + `xiaozhi-esp32-server`, DeepSeek + FishAudio, sans MQTT ni ElevenLabs) → outils réels (Phases 3→5).** Le vrai go/no-go est le **TTS** (clonage ivoirien + latence FishAudio, T0.6) ; le **STT nouchi est secondaire** (T0.5, rapide).
