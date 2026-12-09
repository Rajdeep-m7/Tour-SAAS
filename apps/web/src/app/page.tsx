export default function HomePage() {
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-2xl font-bold">Tour SaaS</h1>
      <p className="mt-2 text-slate-600">
        The web app is running. API health is at{' '}
        <a className="text-blue-700 underline" href="/api/health">
          /api/health
        </a>
        .
      </p>
    </main>
  );
}
