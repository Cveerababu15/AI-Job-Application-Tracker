function StatsSummaryCards({ data, loading, error }) {
  if (loading) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        {Array.from({ length: 5 }).map((_, idx) => (
          <div
            key={idx}
            className="glass h-24 animate-pulse rounded-2xl p-4"
          />
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-rose-200/70 bg-rose-50/60 px-4 py-3 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
        {error}
      </div>
    );
  }

  const hasData =
    data &&
    (data.total > 0 ||
      data.averageMatchScore !== null);

  if (!hasData) {
    return (
      <div className="glass rounded-2xl p-5 text-center text-sm text-slate-500 dark:text-slate-400">
        No data yet – add an application to see charts
      </div>
    );
  }

  const items = [
    { label: "Total", value: data.total ?? 0 },
    { label: "Interviews", value: data.interviews ?? 0 },
    { label: "Offers", value: data.offers ?? 0 },
    { label: "Rejected", value: data.rejected ?? 0 },
    {
      label: "Avg ATS Score",
      value:
        data.averageMatchScore !== null && data.averageMatchScore !== undefined
          ? `${data.averageMatchScore}%`
          : "—",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
      {items.map((item) => (
        <div key={item.label} className="glass rounded-2xl p-4 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
            {item.label}
          </p>
          <p className="mt-1.5 text-2xl font-bold tabular-nums text-slate-900 dark:text-white">
            {item.value}
          </p>
        </div>
      ))}
    </div>
  );
}

export default StatsSummaryCards;
