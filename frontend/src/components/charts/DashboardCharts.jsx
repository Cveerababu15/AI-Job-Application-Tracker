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

function DashboardCharts({ statusState, timelineState, matchState, summaryState }) {
  const [fallbackStatus, setFallbackStatus] = useState({ data: [], loading: true, error: null });
  const [fallbackTimeline, setFallbackTimeline] = useState({ data: [], loading: true, error: null });
  const [fallbackMatch, setFallbackMatch] = useState({ data: [], loading: true, error: null });
  const [fallbackSummary, setFallbackSummary] = useState({ data: null, loading: true, error: null });

  const hasControlledProps = Boolean(
    statusState && timelineState && matchState && summaryState
  );

  useEffect(() => {
    if (hasControlledProps) return undefined;
    let cancelled = false;

    const loadStats = async () => {
      const [statusRes, timelineRes, matchRes, summaryRes] = await Promise.allSettled([
        getStatusStats(),
        getTimelineStats("12w"),
        getMatchScoreStats(),
        getSummaryStats(),
      ]);

      if (cancelled) return;

      setFallbackStatus(
        statusRes.status === "fulfilled"
          ? { data: statusRes.value.data, loading: false, error: null }
          : { data: [], loading: false, error: getErrorMessage(statusRes.reason, "Failed to load status chart.") }
      );

      setFallbackTimeline(
        timelineRes.status === "fulfilled"
          ? { data: timelineRes.value.data, loading: false, error: null }
          : { data: [], loading: false, error: getErrorMessage(timelineRes.reason, "Failed to load timeline chart.") }
      );

      setFallbackMatch(
        matchRes.status === "fulfilled"
          ? { data: matchRes.value.data, loading: false, error: null }
          : { data: [], loading: false, error: getErrorMessage(matchRes.reason, "Failed to load match score chart.") }
      );

      setFallbackSummary(
        summaryRes.status === "fulfilled"
          ? { data: summaryRes.value.data, loading: false, error: null }
          : { data: null, loading: false, error: getErrorMessage(summaryRes.reason, "Failed to load stats summary.") }
      );
    };

    loadStats();

    return () => {
      cancelled = true;
    };
  }, [hasControlledProps]);

  const resolvedStatus = statusState || fallbackStatus;
  const resolvedTimeline = timelineState || fallbackTimeline;
  const resolvedMatch = matchState || fallbackMatch;
  const resolvedSummary = summaryState || fallbackSummary;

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
        data={resolvedSummary.data}
        loading={resolvedSummary.loading}
        error={resolvedSummary.error}
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <StatusBarChart
          data={resolvedStatus.data}
          loading={resolvedStatus.loading}
          error={resolvedStatus.error}
        />
        <ApplicationsTimelineChart
          data={resolvedTimeline.data}
          loading={resolvedTimeline.loading}
          error={resolvedTimeline.error}
        />
        <div className="lg:col-span-2">
          <MatchScoreChart
            data={resolvedMatch.data}
            loading={resolvedMatch.loading}
            error={resolvedMatch.error}
          />
        </div>
      </div>
    </section>
  );
}

export default DashboardCharts;
