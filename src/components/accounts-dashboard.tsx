"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BarChart3,
  FileText,
  Loader2,
  PieChart,
  RefreshCw,
  TrendingDown,
  Wallet,
} from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  accountsApi,
  type AccountsDashboardData,
  type AccountsDashboardPeriod,
  type FinancialReportLine,
} from "@/lib/api";
import { useCurrency } from "@/contexts/currency-context";
import { cn } from "@/lib/utils";

const PERIOD_OPTIONS: { value: AccountsDashboardPeriod; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This week" },
  { value: "month", label: "This month" },
  { value: "quarter", label: "This quarter" },
  { value: "year", label: "This year" },
];

const MONEY_IN_COLOR = "#4fd1a5";
const MONEY_OUT_COLOR = "#f5b942";
const LOSS_COLOR = "#f87171";

const trendChartConfig = {
  revenue: { label: "Revenue", color: MONEY_IN_COLOR },
  expenses: { label: "Expenses", color: MONEY_OUT_COLOR },
} satisfies ChartConfig;

type MoneyFormatter = (value: number) => string;

function useIndianMoney(currency: string) {
  return useMemo(() => {
    const full = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 0,
    });
    const compact = new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      notation: "compact",
      maximumFractionDigits: 1,
    });
    return {
      full: (value: number) => full.format(value),
      compact: (value: number) => compact.format(value),
    };
  }, [currency]);
}

const percentFormat = new Intl.NumberFormat("en-IN", {
  maximumFractionDigits: 1,
});

/** Percent change, or null when there is nothing to compare against. */
function percentChange(current: number, previous: number): number | null {
  if (previous === 0) return null;
  return ((current - previous) / Math.abs(previous)) * 100;
}

function parseIsoDate(value: string): Date {
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function formatPreviousRange(start: string | null, end: string | null): string {
  if (!start || !end) return "the previous period";
  const s = parseIsoDate(start);
  const e = parseIsoDate(end);
  const month = (d: Date) => d.toLocaleDateString("en-IN", { month: "short" });
  const yearSuffix =
    e.getFullYear() !== new Date().getFullYear() ? ` ${e.getFullYear()}` : "";
  if (start === end) return `${e.getDate()} ${month(e)}${yearSuffix}`;
  if (s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth()) {
    return `${s.getDate()}–${e.getDate()} ${month(e)}${yearSuffix}`;
  }
  if (s.getFullYear() === e.getFullYear()) {
    return `${s.getDate()} ${month(s)} – ${e.getDate()} ${month(e)}${yearSuffix}`;
  }
  return `${s.getDate()} ${month(s)} ${s.getFullYear()} – ${e.getDate()} ${month(e)} ${e.getFullYear()}`;
}

function SummaryItem({
  label,
  value,
  valueColor,
  loading,
  children,
  className,
}: {
  label: string;
  value: string;
  valueColor?: string;
  loading: boolean;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 space-y-1.5 p-4 sm:p-6", className)}>
      <p className="text-xs font-medium text-muted-foreground sm:text-sm">
        {label}
      </p>
      {loading ? (
        <>
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3.5 w-36" />
        </>
      ) : (
        <>
          <p
            className="truncate text-xl font-semibold tabular-nums sm:text-2xl"
            style={valueColor ? { color: valueColor } : undefined}
          >
            {value}
          </p>
          <div className="text-xs leading-snug text-muted-foreground">
            {children}
          </div>
        </>
      )}
    </div>
  );
}

function PeriodChange({
  current,
  previous,
  noun,
  higherIsBetter,
  rangeLabel,
}: {
  current: number;
  previous: number;
  noun: string;
  higherIsBetter: boolean;
  rangeLabel: string;
}) {
  const change = percentChange(current, previous);
  if (change === null) {
    return current === 0 ? (
      <span>No {noun} in this or the previous period</span>
    ) : (
      <span>No {noun} in {rangeLabel} to compare with</span>
    );
  }
  if (Math.abs(change) < 0.05) {
    return <span>No change vs {rangeLabel}</span>;
  }
  const up = change > 0;
  const favourable = up === higherIsBetter;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1">
      <span
        className="inline-flex items-center font-medium tabular-nums"
        style={{ color: favourable ? MONEY_IN_COLOR : LOSS_COLOR }}
      >
        <Icon className="h-3.5 w-3.5" aria-hidden />
        {percentFormat.format(Math.abs(change))}%
      </span>
      <span>vs {rangeLabel}</span>
    </span>
  );
}

function SummaryStrip({
  dashboard,
  loading,
  periodLabel,
  money,
}: {
  dashboard: AccountsDashboardData | null;
  loading: boolean;
  periodLabel: string;
  money: { full: MoneyFormatter };
}) {
  const revenue = dashboard?.revenue ?? 0;
  const expenses = dashboard?.expenses ?? 0;
  const netIncome = dashboard?.net_income ?? 0;
  const previous = dashboard?.previous_period;
  const rangeLabel = formatPreviousRange(
    previous?.start ?? null,
    previous?.end ?? null,
  );
  const margin = revenue > 0 ? (netIncome / revenue) * 100 : null;

  return (
    <Card className="border-border/80 py-0 gap-0" aria-label="Summary">
      <div className="grid grid-cols-1 divide-y divide-border/60 sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4">
        <SummaryItem
          label={netIncome < 0 ? "Net loss" : "Net profit"}
          value={money.full(netIncome)}
          valueColor={netIncome < 0 ? LOSS_COLOR : MONEY_IN_COLOR}
          loading={loading}
          className="sm:border-b sm:border-border/60 lg:border-b-0"
        >
          {margin === null ? (
            <span>No revenue {periodLabel.toLowerCase()}, so no margin</span>
          ) : (
            <span>
              <span
                className="font-medium tabular-nums"
                style={{ color: margin < 0 ? LOSS_COLOR : MONEY_IN_COLOR }}
              >
                {percentFormat.format(margin)}%
              </span>{" "}
              margin
            </span>
          )}
        </SummaryItem>
        <SummaryItem
          label="Revenue"
          value={money.full(revenue)}
          loading={loading}
          className="sm:border-b sm:border-l sm:border-border/60 lg:border-b-0"
        >
          <PeriodChange
            current={revenue}
            previous={previous?.revenue ?? 0}
            noun="revenue"
            higherIsBetter
            rangeLabel={rangeLabel}
          />
        </SummaryItem>
        <SummaryItem
          label="Expenses"
          value={money.full(expenses)}
          valueColor={MONEY_OUT_COLOR}
          loading={loading}
          className="lg:border-l lg:border-border/60"
        >
          <PeriodChange
            current={expenses}
            previous={previous?.expenses ?? 0}
            noun="expenses"
            higherIsBetter={false}
            rangeLabel={rangeLabel}
          />
        </SummaryItem>
        <SummaryItem
          label="Cash collected"
          value={money.full(dashboard?.cash_collected ?? 0)}
          loading={loading}
          className="sm:border-l sm:border-border/60"
        >
          <span>Paid so far on invoices raised {periodLabel.toLowerCase()}</span>
        </SummaryItem>
      </div>
    </Card>
  );
}

function CardLoading({ label, className }: { label: string; className?: string }) {
  return (
    <div
      className={cn(
        "flex items-center justify-center text-sm text-muted-foreground",
        className,
      )}
    >
      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
      {label}
    </div>
  );
}

function EmptyMessage({
  title,
  detail,
  className,
}: {
  title: string;
  detail?: string;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center gap-1 px-4 text-center",
        className,
      )}
    >
      <p className="text-sm font-medium">{title}</p>
      {detail ? (
        <p className="max-w-sm text-xs text-muted-foreground">{detail}</p>
      ) : null}
    </div>
  );
}

interface TrendPoint {
  month: string;
  label: string;
  fullLabel: string;
  revenue: number;
  expenses: number;
  profit: number;
}

function signedCompact(value: number, compact: MoneyFormatter): string {
  if (value === 0) return compact(0);
  return `${value > 0 ? "+" : "−"}${compact(Math.abs(value))}`;
}

function MonthTick({
  x,
  y,
  payload,
  points,
  compact,
}: {
  x?: number | string;
  y?: number | string;
  payload?: { value?: string };
  points: TrendPoint[];
  compact: MoneyFormatter;
}) {
  const point = points.find((p) => p.month === payload?.value);
  if (!point) return null;
  const empty = point.revenue === 0 && point.expenses === 0;
  return (
    <g transform={`translate(${x},${y})`}>
      <text
        dy={12}
        textAnchor="middle"
        fontSize={11}
        className="fill-muted-foreground"
      >
        {point.label}
      </text>
      <text
        dy={28}
        textAnchor="middle"
        fontSize={11}
        fontWeight={600}
        className={empty ? "fill-muted-foreground" : undefined}
        style={
          empty
            ? undefined
            : { fill: point.profit < 0 ? LOSS_COLOR : MONEY_IN_COLOR }
        }
      >
        {empty ? "—" : signedCompact(point.profit, compact)}
      </text>
    </g>
  );
}

function MoneyTrendCard({
  dashboard,
  loading,
  money,
  className,
}: {
  dashboard: AccountsDashboardData | null;
  loading: boolean;
  money: { full: MoneyFormatter; compact: MoneyFormatter };
  className?: string;
}) {
  const points = useMemo<TrendPoint[]>(
    () =>
      (dashboard?.monthly_trend ?? []).map((row) => {
        const date = parseIsoDate(`${row.month}-01`);
        return {
          month: row.month,
          label: date.toLocaleDateString("en-IN", { month: "short" }),
          fullLabel: date.toLocaleDateString("en-IN", {
            month: "long",
            year: "numeric",
          }),
          revenue: row.revenue,
          expenses: row.expenses,
          profit: row.revenue - row.expenses,
        };
      }),
    [dashboard?.monthly_trend],
  );
  const hasData = points.some((p) => p.revenue !== 0 || p.expenses !== 0);

  return (
    <Card className={cn("gap-0 border-border/80 py-0", className)}>
      <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
            <div className="min-w-0">
              <CardTitle className="text-base">
                Money in and out, last 6 months
              </CardTitle>
              <CardDescription className="text-xs sm:text-sm">
                Revenue vs expenses, with profit or loss under each month
              </CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-4 text-xs text-muted-foreground">
            {(["revenue", "expenses"] as const).map((key) => (
              <span key={key} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-[2px]"
                  style={{ backgroundColor: trendChartConfig[key].color }}
                />
                {trendChartConfig[key].label}
              </span>
            ))}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        {loading ? (
          <CardLoading label="Loading monthly figures…" className="h-[260px] sm:h-[300px]" />
        ) : !hasData ? (
          <EmptyMessage
            title="No invoices or bills in the last 6 months"
            detail="Revenue and expenses will appear here once invoices or bills are dated in this range."
            className="h-[260px] sm:h-[300px]"
          />
        ) : (
          <ChartContainer
            config={trendChartConfig}
            className="aspect-auto h-[260px] w-full sm:h-[300px]"
          >
            <BarChart
              data={points}
              margin={{ left: 0, right: 8, top: 12, bottom: 0 }}
              barGap={4}
            >
              <CartesianGrid vertical={false} strokeDasharray="4 4" />
              <XAxis
                dataKey="month"
                tickLine={false}
                axisLine={false}
                interval={0}
                height={44}
                tick={(props) => (
                  <MonthTick {...props} points={points} compact={money.compact} />
                )}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={60}
                tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                tickFormatter={(value: number) => money.compact(value)}
              />
              <ChartTooltip
                cursor={{ fillOpacity: 0.4 }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const row = payload[0]?.payload as TrendPoint;
                  return (
                    <div className="grid min-w-[11rem] gap-1.5 rounded-lg border border-border/50 bg-background/95 px-3 py-2 text-xs shadow-xl backdrop-blur-sm">
                      <span className="font-medium text-foreground">
                        {row.fullLabel}
                      </span>
                      <TooltipRow label="Revenue" color={MONEY_IN_COLOR} value={money.full(row.revenue)} />
                      <TooltipRow label="Expenses" color={MONEY_OUT_COLOR} value={money.full(row.expenses)} />
                      <div className="mt-0.5 border-t border-border/50 pt-1.5">
                        <TooltipRow
                          label={row.profit < 0 ? "Loss" : "Profit"}
                          color={row.profit < 0 ? LOSS_COLOR : MONEY_IN_COLOR}
                          value={money.full(Math.abs(row.profit))}
                        />
                      </div>
                    </div>
                  );
                }}
              />
              <Bar
                dataKey="revenue"
                fill="var(--color-revenue)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
              <Bar
                dataKey="expenses"
                fill="var(--color-expenses)"
                radius={[4, 4, 0, 0]}
                maxBarSize={28}
              />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}

function TooltipRow({
  label,
  color,
  value,
}: {
  label: string;
  color: string;
  value: string;
}) {
  return (
    <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
      <span className="h-2.5 w-2.5 rounded-[2px]" style={{ backgroundColor: color }} />
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-medium tabular-nums text-foreground">
        {value}
      </span>
    </div>
  );
}

function ExpenseCategoriesCard({
  dashboard,
  loading,
  periodLabel,
  money,
  className,
}: {
  dashboard: AccountsDashboardData | null;
  loading: boolean;
  periodLabel: string;
  money: { full: MoneyFormatter };
  className?: string;
}) {
  return (
    <Card className={cn("gap-0 border-border/80 py-0", className)}>
      <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
        <div className="flex items-center gap-2">
          <PieChart className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <CardTitle className="text-base">Where the money goes</CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              Expenses by category · {periodLabel.toLowerCase()}
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col p-4 pt-0 sm:p-6 sm:pt-0">
        {loading ? (
          <CardLoading label="Loading expenses…" className="h-[260px] sm:h-[300px]" />
        ) : (
          <div className="flex h-[260px] flex-col items-center justify-center gap-4 sm:h-[300px]">
            <EmptyMessage
              title="Expense categories aren't recorded yet"
              detail="Bills don't have a category, so expenses can't be split into Salaries, Cloud, Internet and Other."
            />
            <p className="text-xs text-muted-foreground">
              Total expenses {periodLabel.toLowerCase()}:{" "}
              <span
                className="font-medium tabular-nums"
                style={{ color: MONEY_OUT_COLOR }}
              >
                {money.full(dashboard?.expenses ?? 0)}
              </span>
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ReceivablesCard({
  dashboard,
  loading,
  money,
}: {
  dashboard: AccountsDashboardData | null;
  loading: boolean;
  money: { full: MoneyFormatter };
}) {
  const total = dashboard?.outstanding_receivables ?? 0;
  const aging = dashboard?.receivables_aging;
  const buckets = [
    {
      key: "0-30",
      label: "0–30 days",
      amount: aging?.days_0_30 ?? 0,
      count: aging?.count_0_30 ?? 0,
      color: MONEY_IN_COLOR,
    },
    {
      key: "31-60",
      label: "31–60 days",
      amount: aging?.days_31_60 ?? 0,
      count: aging?.count_31_60 ?? 0,
      color: MONEY_OUT_COLOR,
    },
    {
      key: "60+",
      label: "Over 60 days",
      amount: aging?.days_over_60 ?? 0,
      count: aging?.count_over_60 ?? 0,
      color: LOSS_COLOR,
    },
  ];
  const undated = aging?.undated ?? 0;
  const undatedCount = aging?.count_undated ?? 0;
  const invoiceCount =
    buckets.reduce((sum, b) => sum + b.count, 0) + undatedCount;

  return (
    <Card className="gap-0 border-border/80 py-0">
      <CardHeader className="p-4 pb-2 sm:p-6 sm:pb-2">
        <div className="flex items-center gap-2">
          <Wallet className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
          <div className="min-w-0">
            <CardTitle className="text-base">Money customers still owe</CardTitle>
            <CardDescription className="text-xs sm:text-sm">
              All unpaid invoices as of today, by days since the invoice date
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-4 pt-0 sm:p-6 sm:pt-0">
        {loading ? (
          <CardLoading label="Loading receivables…" className="h-40" />
        ) : total <= 0 ? (
          <EmptyMessage
            title="No unpaid invoices"
            detail="Customers don't owe anything right now."
            className="h-40"
          />
        ) : (
          <div className="grid gap-6 lg:grid-cols-3 lg:items-center">
            <div className="space-y-1">
              <p className="text-xs font-medium text-muted-foreground sm:text-sm">
                Total outstanding
              </p>
              <p className="text-2xl font-semibold tabular-nums sm:text-3xl">
                {money.full(total)}
              </p>
              <p className="text-xs text-muted-foreground">
                {invoiceCount.toLocaleString("en-IN")} unpaid invoice
                {invoiceCount === 1 ? "" : "s"}
              </p>
            </div>
            <ul className="space-y-4 lg:col-span-2">
              {buckets.map((bucket) => {
                const share = (bucket.amount / total) * 100;
                return (
                  <li key={bucket.key} className="space-y-1.5">
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className="font-medium">{bucket.label}</span>
                      <span className="tabular-nums">
                        <span className="font-semibold">
                          {money.full(bucket.amount)}
                        </span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {bucket.count === 0
                            ? "No invoices"
                            : `${percentFormat.format(share)}% · ${bucket.count.toLocaleString("en-IN")} invoice${bucket.count === 1 ? "" : "s"}`}
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${bucket.amount > 0 ? Math.max(share, 1.5) : 0}%`,
                          backgroundColor: bucket.color,
                        }}
                      />
                    </div>
                  </li>
                );
              })}
              {undated > 0 ? (
                <li className="text-xs text-muted-foreground">
                  {money.full(undated)} across {undatedCount.toLocaleString("en-IN")}{" "}
                  invoice{undatedCount === 1 ? "" : "s"} with no invoice date
                  isn&apos;t shown in the bars above.
                </li>
              ) : null}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function flattenReportLines(
  lines: FinancialReportLine[],
  depth = 0,
): Array<FinancialReportLine & { depth: number }> {
  const rows: Array<FinancialReportLine & { depth: number }> = [];
  for (const line of lines) {
    rows.push({ ...line, depth });
    if (line.children?.length) {
      rows.push(...flattenReportLines(line.children, depth + 1));
    }
  }
  return rows;
}

function FinancialReportTable({
  title,
  description,
  lines,
  loading,
  formatMoney,
}: {
  title: string;
  description: string;
  lines: FinancialReportLine[];
  loading: boolean;
  formatMoney: (value: number) => string;
}) {
  const rows = useMemo(() => flattenReportLines(lines), [lines]);

  return (
    <Card className="border-border/80">
      <CardHeader>
        <CardTitle className="text-lg">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12 text-muted-foreground">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
            Loading report…
          </div>
        ) : (
          <div className="overflow-x-auto rounded-md border border-border/60">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[60%]">Line item</TableHead>
                  <TableHead className="text-right">Amount</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={2}
                      className="py-8 text-center text-muted-foreground"
                    >
                      No data for this period
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow
                      key={row.id}
                      className={cn(
                        row.is_total && "bg-muted/40 font-semibold",
                        row.is_header && !row.is_total && "font-medium",
                      )}
                    >
                      <TableCell
                        className={cn(
                          row.is_total && "font-semibold",
                          row.depth > 0 && "text-muted-foreground",
                        )}
                        style={{ paddingLeft: `${16 + row.depth * 20}px` }}
                      >
                        {row.label}
                      </TableCell>
                      <TableCell
                        className={cn(
                          "text-right tabular-nums",
                          row.is_total && "font-semibold",
                          row.amount < 0 && "text-destructive",
                        )}
                      >
                        {row.is_header && row.children?.length
                          ? "—"
                          : formatMoney(row.amount)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function AccountsDashboard() {
  const { currency } = useCurrency();
  const [period, setPeriod] = useState<AccountsDashboardPeriod>("month");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<AccountsDashboardData | null>(
    null,
  );

  const formatMoney = useCallback(
    (value: number) =>
      new Intl.NumberFormat(undefined, {
        style: "currency",
        currency,
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value),
    [currency],
  );
  const money = useIndianMoney(currency);
  const latestRequest = useRef(0);

  const loadDashboard = useCallback(
    async (selectedPeriod: AccountsDashboardPeriod) => {
      const requestId = ++latestRequest.current;
      setLoading(true);
      setError(null);
      try {
        const data = await accountsApi.getDashboard(selectedPeriod);
        if (requestId !== latestRequest.current) return;
        setDashboard(data);
      } catch {
        if (requestId !== latestRequest.current) return;
        setError("Failed to load accounts dashboard");
        setDashboard(null);
      } finally {
        if (requestId === latestRequest.current) setLoading(false);
      }
    },
    [],
  );

  useEffect(() => {
    void loadDashboard(period);
  }, [period, loadDashboard]);

  const periodLabel =
    PERIOD_OPTIONS.find((option) => option.value === period)?.label ??
    "This month";

  return (
    <div className="w-full px-4 py-6 md:px-6 md:py-8 lg:px-8 xl:px-10 space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-2xl font-semibold tracking-tight">
            Accounts dashboard
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl">
            Profit and loss and cash flow statements from invoices and expense
            bills. Draft and void bills are not counted as expenses.
          </p>
        </div>
        <Button asChild variant="outline" size="sm" className="shrink-0">
          <Link href="/accounts/invoices">
            View invoices
            <ArrowRight className="ml-1.5 h-4 w-4" />
          </Link>
        </Button>
      </header>

      <Tabs
        value={period}
        onValueChange={(value) => setPeriod(value as AccountsDashboardPeriod)}
      >
        <TabsList className="h-auto flex-wrap">
          {PERIOD_OPTIONS.map((option) => (
            <TabsTrigger key={option.value} value={option.value}>
              {option.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {error ? (
        <div className="flex flex-col gap-3 rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-3 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between">
          <span>{error}</span>
          <Button
            variant="outline"
            size="sm"
            className="shrink-0"
            onClick={() => void loadDashboard(period)}
          >
            <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden />
            Try again
          </Button>
        </div>
      ) : (
        <>
          <SummaryStrip
            dashboard={dashboard}
            loading={loading}
            periodLabel={periodLabel}
            money={money}
          />

          <section
            aria-label="Accounts metrics"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <MetricCard
              title="Revenue"
              value={formatMoney(dashboard?.revenue ?? 0)}
              description={`Invoiced · ${periodLabel.toLowerCase()}`}
              icon={TrendingUp}
              loading={loading}
            />
            <MetricCard
              title="Net income"
              value={formatMoney(dashboard?.net_income ?? 0)}
              description="Revenue minus expenses"
              icon={Receipt}
              loading={loading}
            />
            <MetricCard
              title="Cash collected"
              value={formatMoney(dashboard?.cash_collected ?? 0)}
              description={
                dashboard?.tds_deducted
                  ? `Customer payments received; TDS ${formatMoney(dashboard.tds_deducted)} not included`
                  : "Customer payments received"
              }
              icon={Banknote}
              loading={loading}
            />
            <MetricCard
              title="Outstanding receivables"
              value={formatMoney(dashboard?.outstanding_receivables ?? 0)}
              description="Unpaid invoice balances"
              icon={Wallet}
              loading={loading}
            />
          </section>

          <Tabs defaultValue="profit-loss" className="space-y-4">
            <TabsList>
              <TabsTrigger value="profit-loss">
                <FileText className="mr-1.5 h-4 w-4" />
                Profit &amp; loss
              </TabsTrigger>
              <TabsTrigger value="cash-flow">
                <TrendingDown className="mr-1.5 h-4 w-4" />
                Cash flow statement
              </TabsTrigger>
            </TabsList>

            <TabsContent value="profit-loss">
              <FinancialReportTable
                title="Profit and loss statement"
                description={`Accrual basis · ${periodLabel.toLowerCase()}`}
                lines={dashboard?.profit_and_loss ?? []}
                loading={loading}
                formatMoney={formatMoney}
              />
            </TabsContent>

            <TabsContent value="cash-flow">
              <FinancialReportTable
                title="Cash flow statement"
                description={`Cash basis · ${periodLabel.toLowerCase()}`}
                lines={dashboard?.cash_flow ?? []}
                loading={loading}
                formatMoney={formatMoney}
              />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
