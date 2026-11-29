"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Plus, Sparkles } from "lucide-react";

interface TableItem {
  id: string;
  name: string;
  type: string;
  status: string;
  created_at: string;
}

export default function TablesPage() {
  const router = useRouter();
  const [tables, setTables] = useState<TableItem[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/member/tables")
      .then((r) => r.json())
      .then((d) => setTables(d.tables || []))
      .catch(() => setTables([]));
  }, []);

  async function addTable() {
    setAdding(true);
    setError("");
    try {
      const r = await fetch("/api/member/tables", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const d = await r.json();
      if (!r.ok) {
        setError(d.error || "Impossible d'ajouter une table.");
        return;
      }
      router.push(`/compte/tables/${d.table.id}`);
    } catch {
      setError("Impossible d'ajouter une table.");
    } finally {
      setAdding(false);
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-4">
        <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)]">Mes tables</h1>
        <button
          onClick={addTable}
          disabled={adding}
          className="inline-flex items-center gap-2 rounded-full border border-[var(--color-border-strong)] px-4 py-2 text-sm font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-tertiary)] disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          {adding ? "Ajout…" : "Ajouter une table"}
        </button>
      </div>

      {error && <p className="mt-3 text-sm text-[var(--color-error)]">{error}</p>}

      {!tables ? (
        <p className="mt-4 text-sm text-[var(--color-text-tertiary)]">Chargement…</p>
      ) : tables.length === 0 ? (
        <div className="mt-8 text-center py-16">
          <Sparkles className="w-10 h-10 text-[var(--color-text-tertiary)] mx-auto mb-3" />
          <p className="text-[var(--color-text-secondary)]">Aucune table pour le moment.</p>
          <p className="mt-1 text-sm text-[var(--color-text-tertiary)]">
            Ajoutez une table pour commencer à discuter avec votre assistant.
          </p>
        </div>
      ) : (
        <ul className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {tables.map((t) => (
            <li key={t.id}>
              <Link
                href={`/compte/tables/${t.id}`}
                className="block rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-surface-card)] p-5 hover:shadow-md transition-shadow"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-semibold text-[var(--color-text-primary)]">{t.name}</h2>
                  <span className="rounded-full bg-[var(--color-accent-amber)]/15 text-[var(--color-accent-amber)] px-2.5 py-1 text-xs font-semibold capitalize">
                    {t.type === "physique" ? "Physique" : "Virtuelle"}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[var(--color-text-tertiary)]">
                  Ajoutée le{" "}
                  {new Date(t.created_at).toLocaleDateString("fr-FR", {
                    day: "2-digit",
                    month: "long",
                    year: "numeric",
                  })}
                </p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-[var(--color-accent-blue)]">
                  Ouvrir
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
