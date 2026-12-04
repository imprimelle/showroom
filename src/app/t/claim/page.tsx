import { redirect } from "next/navigation";

/**
 * /t/claim — point d'entrée du QR. Si `table` + `c` sont présents, redirige vers
 * l'API qui consomme le jeton et pose la session. Sinon affiche une erreur douce.
 */
export default async function ClaimPage({
  searchParams,
}: {
  searchParams: Promise<{ table?: string; c?: string; error?: string }>;
}) {
  const { table, c, error } = await searchParams;

  if (!error && table && c) {
    redirect(`/api/tables/claim?table=${encodeURIComponent(table)}&c=${encodeURIComponent(c)}`);
  }

  return (
    <div className="flex min-h-[60vh] items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-2xl font-bold text-[var(--color-text-primary)]">
          Lien de connexion invalide
        </h1>
        <p className="mt-3 text-sm text-[var(--color-text-secondary)]">
          Ce lien a expiré ou a déjà été utilisé. Demandez un nouveau QR code à votre table.
        </p>
      </div>
    </div>
  );
}
