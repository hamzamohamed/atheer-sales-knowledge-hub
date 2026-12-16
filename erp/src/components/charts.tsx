"use client";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";

const COLORS = ["#1f3d72", "#1aa6c0", "#5fd3b5", "#5b8ad6", "#9be3d0", "#7c6fd6", "#f2a65a", "#94a3b8"];

export function BarSeries({ data, dataKey, nameKey, color = "#1aa6c0", money }: { data: Record<string, string | number>[]; dataKey: string; nameKey: string; color?: string; money?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey={nameKey} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} reversed={typeof document !== "undefined" && document.dir === "rtl"} />
        <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={60} orientation={typeof document !== "undefined" && document.dir === "rtl" ? "right" : "left"} />
        <Tooltip
          formatter={(v) => (money ? `${Number(v).toLocaleString("en", { maximumFractionDigits: 0 })} SAR` : String(v))}
          contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }}
        />
        <Bar dataKey={dataKey} fill={color} radius={[8, 8, 0, 0]} maxBarSize={44} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function Donut({ data }: { data: { name: string; value: number }[] }) {
  if (!data.length) return <p className="py-16 text-center text-sm text-muted-foreground">—</p>;
  return (
    <ResponsiveContainer width="100%" height={240}>
      <PieChart>
        <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={85} paddingAngle={2} isAnimationActive={false}>
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Pie>
        <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => <span style={{ color: "var(--foreground)" }}>{v}</span>} />
      </PieChart>
    </ResponsiveContainer>
  );
}
