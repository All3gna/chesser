/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AnalysisView } from './components/AnalysisView';
import { LearnView } from './components/LearnView';
import { LiveMatchArena } from './components/LiveMatchArena';
import { OpeningExplorerView } from './components/OpeningExplorerView';
import { PlayGmView } from './components/PlayGmView';
import { ProfileView } from './components/ProfileView';
import { PuzzlesView } from './components/PuzzlesView';
import { ChessThemeProvider } from './components/ChessThemeContext';
import { AppSettings, SettingsModal } from './components/SettingsModal';
import { NavSection, SidebarNav } from './components/SidebarNav';
import { SocialView } from './components/SocialView';
import { TournamentsView } from './components/TournamentsView';
import { WatchView } from './components/WatchView';
import { Color } from 'chess.js';
import { EloHistoryPoint, INITIAL_ELO_HISTORY, PlayerProfile, TimeControl } from './data/matchData';
import { INITIAL_MATCH_HISTORY, PastMatchRecord } from './data/matchHistoryData';

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  soundEnabled: true,
  showCoordinates: true,
  showLegalMoves: true,
  autoQueen: false,
  pieceDesignId: 'staunton_classic',
  boardThemeId: 'tournament_slate',
};

const SETTINGS_STORAGE_KEY = 'grandsquare_settings_v1';

function loadInitialSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export default function App() {
  const [activeSection, setActiveSection] = useState<NavSection>('play');
  const [userRating, setUserRating] = useState<number>(1842);
  const [ratingHistory, setRatingHistory] = useState<EloHistoryPoint[]>(INITIAL_ELO_HISTORY);
  const [matchHistory, setMatchHistory] = useState<PastMatchRecord[]>(INITIAL_MATCH_HISTORY);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [settings, setSettings] = useState<AppSettings>(loadInitialSettings);

  const [opponentOverride, setOpponentOverride] = useState<{
    profile: PlayerProfile;
    rated?: boolean;
    timeControl?: TimeControl;
    color?: Color;
  } | null>(null);
  const [fenOverride, setFenOverride] = useState<{
    fen: string;
    title: string;
    eco: string;
  } | null>(null);
  const [reviewGameOverride, setReviewGameOverride] = useState<{
    moves: string[];
    label: string;
  } | null>(null);
  const [pvpJoinCode, setPvpJoinCode] = useState<string | null>(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('join');
      return code ? code.trim().toUpperCase() : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // ignore storage errors in restricted contexts
    }
  }, [settings]);

  const handleUpdateRating = (
    delta: number,
    meta?: { opponent: string; result: 'Win' | 'Draw' | 'Loss'; timeControl: string }
  ) => {
    setUserRating((prevRating) => {
      const nextRating = Math.max(100, prevRating + delta);
      const todayLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
      });
      setRatingHistory((prevHist) => [
        ...prevHist,
        {
          id: `live-${Date.now()}`,
          date: todayLabel,
          daysAgo: 0,
          rating: nextRating,
          delta,
          opponent: meta?.opponent ?? 'Rated Opponent',
          result: meta?.result ?? (delta > 0 ? 'Win' : delta < 0 ? 'Loss' : 'Draw'),
          timeControl: meta?.timeControl ?? '3|2 Blitz',
        },
      ]);
      return nextRating;
    });
  };

  const handleRecordMatch = (
    record: Omit<PastMatchRecord, 'id' | 'date' | 'ratingAfter'>
  ) => {
    const todayLabel = new Date().toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
    });
    setMatchHistory((prev) => [
      {
        ...record,
        id: `match-${Date.now()}`,
        date: todayLabel,
        ratingAfter: Math.max(100, userRating + record.ratingDelta),
      },
      ...prev,
    ]);
  };

  return (
    <ChessThemeProvider
      pieceDesignId={settings.pieceDesignId}
      boardThemeId={settings.boardThemeId}
    >
      <div className="min-h-screen flex flex-col md:flex-row bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface">
        <SidebarNav
          activeSection={activeSection}
          onSelectSection={setActiveSection}
          onOpenSettings={() => setSettingsOpen(true)}
          userRating={userRating}
        />

        <main className="flex-1 p-gutter-md md:p-gutter-lg flex items-start md:items-center justify-center">
          {activeSection === 'play' && (
            <LiveMatchArena
              settings={settings}
              onToggleSound={() =>
                setSettings((s) => ({ ...s, soundEnabled: !s.soundEnabled }))
              }
              userRating={userRating}
              onUpdateRating={handleUpdateRating}
              onRecordMatch={handleRecordMatch}
              selectedOpponentOverride={opponentOverride}
              initialFenOverride={fenOverride}
              onConsumeOverrides={() => {
                setOpponentOverride(null);
                setFenOverride(null);
              }}
              initialJoinCode={pvpJoinCode}
              onConsumeJoinCode={() => {
                setPvpJoinCode(null);
                try {
                  if (window.location.search.includes('join=')) {
                    window.history.replaceState({}, '', window.location.pathname);
                  }
                } catch {
                  // ignore
                }
              }}
            />
          )}

        {activeSection === 'play_gm' && (
          <PlayGmView
            settings={settings}
            userRating={userRating}
            onStartGmMatch={({ opponent, timeControl, rated, color }) => {
              setOpponentOverride({ profile: opponent, rated, timeControl, color });
              setActiveSection('play');
            }}
            onAnalyzeGame={(moves, label) => {
              setReviewGameOverride({ moves, label });
              setActiveSection('analysis');
            }}
          />
        )}

        {activeSection === 'tournaments' && (
          <TournamentsView
            settings={settings}
            userRating={userRating}
            onUpdateRating={handleUpdateRating}
            onRecordMatch={handleRecordMatch}
          />
        )}

        {activeSection === 'puzzles' && <PuzzlesView settings={settings} />}

        {activeSection === 'openings' && (
          <OpeningExplorerView
            settings={settings}
            onPracticePosition={(fen, title, eco) => {
              setFenOverride({ fen, title, eco });
              setActiveSection('play');
            }}
          />
        )}

        {activeSection === 'learn' && (
          <LearnView
            settings={settings}
            onPracticePosition={(fen, title, eco) => {
              setFenOverride({ fen, title, eco });
              setActiveSection('play');
            }}
          />
        )}

        {activeSection === 'watch' && (
          <WatchView
            settings={settings}
            onAnalyzeGame={(moves, label) => {
              setReviewGameOverride({ moves, label });
              setActiveSection('analysis');
            }}
          />
        )}

        {activeSection === 'analysis' && (
          <AnalysisView
            settings={settings}
            reviewGameOverride={reviewGameOverride}
            onConsumeReviewOverride={() => setReviewGameOverride(null)}
          />
        )}

        {activeSection === 'social' && (
          <SocialView
            onChallengeOpponent={(profile, rated) => {
              setOpponentOverride({ profile, rated });
              setActiveSection('play');
            }}
            userRating={userRating}
            userName="Elena Vance"
            settings={settings}
            onNavigatePlayGm={() => setActiveSection('play_gm')}
          />
        )}

        {activeSection === 'profile' && (
          <ProfileView
            userRating={userRating}
            ratingHistory={ratingHistory}
            matchHistory={matchHistory}
            settings={settings}
            onStartPlay={() => setActiveSection('play')}
          />
        )}
      </main>

        <SettingsModal
          open={settingsOpen}
          settings={settings}
          onUpdate={(patch) => setSettings((s) => ({ ...s, ...patch }))}
          onClose={() => setSettingsOpen(false)}
        />
      </div>
    </ChessThemeProvider>
  );
}
