import type { MonthlyTotalsDto } from '@toothwallet/shared';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  type TooltipContentProps,
  XAxis,
  YAxis,
} from 'recharts';

import { MoneyText } from '@/components/money';
import { Button } from '@/components/ui/button';
import { CurrencySwitch } from '@/features/expenses/currency-switch';
import { formatAxisAmount, formatMoney, formatMonth, formatShortMonth, today } from '@/lib/format';

interface Point {
  month: string;
  /** The exact amount, for every text. */
  total: string;
  /** Only the height of the bar. This is the one place where an amount becomes a number. */
  height: number;
}

/** Spending per month, one currency at a time. */
export function SpendingChart({
  data: { months, series },
  currencies,
  hasPeriod,
}: {
  data: MonthlyTotalsDto;
  /** Every currency with expenses, also those without any in these months. */
  currencies: readonly string[];
  /** Whether the months are those of a chosen period. */
  hasPeriod: boolean;
}) {
  const { t } = useTranslation();
  const [chosen, setChosen] = useState<string>();
  const [showsTable, setShowsTable] = useState(false);

  return (
    <CurrencySwitch currencies={currencies} chosen={chosen} onChoose={setChosen}>
      {(currency) => {
        const totals = series.find((entry) => entry.currency === currency)?.totals;
        if (!totals) {
          return (
            <p className="py-8 text-muted-foreground">
              {t(hasPeriod ? 'overview.noSpendingInPeriod' : 'overview.noRecentSpending', {
                currency,
              })}
            </p>
          );
        }
        const points = months.map((month, index) => {
          const total = totals[index] ?? '0';
          return { month, total, height: Number(total) };
        });

        return (
          <div className="mt-4">
            {showsTable ? (
              <MonthTable points={points} currency={currency} />
            ) : (
              <Chart points={points} currency={currency} />
            )}
            <Button variant="link" className="mt-1 px-0" onClick={() => setShowsTable(!showsTable)}>
              {t(showsTable ? 'overview.showChart' : 'overview.showTable')}
            </Button>
          </div>
        );
      }}
    </CurrencySwitch>
  );
}

function Chart({ points, currency }: { points: Point[]; currency: string }) {
  const { t } = useTranslation();
  const axis = { stroke: 'var(--muted-foreground)', fontSize: 12, tickLine: false };

  return (
    <div className="h-50 md:h-60" role="group" aria-label={t('overview.chart', { currency })}>
      <ResponsiveContainer>
        <BarChart data={points} margin={{ top: 8, right: 0, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            {...axis}
            dataKey="month"
            interval={0}
            axisLine={{ stroke: 'var(--border)' }}
            tick={<MonthTick />}
          />
          <YAxis
            {...axis}
            axisLine={false}
            width="auto"
            tickCount={4}
            tickFormatter={(value: number) => formatAxisAmount(value, currency)}
          />
          <Tooltip
            cursor={{ fill: 'var(--accent)', opacity: 0.6 }}
            isAnimationActive={false}
            content={(props) => <ChartTooltip {...props} currency={currency} />}
          />
          <Bar
            dataKey="height"
            fill="var(--primary)"
            radius={[4, 4, 0, 0]}
            maxBarSize={40}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Month names, or their first letters when there is little room. The year is given once. */
function MonthTick({
  x = 0,
  y = 0,
  index = 0,
  payload,
}: {
  x?: number;
  y?: number;
  index?: number;
  payload?: { value: string };
}) {
  const month = payload?.value ?? '';
  if (!month) return null;
  const showsYear = index === 0 || month.endsWith('-01');

  return (
    <text x={x} y={y + 8} textAnchor="middle" fontSize={12} fill="var(--muted-foreground)">
      <tspan className="hidden md:inline">{formatShortMonth(month)}</tspan>
      <tspan className="md:hidden">{formatShortMonth(month).charAt(0).toUpperCase()}</tspan>
      {showsYear && (
        <tspan x={x} dy={13}>
          {month.slice(0, 4)}
        </tspan>
      )}
    </text>
  );
}

function ChartTooltip({
  active,
  payload,
  currency,
}: Partial<TooltipContentProps> & { currency: string }) {
  const { t } = useTranslation();
  const point = payload?.[0]?.payload as Point | undefined;
  if (!active || !point) return null;
  const isCurrent = point.month === today().slice(0, 7);

  return (
    <div className="rounded-md border border-border bg-popover px-3 py-2 text-sm shadow-md">
      <p className="text-muted-foreground">
        {formatMonth(point.month)}
        {isCurrent && ` (${t('overview.soFar')})`}
      </p>
      <p className="font-semibold">
        <MoneyText amount={point.total} currency={currency} />
      </p>
    </div>
  );
}

function MonthTable({ points, currency }: { points: Point[]; currency: string }) {
  const { t } = useTranslation();

  return (
    <table className="w-full max-w-md text-left text-sm">
      <caption className="sr-only">{t('overview.chart', { currency })}</caption>
      <thead className="border-b border-border text-muted-foreground">
        <tr>
          <th scope="col" className="py-2 font-medium">
            {t('overview.month')}
          </th>
          <th scope="col" className="py-2 text-right font-medium">
            {t('expenses.amount')}
          </th>
        </tr>
      </thead>
      <tbody>
        {points.map(({ month, total }) => (
          <tr key={month} className="border-b border-border">
            <th scope="row" className="py-2 font-normal">
              {formatMonth(month)}
            </th>
            <td className="py-2 text-right tabular-nums">{formatMoney(total, currency)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
