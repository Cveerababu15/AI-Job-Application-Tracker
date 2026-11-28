import { useEffect, useState } from "react";
import {
  getMatchScoreStats,
  getStatusStats,
  getSummaryStats,
  getTimelineStats,
} from "../../services/stats.js";
import ApplicationsTimelineChart from "./ApplicationsTimelineChart.jsx";
import MatchScoreChart from "./MatchScoreChart.jsx";
import StatsSummaryCards from "./StatsSummaryCards.jsx";
import StatusBarChart from "./StatusBarChart.jsx";

function getErrorMessage(reason, fallback) {
  return reason?.response?.data?.message || reason?.message || fallback;
}

function DashboardCharts() {
  const [statusState, setStatusState] = useState({ data: [], loading: true, error: null });
  const [timelineState, setTimelineState] = useState({ data: [], loading: true, error: null });
  const [matchState, setMatchState] = useState({ data: [], loading: true, error: null });
  const [summaryState, setSummaryState] = useState({ data: null, loading: true, error: null });

  useEffect(() => {
    let cancelled = false;

    const loadStats = async () => {
      const [statusRes, timelineRes, matchRes, summaryRes] = await Promise.allSettled([
        getStatusStats(),
        getTimelineStats("12w"),
        getMatchScoreStats(),
        getSummaryStats(),
      ]);

      if (cancelled) return;

      setStatusState(
        statusRes.status === "fulfilled"
          ? { data: statusRes.value.data, loading: false, error: null }
          : { data: [], loading: false, error: getErrorMessage(statusRes.reason, "Failed to load status chart.") }
      );

      setTimelineState(
        timelineRes.status === "fulfilled"
          ? { data: timelineRes.value.data, loading: false, error: null }
          : { data: [], loading: false, error: getErrorMessage(timelineRes.reason, "Failed to load timeline chart.") }
      );

      setMatchState(
        matchRes.status === "fulfilled"
          ? { data: matchRes.value.data, loading: false, error: null }
          : { data: [], loading: false, error: getErrorMessage(matchRes.reason, "Failed to load match score chart.") }
      );

      setSummaryState(
        summaryRes.status === "fulfilled"
          ? { data: summaryRes.value.data, loading: false, error: null }
          : { data: null, loading: false, error: getErrorMessage(summaryRes.reason, "Failed to load stats summary.") }
      );
    };

    loadStats();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="mt-12 space-y-6">
      <div>
        <h2 className="text-xl font-bold tracking-tight text-slate-900 dark:text-white">
          Analytics
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
          Visual breakdown of your applications and resume match scores.
        </p>
      </div>

      <StatsSummaryCards
        data={summaryState.data}
        loading={summaryState.loading}
        error={summaryState.error}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StatusBarChart
          data={statusState.data}
          loading={statusState.loading}
          error={statusState.error}
        />
        <ApplicationsTimelineChart
          data={timelineState.data}
          loading={timelineState.loading}
          error={timelineState.error}
        />
        <div className="lg:col-span-2">
          <MatchScoreChart
            data={matchState.data}
            loading={matchState.loading}
            error={matchState.error}
          />
        </div>
      </div>
    </section>
  );
}

export default DashboardCharts;
