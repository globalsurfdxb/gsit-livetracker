"use client";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

interface Row {
  name: string;
  approved: number;
  isOptional: boolean;
}

/** Approved pages per stage — single series, so no legend; the card title names it. */
export function StageCompletionChart({ data, total }: { data: Row[]; total: number }) {
  const rows = data.map((d) => ({ ...d, label: d.isOptional ? `${d.name} (opt.)` : d.name }));
  return (
    <div className="h-[260px] w-full" role="img" aria-label="Approved pages per stage">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 24, bottom: 4, left: 8 }} barCategoryGap={6}>
          <CartesianGrid horizontal={false} stroke="var(--chart-grid)" />
          <XAxis
            type="number"
            domain={[0, Math.max(total, 1)]}
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            axisLine={{ stroke: "var(--chart-axis)" }}
            tickLine={false}
            allowDecimals={false}
          />
          <YAxis
            type="category"
            dataKey="label"
            width={110}
            tick={{ fill: "var(--foreground)", fontSize: 12 }}
            axisLine={false}
            tickLine={false}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            contentStyle={{
              background: "var(--popover)",
              border: "1px solid var(--border)",
              borderRadius: 8,
              color: "var(--popover-foreground)",
              fontSize: 12,
            }}
            formatter={(v) => [`${v} of ${total} pages (${total ? Math.round((Number(v) / total) * 100) : 0}%)`, "Approved"]}
          />
          <Bar dataKey="approved" fill="var(--st-ready)" radius={[0, 4, 4, 0]} maxBarSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
