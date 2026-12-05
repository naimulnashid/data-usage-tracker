import type { Metadata } from 'next';
import { windowsTitle } from '@/lib/page-title';
import { notFound } from 'next/navigation';
import {
  getOverview, getSync, getHeatmap, getTimeline, getAppColorMap,
  getNetworkBreakdown, getWindowsAppNames, windowsDeviceBySlug, databaseExists,
  type Scope, type Totals,
} from '@/lib/queries';
import { getAppIconMap } from '@/lib/app-icons-server';
import { Card, CardTitle } from '@/components/Card';
import { WindowsNetworkNote } from '@/components/Notes';
import { CountUp } from '@/components/CountUp';
import { DailyTrendChart, HourlyChart } from '@/components/Charts';
import { DailyByAppCard } from '@/components/RangedCharts';
import { LinkKinds, NetworkDonut } from '@/components/WhereItWent';
import { SplitBar } from '@/components/SplitBar';
import { BusiestHour } from '@/components/BusiestHour';
import { ActivityHeatmap } from '@/components/ActivityHeatmap';
import { RhythmCards } from '@/components/RhythmCards';
import { EmptyState } from '@/components/EmptyState';
import { ALL_DAYS } from '@/lib/scope';
import { daySpanLabel } from '@/lib/days';
import {
  formatBytes, formatDayLong, formatDayShort, formatPercent, formatRelative, splitBytes,
} from '@/lib/format';

export const dynamic = 'force-dynamic';

/**
 * One score card.
 *
 * All four carry sent/received, not just the newest day: the split between
 * upload and download is the whole shape of a machine that seeds or uploads, and
 * showing it on one card only invited comparing figures that were not alike.
 */
function StatCard({
  label, totals, delay, accent = false,
}: {
  label: string;
  totals: Totals;
  delay: number;
  /** The headline figure. Exactly one card should set this. */
  accent?: boolean;
}) {
  const { unit } = splitBytes(totals.total);
  return (
    <Card delay={delay}>
      <div className="stat-label">{label}</div>
      <div
        className={`stat-value${accent ? ' stat-value--accent' : ''}`}
        style={{ marginTop: '0.5rem' }}
      >
        <CountUp value={totals.total} mode="bytesValue" />
        <span className="stat-unit">{unit}</span>
      </div>
      <div className="stat-io">
        <span title="Uploaded">&uarr; {formatBytes(totals.sent)}</span>
        <span title="Downloaded">&darr; {formatBytes(totals.received)}</span>
      </div>
    </Card>
  );
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ device: string }>;
}): Promise<Metadata> {
  const { device } = await params;
  return windowsTitle(device);
}

export default async function OverviewPage({
  params,
}: {
  params: Promise<{ device: string }>;
}) {
  if (!databaseExists()) return <EmptyState />;

  // A slug that is not this machine is a 404, not this machine's numbers under
  // another name. After a `deviceLabel` rename, old bookmarks land here.
  const { device: slug } = await params;
  const device = windowsDeviceBySlug(slug);
  if (!device) notFound();
  const base = `/windows/${device.slug}`;

  // Every figure covers all history; the daily charts carry their own range.
  const scope: Scope = { days: ALL_DAYS };

  const data = getOverview(scope);
  const heatmap = getHeatmap();
  const timeline = getTimeline();
  const networks = getNetworkBreakdown(scope);
  const sync = getSync(1);
  const colors = getAppColorMap();
  const icons = getAppIconMap(device.slug, getWindowsAppNames().values());

  if (!data.latestDate) return <EmptyState />;

  const todayIso = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local
  const isCurrent = data.latestDate === todayIso;
  const latestLabel = isCurrent ? 'Today' : `Latest day · ${formatDayShort(data.latestDate)}`;

  // The split card appears only when an app is configured AND moved something
  // in this range; a card reading "0 B vs everything" says nothing.
  const { split } = data;
  const splitTotal = split.focus + split.other;
  const focusPct = splitTotal ? (split.focus / splitTotal) * 100 : 0;
  const showSplit = split.app !== null && split.focus > 0;

  // Days above 2.5x the mean. Matches the chart's threshold, and stays rare
  // enough that red still means something.
  const spikes = data.daily.filter((d) => data.meanDaily > 0 && (d.total ?? 0) > data.meanDaily * 2.5);

  const stale = sync.hoursSinceSuccess != null && sync.hoursSinceSuccess > 48;

  const coverage = data.coverage
    ? `${formatDayShort(data.coverage.first)} – ${formatDayShort(data.coverage.last)} · ${data.coverage.days} days`
    : undefined;

  // Wi-Fi and wired always; mobile broadband and "other" only when present,
  // since a laptop without a WWAN modem would otherwise carry a permanent 0 B.
  const kinds = networks.byKind
    .filter((k) => k.kind === 'wifi' || k.kind === 'wired' || k.total > 0)
    .map((k) => (k.kind === 'mobile' ? { ...k, label: 'Mobile broadband' } : k));

  return (
    <>
      <div className="page-head">
        <h1>{device.label}</h1>
        <p className="page-head-line">
          <span>
            Latest data {formatDayLong(data.latestDate)}
            {sync.hoursSinceSuccess != null && ` · collected ${formatRelative(sync.hoursSinceSuccess)}`}
            {stale && <span className="badge badge--bad" style={{ marginLeft: '0.7rem' }}>collector may be stalled</span>}
          </span>
          {coverage && <span>{coverage}</span>}
        </p>
      </div>

      {/*
        Widest window first, narrowing left to right. "All" is the figure this
        project exists to preserve, so it leads and carries the accent; the
        other three are context around it and stay near-white.

        "All" deliberately ignores the range selector -- it answers "how much
        history do we hold", which a range control must not change. The span
        it covers sits at the right of the line under the device name.
      */}
      <div className="grid grid--4" style={{ marginBottom: '1.15rem' }}>
        <StatCard label="All" totals={data.all} delay={0} accent />
        <StatCard label="Last 30 days" totals={data.month} delay={60} />
        <StatCard label="Last 7 days" totals={data.week} delay={120} />
        <StatCard label={latestLabel} totals={data.today} delay={180} />
      </div>

      <Card delay={240} hover={false}>
        <CardTitle
          sub={`Daily total across ${daySpanLabel(data.daily)}${spikes.length ? ` · ${spikes.length} day${spikes.length > 1 ? 's' : ''} well above trend` : ''}`}
          aside={
            data.peak && (
              <div className="callout">
                <div className="callout-head">
                  <span className="callout-label">Heaviest day</span>
                  <span className="callout-date">{formatDayShort(data.peak.date)}</span>
                </div>
                <div className="callout-value">{formatBytes(data.peak.total)}</div>
              </div>
            )
          }
        >
          Trend
        </CardTitle>
        <DailyTrendChart data={data.daily} mean={data.meanDaily} />
      </Card>

      <div style={{ height: '1.15rem' }} />

      <Card delay={300} hover={false}>
        <CardTitle sub="Daily totals. Outlined days were never collected - before collection started, or lost before a run read them - which is not the same as a quiet day.">
          Activity
        </CardTitle>
        <ActivityHeatmap
          daily={heatmap}
          expandHref={`${base}/activity`}
        />
      </Card>

      <div style={{ height: '1.15rem' }} />

      <RhythmCards daily={data.daily} delay={330} />

      <div style={{ height: '1.15rem' }} />

      <DailyByAppCard ranges={timeline.ranges} colors={colors} icons={icons} delay={360} />

      <div style={{ height: '1.15rem' }} />

      <Card delay={420} hover={false}>
        <CardTitle
          sub="Local time, summed over all history"
          aside={<BusiestHour data={timeline.hourly} />}
        >
          Hour of day
        </CardTitle>
        <HourlyChart data={timeline.hourly} />
      </Card>

      {showSplit && split.app && (
        <>
          <div style={{ height: '1.15rem' }} />

          <Card delay={480} hover={false}>
            <CardTitle sub={`${split.app} is ${formatPercent(focusPct)} of named traffic here, so everything else is shown separately at a readable scale`}>
              {split.app} vs everything else
            </CardTitle>
            <SplitBar
              app={split.app}
              focus={split.focus}
              other={split.other}
              focusPct={focusPct}
              colors={colors}
              icons={icons}
            />
          </Card>
        </>
      )}

      <div style={{ height: '1.15rem' }} />

      {/*
        The phone overview's card, for the laptop. It replaced the top bar's
        network selector (2026-09-30), which scoped every number on every page
        to one network: this answers "how much on which network" in one place
        while the totals above stay whole. Aggregate rows throughout, so the
        rows add up to the headline figures.
      */}
      <Card delay={540} hover={false}>
        <CardTitle>Where it went</CardTitle>
        <div className="net-split">
          <LinkKinds kinds={kinds} total={networks.total} />
          {networks.networks.length > 0 && (
            <div className="ssid-block">
              <NetworkDonut networks={networks.networks} total={networks.total} />
              <WindowsNetworkNote />
            </div>
          )}
        </div>
      </Card>
    </>
  );
}
