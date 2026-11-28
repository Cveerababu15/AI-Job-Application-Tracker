import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "../../hooks/useTheme.js";
import ChartCard from "./ChartCard.jsx";

const STATUS_COLORS = {
  Applied: "#6366f1",
  Interviewing: "#f59e0b",
  Offered: "#10b981",
  Rejected: "#f43f5e",
};

function StatusBarChart({ data, loading, error }) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const rows = Array.isArray(data) ? data : [];
  const isEmpty = rows.length === 0 || rows.every((item) => item.count === 0);

  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "#334155" : "#e2e8f0";

  return (
    <ChartCard
      title="Applications by status"
      subtitle="Current distribution across your pipeline"
      loading={loading}
      error={error}
      isEmpty={isEmpty}
    >
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={rows} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
          <XAxis
            dataKey="status"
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
            cursor={{ fill: isDark ? "rgba(148, 163, 184, 0.08)" : "rgba(99, 102, 241, 0.06)" }}
            contentStyle={{
              backgroundColor: isDark ? "#0f172a" : "#ffffff",
              borderColor: isDark ? "#334155" : "#e2e8f0",
              borderRadius: "0.75rem",
              color: isDark ? "#f1f5f9" : "#0f172a",
              fontSize: "0.875rem",
            }}
          />
          <Bar dataKey="count" name="Applications" radius={[8, 8, 0, 0]} maxBarSize={52}>
            {rows.map((entry) => (
              <Cell
                key={entry.status}
                fill={STATUS_COLORS[entry.status] || "#6366f1"}
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export default StatusBarChart;
