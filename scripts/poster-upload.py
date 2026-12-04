#!/usr/bin/env python3
"""Génère et référence les posters des slides vidéo du hero."""
import json, re, urllib.request, sys, psycopg2

# 1. Lire la service role key depuis le docker-compose
key = None
for line in open("/opt/showroom/docker-compose.yml"):
    m = re.search(r"SUPABASE_SERVICE_ROLE_KEY=(\S+)", line)
    if m:
        key = m.group(1).strip()
        break
if not key:
    print("ERREUR: clé non trouvée"); sys.exit(1)

# 2. Upload des posters vers le bucket images (chemin public/)
STORAGE_UPLOAD = "https://yqioyfuxviiximembver.supabase.co/storage/v1/object/images/public"
videos = {
    "c46c1730-6505-42dc-aaf9-36264e2b1a80": "hero-poster-c46c1730",
    "ad4c3d38-ce0b-4065-8443-9ba412a44550": "hero-poster-ad4c3d38",
    "5233e826-189e-4d41-ae76-63f640202506": "hero-poster-5233e826",
    "b166ed54-97d3-4ac5-bac0-48e7f3a29ea3": "hero-poster-b166ed54",
}
poster_urls = {}
for vid, name in videos.items():
    path = f"/tmp/posters/{vid}.jpg"
    try:
        data = open(path, "rb").read()
    except FileNotFoundError:
        print(f"SKIP {name}: fichier manquant"); continue
    req = urllib.request.Request(f"{STORAGE_UPLOAD}/{name}.jpg", data=data, method="POST")
    req.add_header("Authorization", f"Bearer {key}")
    req.add_header("Content-Type", "image/jpeg")
    req.add_header("x-upsert", "true")
    try:
        urllib.request.urlopen(req, timeout=60)
        u = f"https://yqioyfuxviiximembver.supabase.co/storage/v1/object/public/images/public/{name}.jpg"
        poster_urls[vid] = u
        print(f"OK upload {name}")
    except Exception as e:
        print(f"ERREUR upload {name}: {e}")

if not poster_urls:
    print("Aucun poster uploadé, abandon"); sys.exit(1)

# 3. Mettre à jour showcase_settings.hero.slides[].poster
pwd = open("/root/.supabase-db-password").read().strip()
conn = psycopg2.connect(
    host="db.yqioyfuxviiximembver.supabase.co", port=6543, user="postgres",
    password=pwd, dbname="postgres", connect_timeout=10, sslmode="require",
)
conn.autocommit = True
cur = conn.cursor()
cur.execute("SELECT data FROM showcase_settings WHERE id=1")
row = cur.fetchone()
raw = row[0] if row else None
data = json.loads(raw) if isinstance(raw, str) else (raw or {})
hero = data.get("hero") or {}
slides = hero.get("slides") or []
updated = 0
for s in slides:
    vid = (s.get("url") or "").split("/")[-1].replace(".mp4", "")
    if vid in poster_urls:
        s["poster"] = poster_urls[vid]
        updated += 1
hero["slides"] = slides
data["hero"] = hero
cur.execute("UPDATE showcase_settings SET data=%s::jsonb WHERE id=1", (json.dumps(data),))
print(f"DB mise à jour: {updated} posters référencés")
conn.close()
print(json.dumps(poster_urls, indent=2, ensure_ascii=False))
