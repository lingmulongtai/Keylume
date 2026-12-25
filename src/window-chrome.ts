import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { native } from './api';

export async function setWindowGlass(clear: boolean): Promise<void> {
  if (!native) return;
  try {
    await invoke('set_window_glass', { clear });
  } catch {
    // Platform or compositor may not support vibrancy effects.
  }
}

export async function minimizeWindow(): Promise<void> {
  if (!native) return;
  try {
    await getCurrentWindow().minimize();
  } catch {
    /* ignore */
  }
}

export async function toggleMaximizeWindow(): Promise<void> {
  if (!native) return;
  try {
    await getCurrentWindow().toggleMaximize();
  } catch {
    /* ignore */
  }
}

export async function closeWindow(): Promise<void> {
  if (!native) return;
  try {
    await getCurrentWindow().close();
  } catch {
    /* ignore */
  }
}

export async function isWindowMaximized(): Promise<boolean> {
  if (!native) return false;
  try {
    return await getCurrentWindow().isMaximized();
  } catch {
    return false;
  }
}

export function onWindowResized(callback: () => void): () => void {
  if (!native) return () => {};
  let disposed = false;
  let unlisten: (() => void) | undefined;
  void getCurrentWindow()
    .onResized(() => {
      if (!disposed) callback();
    })
    .then((fn) => {
      if (disposed) fn();
      else unlisten = fn;
    })
    .catch(() => {});
  return () => {
    disposed = true;
    unlisten?.();
  };
}
