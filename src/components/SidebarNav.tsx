import React, { useState } from 'react';
import { AVATARS } from '../data/matchData';
import { PlayerAvatar } from './PlayerAvatar';

export type NavSection =
  | 'play'
  | 'play_gm'
  | 'tournaments'
  | 'puzzles'
  | 'openings'
  | 'learn'
  | 'watch'
  | 'analysis'
  | 'social'
  | 'profile';

interface SidebarNavProps {
  activeSection: NavSection;
  onSelectSection: (section: NavSection) => void;
  onOpenSettings: () => void;
  userRating: number;
}

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: string }> = [
  { id: 'play', label: 'Play', icon: 'swords' },
  { id: 'play_gm', label: 'Play GM', icon: 'military_tech' },
  { id: 'tournaments', label: 'Tournaments', icon: 'emoji_events' },
  { id: 'puzzles', label: 'Puzzles', icon: 'extension' },
  { id: 'openings', label: 'Openings', icon: 'menu_book' },
  { id: 'learn', label: 'Learn', icon: 'school' },
  { id: 'watch', label: 'Watch', icon: 'live_tv' },
  { id: 'analysis', label: 'Analysis', icon: 'query_stats' },
  { id: 'social', label: 'Social', icon: 'group' },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeSection,
  onSelectSection,
  onOpenSettings,
  userRating,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (section: NavSection) => {
    onSelectSection(section);
    setMobileMenuOpen(false);
  };

  return (
    <>
      {/* Mobile Header Bar */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between px-gutter-md py-gutter-sm bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-b border-light-outline-variant dark:border-dark-outline-variant">
        <button
          type="button"
          onClick={() => handleNavClick('play')}
          className="flex items-center gap-gutter-sm rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
        >
          <span className="inline-flex items-center justify-center w-8 h-8 rounded bg-light-primary text-light-on-primary">
            <svg viewBox="0 0 24 24" className="w-4 h-4" fill="currentColor" aria-hidden="true">
              <path d="M19 22H5v-2h14v2M17 18H7l1.5-5.5L6 10l2-5 3 2 1-3 1 3 3-2 2 5-2.5 2.5L17 18z" />
            </svg>
          </span>
          <span className="font-bauhaus text-title-lg tracking-wide text-light-on-surface dark:text-dark-on-surface">
            <span className="text-light-primary dark:text-dark-primary">chess</span>all3gna
          </span>
        </button>

        <button
          type="button"
          aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMobileMenuOpen((v) => !v)}
          className="inline-flex items-center justify-center w-10 h-10 rounded border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface"
        >
          <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
            {mobileMenuOpen ? 'close' : 'menu'}
          </span>
        </button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-x-0 top-[57px] z-30 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-b border-light-outline-variant dark:border-dark-outline-variant p-gutter-md shadow-lg">
          <nav aria-label="Mobile navigation" className="grid grid-cols-2 gap-gutter-xs">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded font-body text-label-lg transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[20px] ${isActive ? 'filled' : ''}`}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleNavClick('profile')}
              className={`flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded font-body text-label-lg transition-colors whitespace-nowrap ${
                activeSection === 'profile'
                  ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
              }`}
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                person
              </span>
              <span>Profile</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onOpenSettings();
              }}
              className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded font-body text-label-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                settings
              </span>
              <span>Settings</span>
            </button>
          </nav>
        </div>
      )}

      {/* Desktop Left Navigation Rail */}
      <aside className="hidden md:flex w-56 shrink-0 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-r border-light-outline-variant dark:border-dark-outline-variant p-gutter-md flex-col justify-between min-h-screen">
        <div className="flex flex-col gap-gutter-lg">
          {/* Brand Mark */}
          <button
            type="button"
            onClick={() => handleNavClick('play')}
            className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="inline-flex items-center justify-center w-9 h-9 rounded bg-light-primary text-light-on-primary shrink-0">
              <svg viewBox="0 0 24 24" className="w-5 h-5" fill="currentColor" aria-hidden="true">
                <path d="M19 22H5v-2h14v2M17 18H7l1.5-5.5L6 10l2-5 3 2 1-3 1 3 3-2 2 5-2.5 2.5L17 18z" />
              </svg>
            </span>
            <span className="font-bauhaus text-headline-md tracking-wide text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
              <span className="text-light-primary dark:text-dark-primary">chess</span>all3gna
            </span>
          </button>

          {/* Primary Navigation */}
          <nav aria-label="Primary navigation" className="flex flex-col gap-gutter-xs">
            {NAV_ITEMS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleNavClick(item.id)}
                  className={`flex items-center gap-gutter-sm px-gutter-sm py-gutter-sm rounded font-body text-label-lg transition-colors duration-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
                    isActive
                      ? 'bg-light-surface-variant dark:bg-dark-surface-variant text-light-primary dark:text-dark-primary'
                      : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span
                    className={`material-symbols-outlined text-[20px] ${isActive ? 'filled' : ''}`}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom User Profile & Settings */}
        <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-light-outline-variant dark:border-dark-outline-variant">
          <button
            type="button"
            aria-current={activeSection === 'profile' ? 'page' : undefined}
            onClick={() => handleNavClick('profile')}
            className={`flex items-center gap-gutter-sm px-gutter-xs py-gutter-xs rounded text-left transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary ${
              activeSection === 'profile'
                ? 'bg-light-surface-variant dark:bg-dark-surface-variant'
                : 'hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low'
            }`}
          >
            <PlayerAvatar
              src={AVATARS.elena}
              name="Elena Vance"
              sizeClass="w-9 h-9"
              roundedClass="rounded-full"
              showOnline
              onlineLabel="Player online"
            />
            <div className="min-w-0 flex-1">
              <p className="font-headline text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                Elena Vance
              </p>
              <p className="font-mono text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                {userRating.toLocaleString()} Blitz
              </p>
            </div>
            <span
              className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0"
              aria-hidden="true"
            >
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low hover:text-light-on-surface dark:hover:text-dark-on-surface font-body text-label-md transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              settings
            </span>
            <span>Settings</span>
          </button>
        </div>
      </aside>
    </>
  );
};
