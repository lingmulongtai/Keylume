import { useCallback, useEffect, useRef, useState } from 'react';
import {
  LayoutGrid,
  Radio,
  Keyboard,
  Settings2,
  Sun,
  Pause,
  Play,
  ChevronRight,
  X,
  Save,
  AlertCircle,
} from 'lucide-react';
import type { AppState, Preset, Settings, Status } from './types';
import { uid } from './types';
import { getState, command, subscribe, native } from './api';
import Editor from './Editor';
import Stage from './stage/Stage';
import Controller from './ControllerScreen';
import { settingsDiff, mergeSettings } from './settings-patch';
import {
  PresetsScreen,
  ProfilesScreen,
  CoexistScreen,
  DeviceScreen,
  SettingsScreen,
  SetupWizard,
} from './Screens';
import { Modal } from './components';
import { useUpdates, UpdateBanner } from './Updates';
import {
  GlassSidebar,
  WindowControls,
  isSettingsPage,
  settingsSubpages,
  type AppPage,
} from './GlassShell';
import { setWindowGlass, toggleMaximizeWindow } from './window-chrome';

const statusLabels: Record<string, string> = {
  starting: '接続を準備中',
  preview: 'プレビュー',
  connected: '接続中',
  disconnected: '未接続',
  paused: '一時停止',
  handoff: '待機中 · DAW 使用中',
  unsupported: '未対応モデル',
};

const pageMeta: Record<AppPage, { label: string; icon: typeof LayoutGrid }> = {
  lighting: { label: 'ホーム', icon: LayoutGrid },
  stage: { label: '演奏', icon: Play },
  controller: { label: 'コントローラー', icon: Keyboard },
  settings: { label: '設定 · 一般', icon: Settings2 },
  profiles: { label: '設定 · プロファイル', icon: Settings2 },
  coexist: { label: '設定 · 共存設定', icon: Settings2 },
  device: { label: '設定 · デバイス', icon: Settings2 },
};

function readBoolPref(key: string, fallback: boolean): boolean {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === '1';
  } catch {
    return fallback;
  }
}

export default function App() {
  const [state, setState] = useState<AppState | null>(null),
    [page, setPage] = useState<AppPage>('lighting'),
    [notice, setNotice] = useState(''),
    [error, setError] = useState(''),
    [setup, setSetup] = useState(false),
    [presetsModal, setPresetsModal] = useState(false),
    [saveName, setSaveName] = useState<string | null>(null),
    [clearGlass, setClearGlass] = useState(() => readBoolPref('keylume-ui-clear-glass', false)),
    [focusMode, setFocusMode] = useState(() => readBoolPref('keylume-ui-focus-mode', false));

  const latest = useRef(state);
  latest.current = state;
  const queue = useRef<Promise<unknown>>(Promise.resolve()),
    revision = useRef(0),
    timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined),
    pending = useRef<{ name: string; args: Record<string, unknown> } | null>(null);

  const toast = useCallback((message: string) => {
    setNotice(message);
  }, []);
  const updates = useUpdates(toast);

  useEffect(() => {
    document.documentElement.dataset.glass = clearGlass ? 'clear' : 'frosted';
    try {
      localStorage.setItem('keylume-ui-clear-glass', clearGlass ? '1' : '0');
    } catch {
      /* ignore */
    }
    void setWindowGlass(clearGlass);
  }, [clearGlass]);

  useEffect(() => {
    document.documentElement.dataset.focus = focusMode ? 'true' : 'false';
    try {
      localStorage.setItem('keylume-ui-focus-mode', focusMode ? '1' : '0');
    } catch {
      /* ignore */
    }
  }, [focusMode]);

  const act = useCallback(
    (name: string, args: Record<string, unknown> = {}) => {
      if (timer.current) clearTimeout(timer.current);
      const previous = pending.current;
      pending.current = null;
      const r = ++revision.current;
      const operation = queue.current
        .catch(() => {})
        .then(async () => {
          if (previous) await command(previous.name, previous.args);
          await command(name, args);
          const next = await getState();
          if (r === revision.current) setState(next);
          return true;
        })
        .catch((e) => {
          toast(String(e));
          void getState().then(setState);
          return false;
        });
      queue.current = operation;
      return operation;
    },
    [toast],
  );

  const deferred = useCallback(
    (name: string, args: Record<string, unknown>) => {
      revision.current++;
      if (pending.current && pending.current.name !== name) {
        const previous = pending.current;
        pending.current = null;
        queue.current = queue.current
          .catch(() => {})
          .then(() => command(previous.name, previous.args));
      }
      pending.current = {
        name,
        args:
          name === 'patch_settings' && pending.current?.name === name
            ? { patch: mergeSettings(pending.current.args.patch, args.patch) }
            : args,
      };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const p = pending.current;
        pending.current = null;
        if (p) void act(p.name, p.args);
      }, 120);
    },
    [act],
  );

  const edit = useCallback(
    (preset: Preset) => {
      setState((s) => (s ? { ...s, preset } : s));
      deferred('update_preset', { preset });
    },
    [deferred],
  );

  const saveSettings = useCallback(
    (settings: Settings) => {
      const patch = settingsDiff(latest.current?.settings, settings);
      setState((s) => (s ? { ...s, settings } : s));
      deferred('patch_settings', { patch });
    },
    [deferred],
  );

  useEffect(() => {
    let disposed = false;
    const cleanup: (() => void)[] = [];
    void getState()
      .then((s) => {
        if (!disposed) setState(s);
      })
      .catch((e) => setError(String(e)));
    subscribe<Status>('device_status', (status) =>
      setState((s) => (s ? { ...s, status } : s)),
    ).then((fn) => (disposed ? fn() : cleanup.push(fn)));
    subscribe<number>('piano_volume', (volume) =>
      setState((s) =>
        s ? { ...s, settings: { ...s.settings, piano: { ...s.settings.piano, volume } } } : s,
      ),
    ).then((fn) => (disposed ? fn() : cleanup.push(fn)));
    subscribe<
      Pick<Settings, 'piano' | 'controller' | 'masterBrightness' | 'activePreset'> & {
        preset: Preset;
      }
    >('hardware_settings', ({ preset, ...settings }) =>
      setState((s) =>
        s
          ? {
              ...s,
              settings: mergeSettings(
                { ...s.settings, ...settings },
                pending.current?.name === 'patch_settings' ? pending.current.args.patch : {},
              ),
              preset: pending.current?.name === 'update_preset' ? s.preset : preset,
            }
          : s,
      ),
    ).then((fn) => (disposed ? fn() : cleanup.push(fn)));
    subscribe<string>('notice', toast).then((fn) => (disposed ? fn() : cleanup.push(fn)));
    return () => {
      disposed = true;
      cleanup.forEach((fn) => fn());
    };
  }, [toast]);

  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(id);
  }, [notice]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 's') {
        e.preventDefault();
        if (state)
          setSaveName(state.preset.builtin ? state.preset.name + ' のコピー' : state.preset.name);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [state]);

  if (!state)
    return (
      <div className="loading">
        <img src="/logo.svg" width={54} alt="" />
        <h1>Keylume</h1>
        <p>{error || 'ライティングを準備しています…'}</p>
        {error && <button onClick={() => location.reload()}>再試行</button>}
      </div>
    );

  const props = { state, act, edit, saveSettings, toast };
  const onSave = () =>
    setSaveName(state.preset.builtin ? state.preset.name + ' のコピー' : state.preset.name);
  const currentMeta = pageMeta[page];
  const PageIcon = currentMeta.icon;
  const hasNotification =
    !state.settings.setupComplete ||
    Boolean(updates.state.release && updates.state.dismissedVersion !== updates.state.release.version);

  return (
    <div className="app-shell">
      <GlassSidebar
        state={state}
        page={page}
        setPage={setPage}
        clearGlass={clearGlass}
        setClearGlass={setClearGlass}
        focusMode={focusMode}
        setFocusMode={setFocusMode}
        hasNotification={hasNotification}
        onApplyPreset={(id) => void act('apply_preset', { id })}
        onSavePreset={onSave}
        onOpenPresetsModal={() => setPresetsModal(true)}
        onOpenSetup={() => setSetup(true)}
        toast={toast}
      />

      <div className="app-content">
        <header
          className="app-header"
          data-tauri-drag-region
          onDoubleClick={(e) => {
            if (e.target === e.currentTarget) void toggleMaximizeWindow();
          }}
        >
          <div className="header-crumb" data-tauri-drag-region>
            <PageIcon size={15} strokeWidth={1.9} />
            <span>{currentMeta.label}</span>
          </div>

          <div className="connection" data-tauri-drag-region>
            <span className={'connection-dot ' + (state.paused ? 'paused' : '')} />
            <span>
              {statusLabels[state.status.connection] ?? state.status.connection}
              <small>{state.settings.mock ? 'MockDevice' : 'Launchkey MK4 61'}</small>
            </span>
            {!native && !focusMode && <span className="browser-label">Preview</span>}
          </div>

          <div className="header-controls">
            <button className="coexist-status" onClick={() => setPage('coexist')}>
              <Radio size={13} />
              <span>
                {state.status.effectiveMode === 'handoff' ? 'DAW に譲る' : 'ライティング優先'}
              </span>
              <ChevronRight size={12} />
            </button>

            {state.settings.controller.enabled && (
              <button
                className="mode-switch"
                aria-label="演奏とデスクトップを切替"
                onClick={() =>
                  saveSettings({
                    ...state.settings,
                    controller: {
                      ...state.settings.controller,
                      mode:
                        state.settings.controller.mode === 'performance'
                          ? 'desktop'
                          : 'performance',
                    },
                  })
                }
              >
                {state.settings.controller.mode === 'performance'
                  ? '演奏モード'
                  : 'デスクトップモード'}
              </button>
            )}

            <label className="master-brightness">
              <Sun size={14} />
              <span className="sr-only">マスター輝度</span>
              <input
                type="range"
                min="0"
                max="100"
                value={Math.round(state.settings.masterBrightness * 100)}
                onChange={(e) =>
                  saveSettings({
                    ...state.settings,
                    masterBrightness: Number(e.target.value) / 100,
                  })
                }
              />
              <output className="numeric">
                {Math.round(state.settings.masterBrightness * 100)}%
              </output>
            </label>

            <button
              className={'pause-button ' + (state.paused ? 'is-paused' : '')}
              onClick={() => void act('set_paused', { paused: !state.paused })}
            >
              {state.paused ? <Play size={13} /> : <Pause size={13} />}
              <span>{state.paused ? '再開' : '一時停止'}</span>
            </button>

            <WindowControls />
          </div>
        </header>

        <UpdateBanner updates={updates} />

        {!state.settings.setupComplete && !focusMode && (
          <div className="setup-banner">
            <span>
              <Keyboard size={14} />
              プレビューモード · 実機に接続するにはセットアップを開いてください。
            </span>
            <button onClick={() => setSetup(true)}>
              セットアップ
              <ChevronRight size={13} />
            </button>
            <button
              className="icon-button"
              aria-label="案内を閉じる"
              onClick={() => saveSettings({ ...state.settings, setupComplete: true })}
            >
              <X size={13} />
            </button>
          </div>
        )}

        <main className={'main-view ' + (page === 'lighting' ? 'editing' : '')}>
          {isSettingsPage(page) && (
            <nav className="settings-navigation" aria-label="設定のカテゴリ">
              {settingsSubpages.map((s) => (
                <button
                  key={s.id}
                  className={page === s.id ? 'active' : ''}
                  onClick={() => setPage(s.id)}
                >
                  {s.name}
                </button>
              ))}
            </nav>
          )}
          {page === 'lighting' ? (
            <Editor {...props} onSave={onSave} />
          ) : page === 'stage' ? (
            <Stage {...props} />
          ) : page === 'controller' ? (
            <Controller {...props} />
          ) : page === 'profiles' ? (
            <ProfilesScreen {...props} />
          ) : page === 'coexist' ? (
            <CoexistScreen {...props} />
          ) : page === 'device' ? (
            <DeviceScreen {...props} />
          ) : (
            <SettingsScreen {...props} updates={updates} onSetup={() => setSetup(true)} />
          )}
        </main>

        {!focusMode && (
          <footer className="app-footer">
            <span>
              <span className="tiny-dot" />
              {state.paused
                ? 'ライティング停止中'
                : state.status.connection === 'handoff'
                  ? 'DAW にポートを解放中'
                  : state.settings.mock
                    ? '実機への送信なし · プレビュー'
                    : 'バックグラウンドで動作中'}
            </span>
            <span>
              {state.status.activeProfile ?? '手動プリセット'}
              <i />
              送信 {state.settings.fps} fps
              <i />
              {state.layout.leds.filter((l) => l.kind === 'rgb').length} RGB LED
            </span>
          </footer>
        )}
      </div>

      {notice && (
        <div role="status" className="toast">
          <AlertCircle size={17} />
          <span>{notice}</span>
          <button className="icon-button" aria-label="通知を閉じる" onClick={() => setNotice('')}>
            <X size={15} />
          </button>
        </div>
      )}

      {setup && <SetupWizard {...props} onClose={() => setSetup(false)} />}

      {presetsModal && (
        <Modal title="ライティングプリセット" wide onClose={() => setPresetsModal(false)}>
          <PresetsScreen {...props} />
        </Modal>
      )}

      {saveName !== null && (
        <Modal title="プリセットを保存" onClose={() => setSaveName(null)}>
          <p className="muted">レイヤー、色補正、OLED 設定をまとめて保存します。</p>
          <label className="field">
            <span>プリセット名</span>
            <input
              autoFocus
              maxLength={80}
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') document.getElementById('save-preset')?.click();
              }}
            />
          </label>
          <button
            id="save-preset"
            className="primary full"
            disabled={!saveName.trim()}
            onClick={async () => {
              const p = {
                ...state.preset,
                id: state.presets.find((p) => p.id === state.preset.id)?.builtin
                  ? uid()
                  : state.preset.id,
                name: saveName.trim(),
                builtin: false,
              };
              if (await act('save_preset', { preset: p })) {
                setSaveName(null);
                toast('プリセットを保存しました');
              }
            }}
          >
            <Save size={15} />
            保存する
          </button>
        </Modal>
      )}
    </div>
  );
}
