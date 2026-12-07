import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useTheme } from "../../hooks/useTheme.js";
import ChartCard from "./ChartCard.jsx";

function truncateLabel(text, maxLength = 24) {
  if (!text) return "";
  return text.length > maxLength ? `${text.slice(0, maxLength).trimEnd()}…` : text;
}

function MatchScoreChart({ data, loading, error }) {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const rawRows = Array.isArray(data) ? data : [];
  const rows = rawRows.map((item) => ({
    ...item,
    label: `${item.company} – ${item.role}`,
  }));
  const isEmpty = rows.length === 0;

  const axisColor = isDark ? "#94a3b8" : "#64748b";
  const gridColor = isDark ? "#334155" : "#e2e8f0";

  return (
    <ChartCard
      title="Top ATS match scores"
      subtitle="Highest resume match scores (up to 10)"
      loading={loading}
      error={error}
      isEmpty={isEmpty}
    >
      <ResponsiveContainer width="100%" height={280}>
        <BarChart
          data={rows}
          layout="vertical"
          margin={{ top: 4, right: 20, left: 8, bottom: 4 }}
        >
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            tick={{ fill: axisColor, fontSize: 12 }}
            axisLine={{ stroke: gridColor }}
            tickLine={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={150}
            tickFormatter={(value) => truncateLabel(value, 22)}
            tick={{ fill: axisColor, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            formatter={(value) => [`${value}%`, "Match Score"]}
            contentStyle={{
              backgroundColor: isDark ? "#0f172a" : "#ffffff",
              borderColor: isDark ? "#334155" : "#e2e8f0",
              borderRadius: "0.75rem",
              color: isDark ? "#f1f5f9" : "#0f172a",
              fontSize: "0.875rem",
            }}
          />
          <Bar
            dataKey="score"
            name="Match Score"
            fill="#8b5cf6"
            radius={[0, 8, 8, 0]}
            maxBarSize={24}
          />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  );
}

export default MatchScoreChart;
