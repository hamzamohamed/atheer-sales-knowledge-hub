"use client";
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from "recharts";

const COLORS = ["#1b3a4b", "#b08a55", "#2e7d6b", "#5b7fa6", "#c0392b", "#8e6bb0", "#d39e3a", "#7a8a99"];

export function BarSeries({ data, dataKey, nameKey, color = "#b08a55", money }: { data: Record<string, string | number>[]; dataKey: string; nameKey: string; color?: string; money?: boolean }) {
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 8, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey={nameKey} tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} reversed={typeof document !== "undefined" && document.dir === "rtl"} />
        <YAxis tick={{ fontSize: 11, fill: "var(--muted-foreground)" }} width={60} orientation={typeof document !== "undefined" && document.dir === "rtl" ? "right" : "left"} />
        <Tooltip
          formatter={(v) => (money ? `${Number(v).toLocaleString("en", { maximumFractionDigits: 0 })} SAR` : String(v))}
          contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }}
        />
        <Bar dataKey={dataKey} fill={color} radius={[4, 4, 0, 0]} isAnimationActive={false} />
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
        <Tooltip contentStyle={{ background: "var(--card)", border: "1px solid var(--border)", borderRadius: 8, fontSize: 12 }} />
        <Legend wrapperStyle={{ fontSize: 12 }} />
      </PieChart>
    </ResponsiveContainer>
  );
}
