export default function App() {
  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="max-w-md rounded-xl border border-slate-800 bg-slate-900 p-8 text-center shadow-lg">
        <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-400">
          <span className="h-2 w-2 rounded-full bg-emerald-400" />
          Scaffold Ready
        </span>
        <h1 className="mt-4 text-2xl font-semibold tracking-tight text-white">
          Webhook Sentinel
        </h1>
        <p className="mt-2 text-sm text-slate-400">
          API uptime monitoring and webhook debugger/replay dashboard.
        </p>
      </div>
    </main>
  );
}
