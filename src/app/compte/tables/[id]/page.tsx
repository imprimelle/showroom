"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";

interface TableItem {
  id: string;
  name: string;
  type: string;
  status: string;
  created_at: string;
}

export default function TableDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [table, setTable] = useState<TableItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [claimUrl, setClaimUrl] = useState("");
  const [qrLoading, setQrLoading] = useState(false);
  const [qrError, setQrError] = useState("");

  useEffect(() => {
    fetch("/api/member/tables")
      .then((r) => r.json())
      .then((d) => {
        const found = (d.tables || []).find((t: TableItem) => t.id === id) || null;
        setTable(found);
        setLoading(false);
      })
      .catch(() => {
        setTable(null);
        setLoading(false);
      });
  }, [id]);

  async function generateClaim() {
    setQrLoading(true);
    setQrError("");
    setClaimUrl("");
    try {
      const r = await fetch(`/api/member/tables/${id}/qr`, { method: "POST" });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Impossible de générer le lien");
      setClaimUrl(d.claimUrl);
    } catch (e) {
      setQrError(e instanceof Error ? e.message : "Erreur");
    } finally {
      setQrLoading(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-[var(--color-text-tertiary)]">Chargement…</p>;
  }

  if (!table) {
    return (
      <div className="text-center py-16">
        <p className="text-[var(--color-text-secondary)]">Table introuvable.</p>
        <Link
          href="/compte/tables"
          className="mt-4 inline-block text-sm font-medium text-[var(--color-accent-blue)] hover:underline"
        >
          Retour à mes tables
        </Link>
      </div>
    );
  }

  return (
    <div>
      <nav className="text-sm text-[var(--color-text-tertiary)] mb-4">
        <Link href="/compte" className="hover:text-[var(--color-text-primary)]">
          Espace membre
        </Link>
        <span className="mx-2">/</span>
        <Link href="/compte/tables" className="hover:text-[var(--color-text-primary)]">
          Mes tables
        </Link>
        <span className="mx-2">/</span>
        <span className="text-[var(--color-text-primary)]">{table.name}</span>
      </nav>

      <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)]">{table.name}</h1>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        Table {table.type === "physique" ? "physique" : "virtuelle (test)"}
      </p>

      <div className="mt-6 space-y-4">
        <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-surface-card)] p-4">
          <h2 className="font-semibold text-[var(--color-text-primary)]">Connexion par QR</h2>
          <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
            Générez un lien de connexion : n&apos;importe qui peut scanner et parler à cette table,
            sans compte.
          </p>
          <button
            onClick={generateClaim}
            disabled={qrLoading}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-[var(--color-accent-amber)] px-4 py-2 text-sm font-semibold text-black disabled:opacity-50"
          >
            {qrLoading ? "Génération…" : "Générer un lien de connexion"}
          </button>
          {claimUrl && (
            <div className="mt-4 flex flex-col items-start gap-3">
              <div className="rounded-xl bg-white p-3 border border-[var(--color-border-default)]">
                <QRCodeSVG value={claimUrl} size={168} level="M" />
              </div>
              <p className="text-xs text-[var(--color-text-tertiary)]">
                Scannez ce QR pour connecter un appareil à cette table.
              </p>
              <div className="break-all rounded-lg bg-[var(--color-bg-tertiary)] p-3 text-xs text-[var(--color-text-secondary)]">
                {claimUrl}
              </div>
            </div>
          )}
          {qrError && <p className="mt-2 text-sm text-[var(--color-error)]">{qrError}</p>}
        </div>

        <div>
          <Link
            href={`/t/${id}`}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--color-text-primary)] px-4 py-2 text-sm font-semibold text-white"
          >
            Ouvrir la conversation
          </Link>
        </div>
      </div>
    </div>
  );
}
