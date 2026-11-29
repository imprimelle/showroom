"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { Sparkles } from "lucide-react";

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

      <div className="mt-8 rounded-2xl border border-dashed border-[var(--color-border-strong)] bg-[var(--color-bg-secondary)] p-8 text-center">
        <Sparkles className="w-10 h-10 text-[var(--color-accent-amber)] mx-auto mb-3" />
        <h2 className="font-semibold text-[var(--color-text-primary)]">L'assistant vocal arrive bientôt</h2>
        <p className="mt-2 text-sm text-[var(--color-text-secondary)] max-w-md mx-auto">
          Votre table est prête. La conversation vocale (Phase 2) sera branchée ici : parlez à votre
          table, elle vous répondra en français avec le jargon ivoirien.
        </p>
      </div>
    </div>
  );
}
