"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import TableVoiceAssistant from "@/components/assistant/TableVoiceAssistant";
import TableCockpit from "@/components/table/TableCockpit";

interface TableInfo {
  id: string;
  name: string;
  type: string;
  status: string;
  member_id: string | null;
  owner_label: string | null;
}

export default function TableControlPage() {
  const { id } = useParams<{ id: string }>();
  const [table, setTable] = useState<TableInfo | null>(null);
  const [linked, setLinked] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    fetch(`/api/tables/${id}`)
      .then((r) => {
        if (!r.ok) throw new Error("unauthorized");
        return r.json();
      })
      .then((d) => {
        setTable(d.table);
        const alreadyLinked = Boolean(d.table?.member_id);
        setLinked(alreadyLinked);
        if (!alreadyLinked) {
          // Tentative d'auto-lien : réussit si une session membre est présente.
          fetch(`/api/tables/${id}/link-google`, { method: "POST" })
            .then((r) => r.json())
            .then((res) => {
              if (res.success) setLinked(true);
            })
            .catch(() => {});
        }
      })
      .catch(() => setError("Table introuvable ou accès refusé."));
  }, [id]);

  async function linkGoogle() {
    window.location.href = `/api/member/oauth/google?next=/t/${id}`;
  }

  if (error) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-[var(--color-text-secondary)]">{error}</p>
      </div>
    );
  }

  if (!table) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-[var(--color-text-tertiary)]">Chargement…</p>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl px-4 py-8">
      <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)]">
        {table.name}
      </h1>
      <p className="mt-1 text-sm text-[var(--color-text-secondary)]">
        Table {table.type === "physique" ? "physique" : "virtuelle (test)"}
        {table.owner_label ? ` · ${table.owner_label}` : ""}
      </p>

      {!linked && (
        <div className="mt-4 rounded-2xl border border-[var(--color-border-default)] p-4">
          <p className="text-sm text-[var(--color-text-secondary)]">
            Liez un compte pour retrouver cette table depuis un autre appareil.
          </p>
          <button
            onClick={linkGoogle}
            className="mt-3 inline-flex items-center gap-2 rounded-full bg-[var(--color-text-primary)] px-4 py-2 text-sm font-semibold text-white"
          >
            Continuer avec Google
          </button>
        </div>
      )}

      <div className="mt-6 space-y-6">
        <TableCockpit tableId={id} />
        <TableVoiceAssistant tableId={id} />
      </div>
    </div>
  );
}
