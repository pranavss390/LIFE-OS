export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-lg border border-dashed border-gold/15 px-4 py-6 text-center font-serif text-sm italic text-parchment-muted">
      {children}
    </p>
  );
}
