import { useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  Folder,
  Play,
  Keyboard,
  Settings2,
  Search,
  ChevronsUpDown,
  ChevronRight,
  Droplet,
  Moon,
  Bell,
  Home,
  Layers,
  CircleHelp,
  Github,
  Plus,
  ArrowRight,
  Check,
  Minus,
  Square,
  Copy,
  X,
} from 'lucide-react';
import type { AppState, Preset } from './types';
import { native, openLink } from './api';
import { isMac } from './platform';
import { Miniature } from './Screens';
import { appVersion } from './version';
import { homepage } from '../package.json';
import {
  closeWindow,
  isWindowMaximized,
  minimizeWindow,
  onWindowResized,
  toggleMaximizeWindow,
} from './window-chrome';

export type AppPage =
  | 'stage'
  | 'lighting'
  | 'controller'
  | 'profiles'
  | 'coexist'
  | 'device'
  | 'settings';

export const settingsSubpages: { id: AppPage; name: string }[] = [
  { id: 'settings', name: '一般' },
  { id: 'profiles', name: 'プロファイル' },
  { id: 'coexist', name: '共存設定' },
  { id: 'device', name: 'デバイス' },
];

export function isSettingsPage(page: AppPage): boolean {
  return settingsSubpages.some((s) => s.id === page);
}

interface GlassSidebarProps {
  state: AppState;
  page: AppPage;
  setPage: (page: AppPage) => void;
  clearGlass: boolean;
  setClearGlass: (value: boolean) => void;
  focusMode: boolean;
  setFocusMode: (value: boolean) => void;
  hasNotification: boolean;
  onApplyPreset: (id: string) => void;
  onSavePreset: () => void;
  onOpenPresetsModal: () => void;
  onOpenSetup: () => void;
  toast: (message: string) => void;
}

export function GlassSidebar({
  state,
  page,
  setPage,
  clearGlass,
  setClearGlass,
  focusMode,
  setFocusMode,
  hasNotification,
  onApplyPreset,
  onSavePreset,
  onOpenPresetsModal,
  onOpenSetup,
  toast,
}: GlassSidebarProps) {
  const [flyoutOpen, setFlyoutOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const flyoutRef = useRef<HTMLDivElement>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setFlyoutOpen(false);
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      } else if (e.key === 'Escape') {
        if (flyoutOpen) setFlyoutOpen(false);
        if (searchFocused) {
          setQuery('');
          setSearchFocused(false);
          searchInputRef.current?.blur();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [flyoutOpen, searchFocused]);

  useEffect(() => {
    if (!flyoutOpen && !searchFocused) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        flyoutOpen &&
        flyoutRef.current &&
        !flyoutRef.current.contains(target) &&
        !(target instanceof Element && target.closest('[data-flyout-trigger="presets"]'))
      ) {
        setFlyoutOpen(false);
      }
      if (searchFocused && searchBoxRef.current && !searchBoxRef.current.contains(target)) {
        setSearchFocused(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    return () => window.removeEventListener('mousedown', onPointerDown);
  }, [flyoutOpen, searchFocused]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return { pages: [] as { id: AppPage; name: string }[], presets: [] as Preset[] };
    const allPages: { id: AppPage; name: string; keywords: string }[] = [
      { id: 'lighting', name: 'ホーム · ライティング', keywords: 'home lighting led editor' },
      { id: 'stage', name: '演奏 · ステージ', keywords: 'stage play piano midi practice' },
      { id: 'controller', name: 'コントローラー', keywords: 'controller shortcut desktop' },
      { id: 'settings', name: '設定 · 一般', keywords: 'settings general audio' },
      { id: 'profiles', name: '設定 · プロファイル', keywords: 'profiles auto night' },
      { id: 'coexist', name: '設定 · 共存設定', keywords: 'coexist daw handoff' },
      { id: 'device', name: '設定 · デバイス', keywords: 'device midi diagnostic' },
    ];
    return {
      pages: allPages.filter(
        (item) => item.name.toLowerCase().includes(q) || item.keywords.includes(q),
      ),
      presets: state.presets.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 6),
    };
  }, [query, state.presets]);

  const settingsActive = isSettingsPage(page);
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl K';

  return (
    <aside className="glass-dock" aria-label="サイドバー">
      {!native && <div className="glass-backdrop-art" aria-hidden="true" />}

      <div className="icon-rail">
        <div className="rail-drag-spacer" data-tauri-drag-region>
          <a
            className="brand-badge"
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setFlyoutOpen(false);
              setPage('lighting');
            }}
            aria-label="Keylume ライティング"
          >
            <svg viewBox="0 0 512 512" width="24" height="24" aria-hidden="true">
              <g
                fill="none"
                stroke="#14161b"
                strokeWidth="46"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M138 148v216M246 148v134M246 282l112-134M246 282l112 82" />
              </g>
              <circle cx="384" cy="104" r="24" fill="#5e86f2" />
            </svg>
          </a>
        </div>

        <div className="rail-actions">
          <button
            className={'rail-btn ' + (page === 'lighting' && !flyoutOpen ? 'active' : '')}
            aria-label="クイック切替: ホーム"
            title="ホーム"
            onClick={() => {
              setFlyoutOpen(false);
              setPage('lighting');
            }}
          >
            <Home size={18} strokeWidth={1.85} />
          </button>

          <button
            data-flyout-trigger="presets"
            className={'rail-btn ' + (flyoutOpen ? 'active' : '')}
            aria-label="プリセットフライアウトを開閉"
            aria-expanded={flyoutOpen}
            title="プリセット"
            onClick={() => setFlyoutOpen((v) => !v)}
          >
            <Layers size={18} strokeWidth={1.85} />
          </button>

          <button
            className={'rail-btn ' + (page === 'stage' ? 'active' : '')}
            aria-label="クイック切替: 演奏"
            title="演奏"
            onClick={() => {
              setFlyoutOpen(false);
              setPage('stage');
            }}
          >
            <Play size={17} strokeWidth={1.85} />
          </button>

          <button
            className={'rail-btn ' + (page === 'controller' ? 'active' : '')}
            aria-label="クイック切替: コントローラー"
            title="コントローラー"
            onClick={() => {
              setFlyoutOpen(false);
              setPage('controller');
            }}
          >
            <Keyboard size={18} strokeWidth={1.85} />
          </button>

          <button
            className="rail-btn"
            aria-label="お知らせとセットアップ"
            title="セットアップガイド"
            onClick={() => {
              setFlyoutOpen(false);
              onOpenSetup();
            }}
          >
            <Bell size={18} strokeWidth={1.85} />
            {hasNotification && !focusMode && <span className="rail-notify-dot" />}
          </button>
        </div>

        <div className="rail-bottom">
          <button
            className={'rail-btn ' + (settingsActive ? 'active' : '')}
            aria-label="クイック切替: 設定"
            title="設定"
            onClick={() => {
              setFlyoutOpen(false);
              setPage('settings');
            }}
          >
            <Settings2 size={18} strokeWidth={1.85} />
          </button>
        </div>
      </div>

      <div className="glass-sidebar">
        <div className="sidebar-top-drag" data-tauri-drag-region />

        <div className="sidebar-search-wrap" ref={searchBoxRef}>
          <label className="sidebar-search">
            <Search size={14} strokeWidth={2} aria-hidden="true" />
            <input
              ref={searchInputRef}
              aria-label="クイック検索"
              placeholder="検索"
              value={query}
              onFocus={() => setSearchFocused(true)}
              onChange={(e) => setQuery(e.target.value)}
            />
            <kbd>{shortcutLabel}</kbd>
          </label>

          {searchFocused && query.trim().length > 0 && (
            <div className="search-popover" role="listbox" aria-label="検索結果">
              {searchResults.pages.map((item) => (
                <button
                  key={item.id}
                  className="search-result-row"
                  onClick={() => {
                    setPage(item.id);
                    setQuery('');
                    setSearchFocused(false);
                  }}
                >
                  <span>{item.name}</span>
                  <small>画面</small>
                </button>
              ))}
              {searchResults.presets.map((p) => (
                <button
                  key={p.id}
                  className="search-result-row"
                  onClick={() => {
                    onApplyPreset(p.id);
                    setPage('lighting');
                    setQuery('');
                    setSearchFocused(false);
                  }}
                >
                  <span>{p.name}</span>
                  <small>プリセット</small>
                </button>
              ))}
              {searchResults.pages.length === 0 && searchResults.presets.length === 0 && (
                <div className="search-empty">該当する項目がありません</div>
              )}
            </div>
          )}
        </div>

        <button
          data-flyout-trigger="presets"
          className="workspace-switcher"
          onClick={() => setFlyoutOpen((v) => !v)}
          aria-expanded={flyoutOpen}
          aria-label="現在のプリセットを切り替え"
        >
          <span className="workspace-switcher-text">
            <strong>Keylume</strong>
            <small>{state.preset.name}</small>
          </span>
          <ChevronsUpDown size={15} />
        </button>

        <div className="sidebar-section-label">WORKSPACE</div>
        <nav className="sidebar-nav" aria-label="メインナビゲーション">
          <button
            className={'nav-item ' + (page === 'lighting' && !flyoutOpen ? 'active' : '')}
            aria-current={page === 'lighting' ? 'page' : undefined}
            onClick={() => {
              setFlyoutOpen(false);
              setPage('lighting');
            }}
          >
            <LayoutGrid size={16} strokeWidth={1.9} />
            <span>ホーム</span>
          </button>

          <button
            data-flyout-trigger="presets"
            className={'nav-item ' + (flyoutOpen ? 'active' : '')}
            aria-expanded={flyoutOpen}
            onClick={() => setFlyoutOpen((v) => !v)}
          >
            <Folder size={16} strokeWidth={1.9} />
            <span>プリセット</span>
            <ChevronRight size={14} className="nav-chevron" />
          </button>

          <button
            className={'nav-item ' + (page === 'stage' ? 'active' : '')}
            aria-current={page === 'stage' ? 'page' : undefined}
            onClick={() => {
              setFlyoutOpen(false);
              setPage('stage');
            }}
          >
            <Play size={16} strokeWidth={1.9} />
            <span>演奏</span>
            {!focusMode && state.settings.piano.enabled && (
              <span className="nav-badge" aria-hidden="true">
                ON
              </span>
            )}
          </button>

          <button
            className={'nav-item ' + (page === 'controller' ? 'active' : '')}
            aria-current={page === 'controller' ? 'page' : undefined}
            onClick={() => {
              setFlyoutOpen(false);
              setPage('controller');
            }}
          >
            <Keyboard size={16} strokeWidth={1.9} />
            <span>コントローラー</span>
            {!focusMode && state.settings.controller.enabled && (
              <span className="nav-badge" aria-hidden="true">
                {state.settings.controller.mode === 'desktop' ? 'PC' : '演奏'}
              </span>
            )}
          </button>

          <button
            className={'nav-item ' + (settingsActive ? 'active' : '')}
            aria-current={settingsActive ? 'page' : undefined}
            onClick={() => {
              setFlyoutOpen(false);
              setPage('settings');
            }}
          >
            <Settings2 size={16} strokeWidth={1.9} />
            <span>設定</span>
          </button>
        </nav>

        <div className="sidebar-section-label sidebar-pref-label">PREFERENCES</div>
        <div className="sidebar-prefs">
          <label className="glass-toggle-item">
            <Droplet size={15} strokeWidth={1.9} />
            <span>Clear glass</span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Clear glass"
              checked={clearGlass}
              onChange={(e) => setClearGlass(e.target.checked)}
            />
            <i aria-hidden="true" />
          </label>

          <label className="glass-toggle-item">
            <Moon size={15} strokeWidth={1.9} />
            <span>Focus mode</span>
            <input
              type="checkbox"
              role="switch"
              aria-label="Focus mode"
              checked={focusMode}
              onChange={(e) => setFocusMode(e.target.checked)}
            />
            <i aria-hidden="true" />
          </label>
        </div>

        <div className="sidebar-footer">
          <div className="sidebar-links">
            <a
              className="sidebar-link repository-link"
              href={homepage}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => {
                if (native) {
                  event.preventDefault();
                  void openLink(homepage).catch((error) => toast(String(error)));
                }
              }}
            >
              <Github size={14} aria-hidden="true" />
              <span>GitHubリポジトリ</span>
            </a>
            <button className="sidebar-link" onClick={onOpenSetup}>
              <CircleHelp size={14} aria-hidden="true" />
              <span>セットアップガイド</span>
            </button>
          </div>
          <span className="sidebar-version">v{appVersion}</span>
        </div>
      </div>

      {flyoutOpen && (
        <div
          ref={flyoutRef}
          className="glass-flyout"
          role="dialog"
          aria-label="プリセットクイックメニュー"
        >
          <div className="flyout-header">
            <div className="flyout-title">
              <strong>プリセット</strong>
              <span>{state.presets.length}</span>
            </div>
            <button
              className="flyout-add"
              aria-label="現在のプリセットを新規保存"
              title="現在のプリセットを保存"
              onClick={() => {
                setFlyoutOpen(false);
                onSavePreset();
              }}
            >
              <Plus size={15} />
            </button>
          </div>

          <div className="flyout-list">
            {state.presets.map((p) => {
              const active = p.id === state.preset.id;
              return (
                <button
                  key={p.id}
                  className={'flyout-item ' + (active ? 'active' : '')}
                  onClick={() => {
                    onApplyPreset(p.id);
                    setFlyoutOpen(false);
                    setPage('lighting');
                  }}
                >
                  <div className="flyout-thumb">
                    <Miniature preset={p} layout={state.layout} />
                  </div>
                  <div className="flyout-item-text">
                    <strong>{p.name}</strong>
                    <small>
                      {p.layers.length} レイヤー · {p.builtin ? '標準' : 'カスタム'}
                    </small>
                  </div>
                  {active ? (
                    <Check size={14} className="flyout-check" />
                  ) : (
                    <ChevronRight size={14} className="flyout-arrow" />
                  )}
                </button>
              );
            })}
          </div>

          <div className="flyout-footer">
            <button
              className="flyout-view-all"
              onClick={() => {
                setFlyoutOpen(false);
                onOpenPresetsModal();
              }}
            >
              <span>すべてのプリセットを管理</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>
      )}
    </aside>
  );
}

export function WindowControls() {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!native) return;
    const sync = () => {
      void isWindowMaximized().then(setMaximized);
    };
    sync();
    return onWindowResized(sync);
  }, []);

  if (!native) return null;

  return (
    <div className="window-controls" aria-label="ウィンドウ操作">
      <button
        className="win-btn"
        aria-label="最小化"
        title="最小化"
        onClick={() => void minimizeWindow()}
      >
        <Minus size={13} />
      </button>
      <button
        className="win-btn"
        aria-label={maximized ? '元のサイズに戻す' : '最大化'}
        title={maximized ? '元のサイズに戻す' : '最大化'}
        onClick={() => void toggleMaximizeWindow()}
      >
        {maximized ? <Copy size={11} /> : <Square size={11} />}
      </button>
      <button
        className="win-btn win-close"
        aria-label="閉じる"
        title="閉じる"
        onClick={() => void closeWindow()}
      >
        <X size={14} />
      </button>
    </div>
  );
}
