# Étude de faisabilité — Assistant vocal interactif « La Table » (Imprimelle.com)

> **Date** : 06/11/2026
> **Périmètre** : assistant vocal temps réel embarqué dans l'espace client d'Imprimelle.com, lié à une « table » connectée.
> **Statut** : étude préliminaire — décisions à valider avant tout développement.

---

## 1. Synthèse exécutive

**Verdict : FAISABLE — GO conditionnel sur la V1, avec séquençage strict vers la V2.**

La **V1** (assistant vocal dans l'espace client, table « test » simulée, outils *nommés mais non branchés*) est **réalisable à court terme avec un risque faible** : elle repose sur des briques matures (ElevenLabs pour la voix, un LLM piloté par prompt pour le jargon ivoirien et les réponses simulées) et s'appuie sur l'infrastructure existante (Next.js 16, Supabase, VPS Hostinger avec TLS déjà en place).

La **V2** (table physique à base d'ESP32 + intégrations réelles) est **faisable techniquement mais dépend de facteurs externes** qu'il faut traiter comme des partenariats ou des choix d'architecture, pas comme de simples « API à brancher » :

| Capacité | V1 (outils nommés, non exécutés) | V2 (exécution réelle) | Dépendance externe critique |
|---|---|---|---|
| Météo | ✅ simulée | ✅ triviale | aucune (API gratuites) |
| Itinéraire / trafic | ✅ simulée | ✅ possible | Google Maps / TomTom (payant) |
| Musique | ✅ simulée | 🟡 conditionnelle | compte Spotify/Deezer de l'utilisateur |
| Domotique | ✅ simulée | 🟡 conditionnelle | dispositif de l'utilisateur + ESP32/Home Assistant |
| Covoiturage (Yango) | ✅ simulée | 🔴 partenariat requis | **pas d'API publique** → deep-link ou accord B2B |
| Courses (Glovo) | ✅ simulée | 🔴 partenariat requis | **pas d'API publique** → deep-link ou accord B2B |

**Recommandation** : lancer la V1 dès maintenant (valeur démo + acquisition de données de comportement), et traiter Yango/Glovo en **deep-link** (ouverture de l'app partenaire avec la course/commande pré-remplie) plutôt qu'en intégration serveur-à-serveur, sauf signature d'un partenariat formel.

---

## 2. Contexte & objectifs

Imprimelle.com est le site e-commerce showroom ivoirien (Next.js 16 + TypeScript + Tailwind + Supabase + Docker/VPS Hostinger + Traefik/TLS). Il commercialise notamment des **tables lumineuses** (table de chevet « infinie », table basse miroir, table présidentiel LED…). L'idée produit est de faire de la table un **objet connecté conversationnel** : un client, depuis son espace client, « ajoute une table » puis dialogue avec elle à la voix.

**Objectifs :**
1. Offrir un assistant vocal **temps réel**, en **français familier avec le jargon ivoirien**.
2. L'assistant doit pouvoir (à terme) **consulter la météo**, **proposer un itinéraire évitant les embouteillages**, **jouer de la musique**, **piloter la domotique**, et **commander un covoiturage (Yango)** ou **des courses (Glovo)**.
3. **V1** : les outils sont *déclarés* (l'assistant dit ce qu'il fait) mais **non exécutés**.
4. **V2+** : l'assistant **communique avec un ESP32** depuis le serveur (table réelle).

---

## 3. Périmètre fonctionnel

### 3.1 Parcours utilisateur cible

```
Client → connexion espace client (OTP téléphone, cf. plan espace membre)
       → « Ajouter une table »
       → V1 : table « test » (virtuelle) créée / V2 : appairage table physique (QR/pairing)
       → page « Ma table » → bouton « Parler » → conversation vocale temps réel
```

### 3.2 Matrice des capacités (V1 vs V2)

| # | Capacité | V1 — comportement | V2 — comportement | Moteur technique V2 |
|---|---|---|---|---|
| 1 | Météo | L'assistant décrit : « je peux te dire s'il fait chaud à Abidjan » | Appel réel à une API météo, réponse localisée | Open-Meteo (gratuit) / OpenWeatherMap |
| 2 | Itinéraire / trafic | Décrit : « je calcule un chemin sans bouchons » | Calcul réel d'itinéraire avec trafic live | Google Maps Routes / TomTom / HERE |
| 3 | Musique | Décrit : « je lance ton son préféré » | Lecture réelle sur l'enceinte de la table | Spotify Connect / Deezer (compte client) |
| 4 | Domotique | Décrit : « j'allume le salon » | Commande réelle d'appareils | ESP32 (table) / Home Assistant / Matter |
| 5 | Covoiturage Yango | Décrit : « je commande un wôrô-wôrô » | Deep-link ou réservation réelle | Deep-link Yango / partenariat B2B |
| 6 | Courses Glovo | Décrit : « je fais les courses au marché » | Deep-link ou commande réelle | Deep-link Glovo / partenariat B2B |

> Le jargon (« wôrô-wôrô » = taxi partagé, « ça gaze » = ça va, « on est là » = on tient le coup) doit être géré par le **prompt système** du LLM, pas par le code des outils.

---

## 4. Architecture technique cible

### 4.1 Pipeline vocal temps réel (V1 et V2 partagent le cœur)

```
┌─────────────── Client (navigateur / ESP32) ───────────────┐
│  Micro (getUserMedia) ──► [VAD + envoi audio]            │
│  Haut-parleur ◄────────── [lecture flux audio]           │
└───────────────▲───────────────────────┬──────────────────┘
                │ audio montant          │ audio descendant
                │  (WebSocket / HTTPS)   │
┌───────────────┴───────────────────────▼──────────────────┐
│  Service vocal (côté serveur)                            │
│   1. STT  : ElevenLabs Scribe (ou Deepgram)             │
│   2. LLM  : système prompt « jargon ivoirien »           │
│             + function calling (6 outils déclarés)        │
│   3. TTS  : ElevenLabs Flash v2.5 (faible latence)       │
└───────────────▲───────────────────────┬──────────────────┘
                │ tool call               │ tool result
┌───────────────┴───────────────────────▼──────────────────┐
│  Couche « outils » (handlers)                            │
│   V1 : handler = stub → réponse simulée                  │
│   V2 : handler réel → API météo/trafic/musique/domo +    │
│        deep-link Yango/Glovo + MQTT → ESP32               │
└───────────────────────────────────────────────────────────┘
```

### 4.2 Deux options d'implémentation de la brique vocale

| | **Option A — ElevenLabs Conversational AI (managée)** | **Option B — boucle custom (recommandée)** |
|---|---|---|
| Principe | Agent configuré dans le dashboard ElevenLabs (STT→LLM→TTS en un seul WebSocket) | On assemble soi-même : WebSocket ElevenLabs (STT + TTS) + notre LLM + notre boucle de function calling |
| Temps de dev | Très rapide (heures/jours) | Plus long (semaines) |
| Contrôle du jargon | Moyen (config dashboard + prompt) | **Total** (prompt système maison, base de connaissances) |
| Contrôle des « outils simulés » V1 | Limitée | **Total** (on déclare les schémas et on renvoie les mocks nous-mêmes) |
| Coût | Abonnement ElevenLabs | Abonnement ElevenLabs + LLM séparé |

**Recommandation** : **Option B** pour la V1, car les deux exigences fortes (jargon ivoirien fin + « outils nommés mais non exécutés ») demandent le contrôle total du prompt et de la boucle d'outils. L'Option A reste un bon accélérateur pour un prototype de démonstration en 48 h.

### 4.3 Contrainte navigateur (V1)

- L'accès au micro exige **HTTPS** → déjà assuré par Traefik/Let's Encrypt sur `imprimelle.com`. ✅
- `navigator.mediaDevices.getUserMedia({ audio: true })` + WebSocket (`wss://`) pour le flux audio.
- Côté client : Voice Activity Detection (VAD) simple pour ne pas envoyer du silence ; barge-in (interruption de l'assistant quand le client parle) géré par ElevenLabs.

### 4.4 Placement dans l'existant

- **Front** : nouvelle route `/compte/tables/[id]` (espace client) + composant client `TableVoiceAssistant` (« use client », WebSocket + audio). S'appuie sur le plan **espace membre** existant (auth OTP + JWT `member_token`, table `showroom_members`).
- **Données** : nouvelle table Supabase `showroom_tables` (`id`, `member_id`, `name`, `type: test|physique`, `esp32_id`, `paired_at`, `status`). Un « ajouter une table » crée une ligne `type=test` en V1.
- **Audio** : réutilisation du bucket Supabase `audio` existant si on souhaite archiver des enregistrements (RGPD : à éviter par défaut, cf. §9).
- **Service vocal** : soit une **route Next.js** (WebSocket via le conteneur showroom), soit un **microservice dédié** (Node/Python) sur le VPS. Pour la V1, une route Next.js suffit ; un service dédié devient nécessaire quand la table physique (ESP32) devra maintenir des connexions longues et nombreuses.

---

## 5. La brique voix — ElevenLabs (détail)

> ⚠️ Chiffres **indicatifs** (nov. 2026) — à re-confirmer sur la doc officielle au moment du chiffrage.

| Élément | Détail |
|---|---|
| **STT** | ElevenLabs **Scribe** (multilingue, ~99 langues, bonne tenue sur l'anglais/français) ou alternative **Deepgram Nova** (latence plus basse) |
| **TTS** | **Flash v2.5** (latence ~75 ms, voix expressives) ou **Turbo v2.5** (~300 ms). Pour du temps réel conversationnel → Flash |
| **Temps réel** | **Conversational AI WebSocket API** : flux audio bidirectionnel, interruption (barge-in), gestion de session |
| **SDK** | `elevenlabs` (Python), `@elevenlabs/elevenlabs` (JS/TS) |
| **Customisation voix** | Voice Cloning / Voice Design : on peut créer une **voix de marque** (timbre chaleureux, accent ivoirien doux) — point différenciant fort |
| **Latence totale** | ~500–800 ms de bout en bout (avec Flash + LLM rapide) : « quasi-temps réel » acceptable |
| **Modèles** | à re-confirmer : Free (~10 k crédits/mois), Starter ~5 $/mois, Creator ~22 $/mois, Pro ~99 $/mois, Scale ~330 $/mois (crédits ≈ caractères TTS) |

**Points d'attention :**
- La qualité **STT sur l'accent ivoirien / nouchi** est LE risque vocal n°1. Il faudra un **test réel** (échantillons de voix ivoiriennes) dès le spike, et prévoir un repli (Deepgram, ou fine-tuning de la compréhension via le prompt du LLM qui reformule les ambiguïtés).
- La **voix de sortie** doit être validée avec l'utilisateur (genre, âge, degré d'accent) avant la mise en prod.

---

## 6. Le concept « Table » + ESP32 (V2)

### 6.1 V1 — table « test » (simulée)

- « Ajouter une table » crée un enregistrement virtuel (`showroom_tables.type = 'test'`).
- L'interaction vocale se fait **dans le navigateur** (micro/haut-parleur de l'ordinateur ou du téléphone), qui **simule** la table. Aucun hardware requis.

### 6.2 V2 — table physique (ESP32)

**Matériel cible :** un module ESP32-S3 avec codec audio I²S — ex. **ESP32-S3-BOX-3**, **AI-Thinker ESP32-A1S**, ou une carte custom (micro **INMP441** + ampli **MAX98357A** + haut-parleur).

**Rôle de l'ESP32 :** **périphérique audio fin** (capture micro + lecture haut-parleur + VAD + écho cancellation légère) et **pont domotique local**. **Toute l'intelligence reste côté serveur** (STT/LLM/TTS via ElevenLabs) — l'ESP32 n'embarque aucun modèle.

**Connexion serveur ↔ ESP32 :**
- L'ESP32 se connecte en **Wi-Fi**, s'enregistre auprès du serveur, puis maintient un canal **MQTT over TLS** (broker Mosquitto sur le VPS) ou un **WebSocket**.
- Appairage : le client saisit l'ID de la table (ou scanne un QR) dans l'espace client → le serveur associe `showroom_tables.esp32_id` au `member_id`.

**Faisabilité matérielle — points durs :**
1. **Duplex audio temps réel** sur ESP32 → Wi-Fi → serveur : faisable (existant : ESP-SR, ESP-ADF), mais l'**écho / double parole** est le point le plus difficile ; on peut simplifier en mode *push-to-talk* (touche ou mot-clé) pour la V2.0.
2. **Domotique** : la table ESP32 peut piloter des appareils en local (IR, RF 433 MHz, BLE, ou via **Matter/Home Assistant**). Le serveur envoie une commande → MQTT → ESP32 → action locale. **Contrainte :** l'ESP32 doit être sur le **même réseau** que les appareils à piloter.
3. **Latence** : ajoute ~100–300 ms (Wi-Fi + MQTT) au pipeline vocal — acceptable pour une conversation, à surveiller pour le barge-in.

---

## 7. Les 6 capacités — faisabilité détaillée

### 7.1 Météo — ✅ triviale (V2 immédiate)
- **Open-Meteo** (gratuit, sans clé API, couvre Abidjan, prévision horaire). **OpenWeatherMap** en secours (free tier).
- Fonction : `get_weather(city="Abidjan")` → température, pluie, humidité → reformulation en jargon.

### 7.2 Itinéraire / trafic — 🟡 possible, coût API
- **Google Maps Routes API** (Directions) : trafic live, ~quelques $/1000 requêtes (à confirmer). **TomTom / HERE** en alternative.
- **OSRM / Valhalla / OpenRouteService** : gratuit ou free tier, mais **trafic live limité/incomplet à Abidjan** → pour « éviter les embouteillages » en temps réel, il faut une API payante.
- Fonction : `get_route(origin, destination, avoid_traffic=true)`.

### 7.3 Musique — 🟡 dépend du compte client
- **Spotify Web API + Web Playback SDK** : nécessite un **compte Spotify Premium** du client (SDK dispo, lecture programmable). **Deezer** en alternative.
- En V2, la lecture se fait sur l'**enceinte de la table** (via Spotify Connect) ; en V1, sur l'appareil du client.
- Fonction : `play_music(query="coupé-décalé", device=table)`.

### 7.4 Domotique — 🟡 dépend de l'équipement client
- Sans standard unique : passage par **Home Assistant** (le plus souple) ou **Matter**, avec l'**ESP32 de la table comme pont local**.
- Contrainte réseau (cf. §6.2) : les appareils à piloter doivent être joignables depuis la table.
- Fonction : `control_device(device="salon", action="on")` → MQTT → ESP32.

### 7.5 Covoiturage (Yango) — 🔴 pas d'API publique
- **Yango** opère à Abidjan (marque de Yandex ; la page `/ci/` renvoie 404 mais le service est actif — à confirmer sur l'app). **Pas d'API publique** de réservation pour tiers.
- **Chemins réalistes :** (a) **deep-link** — ouvrir l'app Yango avec destination/type de course pré-remplie (pas de serveur-à-serveur) ; (b) **partenariat B2B** (Yango Corporate / Delivery) — accord commercial, délai long.
- **Alternatives locales :** Bolt (confirmé CI), Gozem, Uber — même logique (pas d'API publique simple).
- Fonction V2 : `order_ride(origin, destination)` → deep-link ou appel partenaire.

### 7.6 Courses (Glovo) — 🔴 pas d'API publique
- **Glovo** opère à Abidjan (confirmé, `glovoapp.com/ci`). L'API « Glovo Partners » sert les **partenaires livreurs/commerces**, pas la **commande pour compte de tiers**.
- **Chemins réalistes :** (a) **deep-link** vers Glovo avec panier/enseigne pré-remplie ; (b) **partenariat B2B**.
- Fonction V2 : `order_groceries(items[], store)` → deep-link ou appel partenaire.

> **Conclusion capacité** : seules les capacités 1, 2 (météo/trafic) et 3, 4 (musique/domo, sous condition des comptes/équipements du client) sont des « API à brancher ». Yango et Glovo sont des **intégrations partenaires**, à traiter comme un lot commercial, pas technique.

---

## 8. Le jargon ivoirien — approche

Le ton familier + jargon ivoirien (français de Côte d'Ivoire, « nouchi ») est un **problème de prompt et de données**, pas de code :

1. **Prompt système dédié** : persona (« tonton/tanti sympathique, direct, chaleureux »), lexique (`wôrô-wôrô`, `gbaka`, `ça gaze`, `on est là`, `mougou`, `daba`, `yako`…), règles de reformulation des réponses techniques.
2. **Base de connaissances** : glossaire nouchi/français + exemples de tournures, injectés en contexte (RAG léger).
3. **Garde-fous** : interdire l'argot vulgaire, garder la compréhension universelle, adapter le registre à la situation (commande = plus formel).
4. **Validation** : un petit **jeu de tests de régression vocale** (phrases ivoiriennes types) pour vérifier STT + ton avant chaque release.

---

## 9. Conformité & données

- **RGPD / données personnelles** : la voix est une donnée biométrique. Par défaut, **ne pas stocker** les enregistrements audio ; ne conserver que la transcription (ou rien). Prévoir le **consentement explicite** dans l'espace client.
- **Données de localisation** (itinéraire) et de **domotique** : sensibles → minimisation, suppression, clarté sur l'usage.
- **Paiement** : aucune transaction monétaire directe dans l'assistant en V1/V2 — les courses/covoiturage passent par les apps partenaires (deep-link), donc pas de PCI-DSS à gérer ici. Si un jour on devient « app de commande », le sujet paiement (Orange Money/MTN MoMo/Wave) revient (réutiliser l'expérience FedaPay du checkout).
- **Sécurité ESP32** : chiffrement MQTT (TLS), identifiants d'appairage, authentification serveur (l'ESP32 ne doit accepter que des commandes du serveur légitime).

---

## 10. Estimation des coûts

> ⚠️ Ordres de grandeur indicatifs (nov. 2026), hors développement.

| Poste | V1 (mensuel) | V2 (mensuel) |
|---|---|---|
| ElevenLabs (abonnement) | ~22–99 $/mois | ~99–330 $/mois |
| LLM custom (si Option B) | ~5–50 $/mois | ~50–200 $/mois |
| Météo (Open-Meteo) | 0 | 0 |
| Trafic (Google Maps) | 0 | ~10–100 $/mois (volume) |
| Musique / Domotique | 0 (comptes client) | 0 (comptes client) |
| Broker MQTT + infra (VPS existant) | 0 | ~0–20 $/mois |
| **Coût récurrent** | **~30–150 $/mois** | **~160–650 $/mois** |

**Effort de développement (indicatif, 1 dev) :**
- V1 (front espace client + WebSocket + ElevenLabs + 6 outils simulés) : **~3–5 semaines**.
- V2 (ESP32 audio + appairage + MQTT + météo/trafic réels) : **~6–10 semaines**.
- V2+ (Yango/Glovo deep-link puis partenariat) : **~2–4 semaines** + délai commercial.
- **Spike préalable recommandé** (preuve de faisabilité vocale + accent ivoirien) : **~2–3 jours**.

---

## 11. Risques & mitigations

| Risque | Gravité | Probabilité | Mitigation |
|---|---|---|---|
| STT faible sur l'accent ivoirien / nouchi | Élevée | Moyenne | Spike vocal réel en premier ; repli Deepgram ; prompt de reformulation |
| Latence perçue trop haute | Moyenne | Moyenne | TTS Flash, VAD client, barge-in, LLM rapide |
| Yango/Glovo sans API → promesse non tenue | Élevée | Élevée | V1 = simulation assumée ; V2 = deep-link (pas de fausse promesse « API ») |
| Complexité audio ESP32 (écho, duplex) | Moyenne | Élevée | V2.0 en push-to-talk ; itérer vers full-duplex |
| Domotique/musique dépendent des comptes clients | Moyenne | Élevée | UX claire (« connecte ton compte / tes appareils ») |
| Coût voix qui dérive avec l'usage | Moyenne | Moyenne | Tiers ElevenLabs + quotas par membre ; TTS court |
| RGPD (voix = biométrie) | Élevée | Faible | Pas de stockage audio, consentement explicite |
| Espace membre pas encore implémenté | Moyenne | Certaine | Séquencement : d'abord le socle auth (plan 28/10), puis l'assistant |

---

## 12. Phasage & roadmap

| Phase | Contenu | Livrable clé |
|---|---|---|
| **0 — Spike** (2–3 j) | Preuve vocale ElevenLabs + accent ivoirien, latence, choix Option A/B | Démo 30 s parlée |
| **1 — Socle espace client** | Auth OTP + `showroom_members` + « ajouter une table » (test) | `/compte/tables/[id]` |
| **2 — Assistant V1** | WebSocket vocal, 6 outils *déclarés* simulés, jargon ivoirien, voix de marque | Conversation temps réel fonctionnelle |
| **3 — V2.0 ESP32** | Table physique (ESP32-S3 audio), appairage QR, MQTT TLS, push-to-talk | Table réelle pilotée depuis le serveur |
| **4 — V2.1 outils réels (faciles)** | Météo + itinéraire/trafic réels | 2 outils réels en prod |
| **5 — V2.2 comptes clients** | Musique (Spotify Connect) + domotique (Home Assistant/Matter) | 4 outils réels |
| **6 — V2.3 partenaires** | Yango/Glovo en deep-link, puis négociation B2B | 6 outils réels |

---

## 13. Verdict & recommandations

1. **GO sur la V1** — risque faible, valeur démo + acquisition immédiate, briques matures, infra prête (HTTPS ✅, Supabase ✅, plan espace membre ✅).
2. **Spike vocal d'abord** — le seul inconnu bloquant est la **qualité de la voix en contexte ivoirien** (STT + ton). On le lève en 2–3 jours avant de s'engager sur tout le reste.
3. **Ne pas sur-vendre Yango/Glovo en V2** — les présenter comme des **deep-links** (réels et rapides) et réserver la « commande serveur-à-serveur » à un éventuel partenariat.
4. **Traiter le socle espace membre en prérequis** — l'assistant vit dans l'espace client, qui n'existe pas encore (plan du 28/10/2026 non implémenté).
5. **Garder l'ESP32 comme périphérique audio fin**, toute l'intelligence côté serveur — c'est ce qui rend la V2 maîtrisable et itérative.

---

## 14. Décisions (tranchées le 29/11/2026)

| Question | Décision |
|---|---|
| **Q1 — Voix de marque** | **À trancher plus tard** (pas bloquant). Par défaut au moment de la config : voix chaleureuse neutre, accent ivoirien doux. |
| **Q2 — Option A vs B** | **Option B** (boucle custom : WebSocket ElevenLabs Scribe STT + Flash TTS + notre LLM + notre boucle de function calling). Contrôle total du jargon et des outils simulés. |
| **Q3 — push-to-talk vs full-duplex** | **Full-duplex** visé d'emblée pour la V2 table physique (le barge-in / écho devient le point dur à traiter dès la V2.0). |
| **Q4 — Yango/Glovo** | **Deep-link** validé comme engagement V2 (ouverture de l'app partenaire avec course/commande pré-remplie). Prospection B2B éventuelle en parallèle, non bloquante. |
| **Q5 — Priorité musique/domotique** | **Reste ouverte** (non tranchée). |
| **Q6 — Budget & priorité** | **L'assistant est prioritaire** vs le reste du backlog (perf front, affiliation, groupage). |
