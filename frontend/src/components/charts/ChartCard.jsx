function ChartCard({ title, subtitle, loading, error, isEmpty, children }) {
  return (
    <div className="glass rounded-2xl p-6 shadow-sm">
      <div className="mb-4">
        <h3 className="text-base font-semibold text-slate-900 dark:text-white">
          {title}
        </h3>
        {subtitle ? (
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
            {subtitle}
          </p>
        ) : null}
      </div>

      {loading ? (
        <div className="flex h-72 items-center justify-center">
          <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
        </div>
      ) : error ? (
        <div className="flex h-72 items-center justify-center rounded-xl border border-rose-200/70 bg-rose-50/60 px-4 text-center text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
          {error}
        </div>
      ) : isEmpty ? (
        <div className="flex h-72 items-center justify-center rounded-xl border border-dashed border-slate-200 px-4 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
          No data yet – add an application to see charts
        </div>
      ) : (
        <div className="h-72 w-full min-w-0">{children}</div>
      )}
    </div>
  );
}

export default ChartCard;
