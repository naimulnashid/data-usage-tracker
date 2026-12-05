import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { cache } from 'react';
import { windowsTitle } from '@/lib/page-title';
import {
  getAppDetail, getAppColorMap, getAppColorOverrides, getRowCount, databaseExists,
  earnsDetailPage, windowsDeviceBySlug, getWindowsAppNames, mergedInto, type Scope,
} from '@/lib/queries';
import { colorOf, rawColorOf } from '@/lib/app-colors';
import { getAppIconMap } from '@/lib/app-icons-server';
import { AppIcon } from '@/components/AppIcon';
import { BusiestHour } from '@/components/BusiestHour';
import { RenameApp } from '@/components/RenameApp';
import { Card, CardTitle } from '@/components/Card';
import { CountUp } from '@/components/CountUp';
import { HourlyChart } from '@/components/Charts';
import { AppDailyCard } from '@/components/RangedCharts';
import { RhythmCards } from '@/components/RhythmCards';
import { BackKey } from '@/components/BackKey';
import { UnmergeButton } from '@/components/AppMenu';
import { EmptyState } from '@/components/EmptyState';
import { ALL_DAYS } from '@/lib/scope';
import { formatBytes, formatCount, formatDayShort, formatPercent, splitBytes } from '@/lib/format';

export const dynamic = 'force-dynamic';

function Stat({
  label, bytes, sub, delay, accent = false,
}: {
  label: string;
  bytes: number;
  sub?: string;
  delay: number;
  /**
   * The headline figure, in the accent. Exactly one card per grid should set
   * this -- it is what makes the row read as "this number, with context"
   * rather than four equal numbers. Matches Overview's "All" card.
   */
  accent?: boolean;
}) {
  const { unit } = splitBytes(bytes);
  return (
    <Card delay={delay}>
      <div className="stat-label">{label}</div>
      <div
        className={`stat-value${accent ? ' stat-value--accent' : ''}`}
        style={{ marginTop: '0.5rem', fontSize: '1.9rem' }}
      >
        <CountUp value={bytes} mode="bytesValue" />
        <span className="stat-unit">{unit}</span>
      </div>
      {sub && <div className="stat-sub">{sub}</div>}
    </Card>
  );
}

/**
 * The detail query, once per request. The title needs the app's display name
 * and the page needs everything; React's cache() lets generateMetadata and the
 * page share one read. Primitive arguments, because cache() compares them by
 * identity and a fresh Scope object would never hit.
 */
const detailFor = cache((key: string, days: number) => getAppDetail(key, { days }));

export async function generateMetadata({
  params,
}: {
  params: Promise<{ device: string; key: string }>;
}): Promise<Metadata> {
  const { device, key } = await params;
  if (!databaseExists()) return windowsTitle(device);
  const app = detailFor(decodeURIComponent(key), ALL_DAYS);
  return windowsTitle(device, app?.name ?? 'App');
}

export default async function AppDetailPage({
  params,
}: {
  params: Promise<{ device: string; key: string }>;
}) {
  if (!databaseExists()) return <EmptyState />;

  const { device: slug, key } = await params;
  const device = windowsDeviceBySlug(slug);
  if (!device) notFound();
  const base = `/windows/${device.slug}`;
  // Every figure covers all history; Daily usage carries its own range.
  const scope: Scope = { days: ALL_DAYS };

  // An app the user merged into another lives on that one's page.
  const into = mergedInto(decodeURIComponent(key));
  if (into) redirect(`${base}/apps/${encodeURIComponent(into)}`);

  const app = detailFor(decodeURIComponent(key), scope.days);
  const colors = getAppColorMap();
  const icons = getAppIconMap(device.slug, getWindowsAppNames().values());

  // Over all history, no rows means no such app: a 404, not an empty page.
  if (!app) {
    if (getRowCount() === 0) return <EmptyState />;
    notFound();
  }

  // Eligibility is checked here too, not just in the table's link. A pasted or
  // bookmarked URL for a trivial app would otherwise render a page of one bar.
  if (!earnsDetailPage(app.totals.total, app.days)) notFound();

  const perDay = app.days > 0 ? app.totals.total / app.days : 0;
  const downShare = app.totals.total > 0 ? (app.totals.received / app.totals.total) * 100 : 0;

  return (
    <>
      <BackKey href={`${base}/apps`} />
      <div className="page-head">
        <Link href={`${base}/apps`} className="back-link">&larr; All apps</Link>
        <RenameApp
          platform="windows" device={device.slug}
          appKey={app.key} name={app.name} baseName={app.baseName}
          color={rawColorOf(colors, app.name)} customColor={getAppColorOverrides().has(app.key)}
          icon={<AppIcon name={app.name} color={colorOf(colors, app.name)} icons={icons} size="1.1em" />}
        />
        <p>
          {app.name !== app.baseName && (
            <span className="badge" style={{ marginRight: '0.6rem' }} title="Renamed in this dashboard">
              was {app.baseName}
            </span>
          )}
          {app.kind !== 'path' && (
            <span className="badge" style={{ marginRight: '0.6rem' }}>
              {app.kind === 'appx' ? 'store app' : app.kind}
            </span>
          )}
          {app.first && app.last && (
            <>
              {formatDayShort(app.first)} &ndash; {formatDayShort(app.last)} ·{' '}
              {app.days} active {app.days === 1 ? 'day' : 'days'} ·{' '}
              {formatCount(app.rows)} records
            </>
          )}
        </p>
      </div>

      <div className="grid grid--4" style={{ marginBottom: '1.15rem' }}>
        <Stat label="Total" bytes={app.totals.total} delay={0} accent
          sub={`${formatPercent(app.share)} of all attributed traffic`} />
        <Stat label="Downloaded" bytes={app.totals.received} delay={60}
          sub={`${formatPercent(downShare)} of this app`} />
        <Stat label="Uploaded" bytes={app.totals.sent} delay={120}
          sub={`${formatPercent(100 - downShare)} of this app`} />
        <Stat label="Per active day" bytes={perDay} delay={180}
          sub={`across ${app.days} ${app.days === 1 ? 'day' : 'days'}`} />
      </div>

      <AppDailyCard daily={app.daily} delay={240} />

      <div style={{ height: '1.15rem' }} />

      {/* The overview's pair, for this app: 0 on a collected day it moved
          nothing, so the averages compare days, not only its own days. */}
      <RhythmCards daily={app.daily} delay={270} />

      <div style={{ height: '1.15rem' }} />

      <Card delay={300} hover={false}>
        <CardTitle
          sub="Local time, summed over all history"
          aside={<BusiestHour data={app.hourly} />}
        >
          Hour of day
        </CardTitle>
        <HourlyChart data={app.hourly} />
      </Card>

      {app.networks.length > 0 && (
        <>
          <div style={{ height: '1.15rem' }} />
          <Card delay={360} hover={false}>
            <CardTitle sub="Which network this app used. Unnamed profiles fill in as the collector sees them again.">
              By network
            </CardTitle>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr><th>Network</th><th className="num">Total</th><th style={{ width: '45%' }}>Share</th></tr>
                </thead>
                <tbody>
                  {app.networks.map((n) => (
                    <tr key={n.id}>
                      <td>{n.label}</td>
                      <td className="num">{formatBytes(n.bytes)}</td>
                      <td>
                        <div className="bar-track">
                          <div className="bar-fill" style={{
                            width: `${(n.bytes / app.totals.total) * 100}%`,
                            background: 'var(--accent)',
                          }} />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {app.members.length > 1 && (
        <>
          <div style={{ height: '1.15rem' }} />
          <Card delay={400} hover={false}>
            {/*
              Shown only when something was actually merged. This is the answer
              to "why is Claude one row when I run two different Claude
              programs" -- the merge is stated, with the split that produced it,
              rather than left for the reader to infer from a total that looks
              too big.
            */}
            <CardTitle
              sub={`${app.members.length} separate programs are counted together as ${app.name}. Their totals are added; nothing is double-counted.${app.members.some((m) => m.mergedFrom) ? ' Those you merged can be separated again.' : ''}`}
            >
              Merged apps
            </CardTitle>
            <div className="table-wrap">
              <table className="member-table">
                <thead>
                  <tr>
                    <th>Program</th>
                    <th className="num">Active days</th>
                    <th className="num">Total</th>
                    <th style={{ width: '32%' }}>Share of {app.name}</th>
                    {app.members.some((m) => m.mergedFrom) && <th className="undo-col" aria-label="Separate" />}
                  </tr>
                </thead>
                <tbody>
                  {app.members.map((m) => (
                    <tr key={m.key}>
                      <td>
                        <span className="app-cell">
                          <AppIcon name={m.name} color={colorOf(colors, app.name)} icons={icons} />
                          <span className="app-name" title={m.name}>{m.name}</span>
                          {m.mergedFrom && (
                            <span className="badge app-kind" title={`Merged by you, from ${m.mergedFrom.name}`}>merged</span>
                          )}
                        </span>
                      </td>
                      <td className="num" style={{ color: 'var(--text-faint)' }}>{m.days}</td>
                      <td className="num" style={{ fontWeight: 600 }}>{formatBytes(m.bytes)}</td>
                      <td>
                        <div className="bar-track">
                          <div
                            className="bar-fill"
                            style={{
                              width: `${app.totals.total ? (m.bytes / app.totals.total) * 100 : 0}%`,
                              background: colorOf(colors, app.name),
                            }}
                          />
                        </div>
                      </td>
                      {app.members.some((x) => x.mergedFrom) && (
                        <td className="num undo-col">
                          {m.mergedFrom && (
                            <UnmergeButton platform="windows" device={device.slug} appKey={m.mergedFrom.key} name={m.mergedFrom.name} />
                          )}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      {app.identities.length > 1 && (
        <>
          <div style={{ height: '1.15rem' }} />
          <Card delay={420} hover={false}>
            {/*
              Only shown when there is more than one, because that is the
              interesting case: it is the evidence for why several raw strings
              are being presented as one app.
            */}
            <CardTitle sub={`${app.identities.length} raw SRUM identities are grouped under this app - usually different installed versions.`}>
              Grouped from
            </CardTitle>
            <div className="table-wrap">
              <table className="identity-table">
                <thead>
                  <tr><th>SRUM identity</th><th className="num">Total</th></tr>
                </thead>
                <tbody>
                  {app.identities.map((id) => (
                    <tr key={id.identity}>
                      <td className="mono identity-cell" title={id.identity}>{id.identity}</td>
                      <td className="num">{formatBytes(id.bytes)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </>
  );
}
