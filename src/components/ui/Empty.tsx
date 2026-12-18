export function Empty({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded border border-dashed border-parchment/15 px-4 py-6 text-center text-sm text-parchment-muted">
      {children}
    </p>
  );
}
