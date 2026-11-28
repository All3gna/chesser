import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AVATARS, EloHistoryPoint } from '../data/matchData';
import { PastMatchRecord } from '../data/matchHistoryData';
import { MatchReplayModal } from './MatchReplayModal';
import { PlayerAvatar } from './PlayerAvatar';
import { AppSettings } from './SettingsModal';

interface ProfileViewProps {
  userRating: number;
  ratingHistory: EloHistoryPoint[];
  matchHistory: PastMatchRecord[];
  settings: AppSettings;
  onStartPlay: () => void;
}

type TimeRange = '7D' | '30D' | '90D' | 'ALL';
type MatchResultFilter = 'ALL' | 'Win' | 'Draw' | 'Loss';

const RANGE_OPTIONS: Array<{ id: TimeRange; label: string; maxDays: number | null }> = [
  { id: '7D', label: '7D', maxDays: 7 },
  { id: '30D', label: '30D', maxDays: 30 },
  { id: '90D', label: '90D', maxDays: 90 },
  { id: 'ALL', label: 'All', maxDays: null },
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  userRating,
  ratingHistory,
  matchHistory,
  settings,
  onStartPlay,
}) => {
  const [range, setRange] = useState<TimeRange>('ALL');
  const [resultFilter, setResultFilter] = useState<MatchResultFilter>('ALL');
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(null);

  const selectedMatch = useMemo(
    () => matchHistory.find((m) => m.id === selectedMatchId) ?? null,
    [matchHistory, selectedMatchId]
  );

  const filteredMatches = useMemo(() => {
    if (resultFilter === 'ALL') return matchHistory;
    return matchHistory.filter((m) => m.result === resultFilter);
  }, [matchHistory, resultFilter]);

  const filteredHistory = useMemo(() => {
    const opt = RANGE_OPTIONS.find((r) => r.id === range);
    if (!opt || opt.maxDays === null) return ratingHistory;
    const sliced = ratingHistory.filter((p) => p.daysAgo <= opt.maxDays!);
    return sliced.length >= 2 ? sliced : ratingHistory.slice(-2);
  }, [ratingHistory, range]);

  const stats = useMemo(() => {
    const allRatings = ratingHistory.map((p) => p.rating);
    const peakRating = Math.max(userRating, ...allRatings);
    const firstInRange = filteredHistory[0]?.rating ?? userRating;
    const lastInRange = filteredHistory[filteredHistory.length - 1]?.rating ?? userRating;
    const periodDelta = lastInRange - firstInRange;

    const wins = filteredHistory.filter((p) => p.result === 'Win').length;
    const draws = filteredHistory.filter((p) => p.result === 'Draw').length;
    const losses = filteredHistory.filter((p) => p.result === 'Loss').length;
    const total = filteredHistory.length || 1;
    const winRate = Math.round((wins / total) * 100);

    const minChart = Math.min(...filteredHistory.map((p) => p.rating));
    const maxChart = Math.max(...filteredHistory.map((p) => p.rating));

    return {
      peakRating,
      periodDelta,
      wins,
      draws,
      losses,
      winRate,
      yMin: Math.floor((minChart - 20) / 10) * 10,
      yMax: Math.ceil((maxChart + 20) / 10) * 10,
      baseline: firstInRange,
    };
  }, [ratingHistory, filteredHistory, userRating]);

  const isDark = settings.theme === 'dark';
  const strokeColor = isDark ? '#B7C4FF' : '#0037B0';
  const gridColor = isDark ? '#323538' : '#E0E3E6';
  const axisTextColor = isDark ? '#C4C5D7' : '#434655';

  return (
    <div className="w-full max-w-[1040px] flex flex-col gap-gutter-lg">
      {/* Player Identity & Key Rating Metrics */}
      <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-md min-w-0">
            <PlayerAvatar
              src={AVATARS.elena}
              name="Elena Vance"
              sizeClass="w-14 h-14"
              roundedClass="rounded-full"
              showOnline
              onlineLabel="Player online"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-gutter-xs">
                <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                  Elena Vance
                </h1>
                <span className="px-1.5 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-mono text-label-sm">
                  US
                </span>
              </div>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Blitz Rating Profile · Member since Sep 2026
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onStartPlay}
            className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm min-h-[40px] rounded bg-light-primary text-light-on-primary font-body text-label-lg hover:bg-light-primary-container transition-colors whitespace-nowrap"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              swords
            </span>
            <span>Play Rated Match</span>
          </button>
        </div>

        {/* 4-Column Summary Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Current Blitz Elo
            </p>
            <p className="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {userRating.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Peak Rating
            </p>
            <p className="font-mono text-headline-md font-bold text-light-primary dark:text-dark-primary tabular-nums">
              {stats.peakRating.toLocaleString()}
            </p>
          </div>
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Period Trend ({range})
            </p>
            <p
              className={`font-mono text-headline-md font-bold tabular-nums ${
                stats.periodDelta > 0
                  ? 'text-success'
                  : stats.periodDelta < 0
                  ? 'text-light-error dark:text-dark-error'
                  : 'text-light-on-surface dark:text-dark-on-surface'
              }`}
            >
              {stats.periodDelta > 0 ? `+${stats.periodDelta}` : stats.periodDelta} Elo
            </p>
          </div>
          <div>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Record ({range})
            </p>
            <p className="font-mono text-headline-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {stats.wins}W-{stats.draws}D-{stats.losses}L
            </p>
            <p className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              {stats.winRate}% win rate
            </p>
          </div>
        </div>
      </section>

      {/* Recharts Elo Rating History Chart */}
      <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg flex flex-col gap-gutter-md">
        <header className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Elo Rating History
            </h2>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Updates automatically after every rated match and tournament game
            </p>
          </div>

          {/* Timeframe Filter Controls */}
          <div
            role="group"
            aria-label="Rating history timeframe"
            className="flex items-center gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
          >
            {RANGE_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setRange(opt.id)}
                className={`px-3 py-1 rounded-sm font-mono text-label-md transition-colors whitespace-nowrap ${
                  range === opt.id
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </header>

        <div className="w-full h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={filteredHistory}
              margin={{ top: 12, right: 16, left: -8, bottom: 4 }}
            >
              <defs>
                <linearGradient id="eloGradient" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.22} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="date"
                stroke={axisTextColor}
                tick={{ fontSize: 11, fontFamily: 'Geist Mono, monospace', fill: axisTextColor }}
                tickLine={false}
                axisLine={{ stroke: gridColor }}
              />
              <YAxis
                domain={[stats.yMin, stats.yMax]}
                stroke={axisTextColor}
                tick={{ fontSize: 11, fontFamily: 'Geist Mono, monospace', fill: axisTextColor }}
                tickLine={false}
                axisLine={false}
                width={52}
              />
              <ReferenceLine
                y={stats.baseline}
                stroke={axisTextColor}
                strokeDasharray="4 4"
                strokeOpacity={0.45}
              />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const pt = payload[0].payload as EloHistoryPoint;
                  return (
                    <div className="rounded border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container-high px-gutter-md py-gutter-sm shadow-md">
                      <div className="flex items-center justify-between gap-gutter-md">
                        <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          {pt.date} · {pt.timeControl}
                        </span>
                        <span
                          className={`font-mono text-label-sm font-bold tabular-nums ${
                            pt.delta > 0
                              ? 'text-success'
                              : pt.delta < 0
                              ? 'text-light-error dark:text-dark-error'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {pt.delta > 0 ? `+${pt.delta}` : pt.delta === 0 ? '±0' : pt.delta}
                        </span>
                      </div>
                      <p className="font-mono text-title-md font-bold text-light-on-surface dark:text-dark-on-surface tabular-nums mt-0.5">
                        {pt.rating.toLocaleString()} Elo
                      </p>
                      <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant mt-0.5">
                        {pt.result} vs {pt.opponent}
                      </p>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="rating"
                stroke={strokeColor}
                strokeWidth={2.5}
                fillOpacity={1}
                fill="url(#eloGradient)"
                activeDot={{
                  r: 5,
                  fill: strokeColor,
                  stroke: isDark ? '#101416' : '#FFFFFF',
                  strokeWidth: 2,
                }}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Interactive Match History with Mistake Review */}
      <section className="rounded-md bg-light-surface-container-lowest dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant overflow-hidden">
        <header className="px-gutter-lg py-gutter-md border-b border-light-outline-variant dark:border-dark-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm">
          <div>
            <h2 className="font-headline text-title-md text-light-on-surface dark:text-dark-on-surface">
              Match History ({filteredMatches.length} games)
            </h2>
            <p className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Click any past game to open the move-by-move replay board and review mistakes
            </p>
          </div>

          <div
            role="group"
            aria-label="Filter match history by result"
            className="flex items-center gap-1 p-1 rounded bg-light-surface-container dark:bg-dark-surface-container border border-light-outline-variant dark:border-dark-outline-variant"
          >
            {(['ALL', 'Win', 'Draw', 'Loss'] as MatchResultFilter[]).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setResultFilter(f)}
                className={`px-2.5 py-1 rounded-sm font-body text-label-md transition-colors whitespace-nowrap ${
                  resultFilter === f
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-high text-light-on-surface dark:text-dark-on-surface shadow-sm font-semibold'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                {f === 'ALL' ? 'All' : f === 'Win' ? 'Wins' : f === 'Draw' ? 'Draws' : 'Losses'}
              </button>
            ))}
          </div>
        </header>

        <div className="overflow-x-auto max-h-[380px] overflow-y-auto">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant font-body text-label-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
              <tr>
                <th className="py-gutter-xs px-gutter-md">Date</th>
                <th className="py-gutter-xs px-gutter-md">Opponent</th>
                <th className="py-gutter-xs px-gutter-md">Opening</th>
                <th className="py-gutter-xs px-gutter-md">Result</th>
                <th className="py-gutter-xs px-gutter-md text-right">Moves</th>
                <th className="py-gutter-xs px-gutter-md text-right">Rating</th>
                <th className="py-gutter-xs px-gutter-md text-right">Review</th>
              </tr>
            </thead>
            <tbody className="font-mono text-mono-md tabular-nums">
              {filteredMatches.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-gutter-lg px-gutter-md text-center font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant"
                  >
                    No {resultFilter.toLowerCase()} matches recorded yet.
                  </td>
                </tr>
              ) : (
                filteredMatches.map((m, idx) => (
                  <tr
                    key={m.id}
                    onClick={() => setSelectedMatchId(m.id)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelectedMatchId(m.id);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`Review match vs ${m.opponent} on ${m.date}`}
                    className={`cursor-pointer transition-colors hover:bg-light-surface-variant/65 dark:hover:bg-dark-surface-variant/65 focus-visible:outline-none focus-visible:bg-light-surface-variant dark:focus-visible:bg-dark-surface-variant ${
                      idx % 2 === 0
                        ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container-low'
                    }`}
                  >
                    <td className="py-2.5 px-gutter-md text-light-on-surface-variant dark:text-dark-on-surface-variant whitespace-nowrap">
                      <div>{m.date}</div>
                      <div className="font-body text-label-sm">{m.timeControl}</div>
                    </td>
                    <td className="py-2.5 px-gutter-md">
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-3 h-3 rounded-xs shrink-0 border border-light-outline-variant dark:border-dark-outline-variant ${
                            m.userColor === 'w' ? 'bg-white' : 'bg-slate-900'
                          }`}
                          title={m.userColor === 'w' ? 'Played as White' : 'Played as Black'}
                        />
                        <span className="font-body text-label-lg text-light-on-surface dark:text-dark-on-surface">
                          {m.opponent}
                        </span>
                        <span className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          ({m.opponentRating})
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-gutter-md font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {m.opening}
                    </td>
                    <td className="py-2.5 px-gutter-md whitespace-nowrap">
                      <span
                        className={`font-body text-label-md font-semibold ${
                          m.result === 'Win'
                            ? 'text-success'
                            : m.result === 'Loss'
                            ? 'text-light-error dark:text-dark-error'
                            : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                        }`}
                      >
                        {m.result}
                      </span>
                      <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        {' '}
                        · {m.reason}
                      </span>
                    </td>
                    <td className="py-2.5 px-gutter-md text-right text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {Math.ceil(m.moves.length / 2)}
                    </td>
                    <td className="py-2.5 px-gutter-md text-right whitespace-nowrap">
                      {m.rated ? (
                        <span
                          className={`font-bold ${
                            m.ratingDelta > 0
                              ? 'text-success'
                              : m.ratingDelta < 0
                              ? 'text-light-error dark:text-dark-error'
                              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                          }`}
                        >
                          {m.ratingDelta > 0
                            ? `+${m.ratingDelta}`
                            : m.ratingDelta === 0
                            ? '±0'
                            : m.ratingDelta}
                        </span>
                      ) : (
                        <span className="font-body text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Unrated
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-gutter-md text-right">
                      <span className="inline-flex items-center gap-1 font-headline text-label-md text-light-primary dark:text-dark-primary">
                        <span>Replay</span>
                        <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                          chevron_right
                        </span>
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedMatch && (
        <MatchReplayModal
          match={selectedMatch}
          settings={settings}
          onClose={() => setSelectedMatchId(null)}
        />
      )}
    </div>
  );
};
