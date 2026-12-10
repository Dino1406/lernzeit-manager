export function AuthShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="text-3xl">⏱</div>
          <h1 className="mt-2 text-xl font-bold">Lernzeit-Manager</h1>
          <p className="muted">{title}</p>
        </div>
        <div className="card">{children}</div>
      </div>
    </main>
  );
}
