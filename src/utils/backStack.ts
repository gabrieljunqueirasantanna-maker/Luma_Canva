import { useEffect, useRef } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';

interface BackStackEntry {
  token: string;
  priority: number;
  onBack: () => void;
  historyPopped: boolean;
}

let seq = 0;
const stack: BackStackEntry[] = [];
let pendingGoBack = 0;
let ignorePopCount = 0;
let ignoreResetTimer: number | null = null;
let microtaskScheduled = false;
let listenerAttached = false;
let nativeListenerAttached = false;

function clearIgnoreResetTimer() {
  if (ignoreResetTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(ignoreResetTimer);
    ignoreResetTimer = null;
  }
}

function scheduleIgnoreReset() {
  if (typeof window === 'undefined') return;
  clearIgnoreResetTimer();
  ignoreResetTimer = window.setTimeout(() => {
    ignoreResetTimer = null;
    ignorePopCount = 0;
  }, 180);
}

/**
 * Handles a hardware back button press by invoking the highest-priority open surface handler.
 * When no surface or screen handler remains on the stack inside a native shell, exits the app.
 */
export function handleHardwareBackPress(): boolean {
  if (stack.length > 0) {
    const top = stack.pop()!;
    top.historyPopped = true;
    pendingGoBack += 1;
    scheduleFlush();
    try {
      top.onBack();
    } catch {
      // ignore handler error
    }
    return true;
  }
  if (Capacitor.isNativePlatform()) {
    CapacitorApp.exitApp().catch(() => {});
  }
  return false;
}

function ensureBackListeners() {
  if (typeof window === 'undefined') return;
  if (!listenerAttached) {
    listenerAttached = true;
    window.addEventListener('popstate', () => {
      if (ignorePopCount > 0) {
        ignorePopCount -= 1;
        if (ignorePopCount === 0) clearIgnoreResetTimer();
        return;
      }
      const top = stack.pop();
      if (top) {
        top.historyPopped = true;
        try {
          top.onBack();
        } catch {
          // ignore handler error
        }
      }
    });
  }
  if (!nativeListenerAttached && Capacitor.isNativePlatform()) {
    nativeListenerAttached = true;
    CapacitorApp.addListener('backButton', () => {
      handleHardwareBackPress();
    }).catch(() => {
      nativeListenerAttached = false;
    });
  }
}

function insertOrdered(entry: BackStackEntry) {
  // Keep stack sorted ascending by priority so the highest-priority (topmost UI) entry is popped first.
  // Entries with equal priority preserve LIFO insertion order.
  let insertAt = stack.length;
  while (insertAt > 0 && stack[insertAt - 1].priority > entry.priority) {
    insertAt -= 1;
  }
  stack.splice(insertAt, 0, entry);
}

function flushPendingBack() {
  microtaskScheduled = false;
  if (pendingGoBack <= 0 || typeof window === 'undefined') {
    pendingGoBack = 0;
    return;
  }
  const steps = pendingGoBack;
  pendingGoBack = 0;
  ignorePopCount += 1;
  scheduleIgnoreReset();
  try {
    window.history.go(-steps);
  } catch {
    ignorePopCount = Math.max(0, ignorePopCount - 1);
    if (ignorePopCount === 0) clearIgnoreResetTimer();
  }
}

function scheduleFlush() {
  if (microtaskScheduled) return;
  microtaskScheduled = true;
  queueMicrotask(flushPendingBack);
}

/**
 * Registers an active UI surface (modal, edit screen, drawer, menu, or mode)
 * with the browser history stack and Capacitor hardware Back handler so pressing
 * Back closes the topmost open surface instead of exiting the app.
 */
export function useBackHandler(active: boolean, onBack: () => void, priority = 50) {
  const onBackRef = useRef(onBack);
  onBackRef.current = onBack;

  useEffect(() => {
    ensureBackListeners();
  }, []);

  useEffect(() => {
    if (!active || typeof window === 'undefined') return;
    ensureBackListeners();

    const token = `luma-back-${++seq}`;
    const entry: BackStackEntry = {
      token,
      priority,
      onBack: () => onBackRef.current(),
      historyPopped: false,
    };
    insertOrdered(entry);

    try {
      const nextState = {
        ...(window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {}),
        __lumaBack: token,
      };
      if (pendingGoBack > 0) {
        pendingGoBack -= 1;
        window.history.replaceState(nextState, '');
      } else {
        window.history.pushState(nextState, '');
      }
    } catch {
      // ignore restricted history environments
    }

    return () => {
      if (entry.historyPopped) return;
      const idx = stack.lastIndexOf(entry);
      if (idx !== -1) {
        stack.splice(idx, 1);
        pendingGoBack += 1;
        scheduleFlush();
      }
    };
  }, [active, priority]);
}
