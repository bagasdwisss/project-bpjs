// src/utils/busyOperationTracker.js
// Tracks active uploads, form submissions, and critical transactions
// so system update notifications or chunk recovery NEVER interrupt ongoing user work.

const activeOperations = new Map();
const listeners = new Set();

function notifyListeners() {
  const busy = activeOperations.size > 0;
  const labels = Array.from(activeOperations.values());
  listeners.forEach((fn) => {
    try {
      fn({ busy, count: activeOperations.size, labels });
    } catch {
      // ignore listener errors
    }
  });
}

export function beginBusyOperation(label = 'Memproses data') {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  activeOperations.set(id, label);
  notifyListeners();
  return id;
}

export function endBusyOperation(id) {
  if (!id) return;
  if (activeOperations.delete(id)) {
    notifyListeners();
  }
}

export function isAppBusy() {
  return activeOperations.size > 0;
}

export function getBusyLabels() {
  return Array.from(activeOperations.values());
}

export function subscribeBusyState(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
