import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "../../hooks/useTheme.js";
import ChartCard from "./ChartCard.jsx";

function ApplicationsTimelineChart({ data, loading, error }) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const rows = Array.isArray(data) ? data : [];
  const isEmpty = rows.length === 0 || rows.every((item) => item.count === 0);

  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "#334155" : "#e2e8f0";

  return (
    <ChartCard
      title="Applications over time"
      subtitle="Weekly application activity (last 12 weeks)"
      loading={loading}
      error={error}
      isEmpty={isEmpty}
    >
      <ResponsiveContainer width="100%" height={280}>
        <LineChart data={rows} margin={{ top: 8, right: 16, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
          <XAxis
            dataKey="week"
            tick={{ fill: axisColor, fontSize: 12 }}
            axisLine={{ stroke: gridColor }}
            tickLine={false}
          />
          <YAxis
            allowDecimals={false}
            tick={{ fill: axisColor, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: isDark ? "#0f172a" : "#ffffff",
              borderColor: isDark ? "#334155" : "#e2e8f0",
              borderRadius: "0.75rem",
              color: isDark ? "#f1f5f9" : "#0f172a",
              fontSize: "0.875rem",
            }}
          />
          <Line
            type="monotone"
            dataKey="count"
            name="Applications"
            stroke="#6366f1"
            strokeWidth={2.5}
            dot={{ r: 3.5, fill: "#6366f1", strokeWidth: 0 }}
            activeDot={{ r: 5.5, fill: "#4f46e5" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export default ApplicationsTimelineChart;
