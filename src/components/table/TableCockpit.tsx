"use client";

import { useCallback, useEffect, useState } from "react";
import { Power, Lightbulb, Volume2, Wand2 } from "lucide-react";

/** État du cockpit — source de vérité projetée (voir /api/tables/[id]/state). */
interface TableState {
  power: boolean;
  brightness: number;
  scene: string;
  volume: number;
}

const SCENES: { id: string; label: string }[] = [
  { id: "DEFAULT", label: "Par défaut" },
  { id: "AMBIANT", label: "Ambiant" },
  { id: "LECTURE", label: "Lecture" },
  { id: "FETE", label: "Fête" },
  { id: "DETENTE", label: "Détente" },
];

export default function TableCockpit({ tableId }: { tableId: string }) {
  const [state, setState] = useState<TableState | null>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch(`/api/tables/${tableId}/state`)
      .then((r) => {
        if (!r.ok) throw new Error("unauthorized");
        return r.json();
      })
      .then((d) => setState(d.state))
      .catch(() => setError("Impossible de charger les réglages."));
  }, [tableId]);

  const patch = useCallback(
    async (partial: Partial<TableState>) => {
      if (!state) return;
      const optimistic = { ...state, ...partial };
      setState(optimistic);
      setSaving(true);
      setError("");
      try {
        const r = await fetch(`/api/tables/${tableId}/state`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(partial),
        });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Échec de la mise à jour");
        setState(d.state);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Échec de la mise à jour");
      } finally {
        setSaving(false);
      }
    },
    [state, tableId]
  );

  if (error && !state) {
    return <p className="text-sm text-[var(--color-text-tertiary)]">{error}</p>;
  }
  if (!state) {
    return <p className="text-sm text-[var(--color-text-tertiary)]">Chargement des réglages…</p>;
  }

  return (
    <div className="rounded-2xl border border-[var(--color-border-default)] bg-[var(--color-surface-card)] p-5 space-y-5">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Wand2 className="w-5 h-5 text-[var(--color-accent-amber)]" />
          <h2 className="font-semibold text-[var(--color-text-primary)]">Réglages de la table</h2>
        </div>
        <button
          onClick={() => patch({ power: !state.power })}
          aria-pressed={state.power}
          className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
            state.power
              ? "bg-[var(--color-accent-amber)]/15 text-[var(--color-accent-amber)]"
              : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-tertiary)]"
          }`}
        >
          <Power className="w-3.5 h-3.5" />
          {state.power ? "Allumée" : "Éteinte"}
        </button>
      </div>

      {/* Luminosité */}
      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-secondary)]">
          <Lightbulb className="w-4 h-4" />
          Luminosité — {state.brightness}%
        </label>
        <input
          type="range"
          min={0}
          max={100}
          value={state.brightness}
          disabled={!state.power}
          onChange={(e) => patch({ brightness: Number(e.target.value) })}
          onMouseUp={(e) => patch({ brightness: Number((e.target as HTMLInputElement).value) })}
          className="mt-2 w-full accent-[var(--color-accent-amber)] disabled:opacity-40"
        />
      </div>

      {/* Volume */}
      <div>
        <label className="flex items-center gap-2 text-sm font-medium text-[var(--color-text-secondary)]">
          <Volume2 className="w-4 h-4" />
          Volume — {state.volume}%
        </label>
        <input
          type="range"
          min={0}
          max={100}
          value={state.volume}
          onChange={(e) => patch({ volume: Number(e.target.value) })}
          onMouseUp={(e) => patch({ volume: Number((e.target as HTMLInputElement).value) })}
          className="mt-2 w-full accent-[var(--color-accent-amber)]"
        />
      </div>

      {/* Scènes */}
      <div>
        <span className="text-sm font-medium text-[var(--color-text-secondary)]">Scène</span>
        <div className="mt-2 flex flex-wrap gap-2">
          {SCENES.map((s) => (
            <button
              key={s.id}
              onClick={() => patch({ scene: s.id })}
              disabled={!state.power}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40 ${
                state.scene === s.id
                  ? "bg-[var(--color-accent-amber)] text-black"
                  : "bg-[var(--color-bg-tertiary)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-tertiary)]"
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>
      </div>

      {saving && (
        <p className="text-xs text-[var(--color-text-tertiary)]">Enregistrement…</p>
      )}
      {error && <p className="text-xs text-[var(--color-error)]">{error}</p>}
    </div>
  );
}
