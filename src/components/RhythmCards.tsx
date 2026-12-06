'use client';

import { useState } from 'react';
import { DEFAULT_CHART_DAYS, lastDays, type ChartRange } from '@/lib/scope';
import { formatBytes } from '@/lib/format';
import type { DailyPoint } from '@/lib/days';
import {
  MONTH_MIN, WEEKDAY_MIN_DAYS, monthAverages, weekdayAverages, weekdayCount,
} from '@/lib/onyx/chartRules';
import { Card, CardTitle } from './Card';
import { MonthChart, WeekdayChart } from './Charts';
import { RangeMenu } from './RangeMenu';

/**
 * "By day of week" and "By month", side by side at half width: which days of
 * the week and which months of the year carry the data. The pair Onyx gives a
 * page that already has an hour-of-day chart (rulebook: components, "Charts");
 * "Hour of day" already answers "when in the day".
 *
 * Both are AVERAGES over collected days, never totals: a range holds five of
 * some weekdays and four of others, and the current month is always partial,
 * which a total would draw as a collapse. A day nothing was collected for
 * (total null) is left out; a collected quiet day counts. The arithmetic is
 * Onyx's, copied into lib/onyx/chartRules.ts.
 *
 * The weekday card carries the page's usual 7d / 30d / 90d / All range; the
 * month card is always the last twelve months, so its head holds the busiest
 * month instead.
 */
export function RhythmCards({ daily, delay }: {
  /** One entry per day of history (lib/days.ts): 0 on a quiet day, null on a day never collected. */
  daily: DailyPoint[];
  delay: number;
}) {
  const [days, setDays] = useState<ChartRange>(DEFAULT_CHART_DAYS);
  const points = daily.map((d) => ({ date: d.date, value: d.total }));
  const week = weekdayAverages(lastDays(points, days));
  const year = monthAverages(points);
  const monthsWithData = year.columns.filter((c) => c.days > 0).length;
  const busiest = year.busiest;
  return (
    <div className="grid grid--2">
      <Card delay={delay} hover={false}>
        <CardTitle sub="Average day" aside={<RangeMenu value={days} onChange={setDays} label="By day of week range" />}>
          By day of week
        </CardTitle>
        {week.enough ? (
          <WeekdayChart
            columns={week.columns.map((c) => ({
              label: c.label, title: c.name, average: c.average, total: c.total, from: `From ${weekdayCount(c)}`,
            }))}
          />
        ) : (
          <p className="prose-note">
            Each day of the week needs {WEEKDAY_MIN_DAYS === 1 ? `a collected day` : `${WEEKDAY_MIN_DAYS} collected days`} to compare; this range
            has {week.recordedDays} collected day{week.recordedDays === 1 ? '' : 's'}.
          </p>
        )}
      </Card>
      <Card delay={delay + 60} hover={false}>
        <CardTitle
          sub="Average day, last 12 months"
          aside={
            busiest && (
              <div className="callout">
                <div className="callout-head">
                  <span className="callout-label">Busiest month</span>
                  <span className="callout-date">{busiest.title.split(' ')[0]}</span>
                </div>
                <div className="callout-value">{formatBytes(busiest.average!)}</div>
              </div>
            )
          }
        >
          By month
        </CardTitle>
        {year.enough ? (
          <MonthChart
            columns={year.columns.map((c) => ({
              label: c.label, title: c.title, average: c.average, total: c.total,
              from: `From ${c.days} day${c.days === 1 ? '' : 's'}`,
            }))}
          />
        ) : (
          <p className="prose-note">
            Months need {MONTH_MIN} with collected days to compare; there {monthsWithData === 1 ? 'is' : 'are'} {monthsWithData} so far.
          </p>
        )}
      </Card>
    </div>
  );
}
