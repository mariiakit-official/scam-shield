// Minimal toast store (one global list; components subscribe with useToast()).
import { useEffect, useState, type ReactNode } from "react";

export interface ToastItem {
  id: string;
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  variant?: "default" | "destructive";
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type Listener = (t: ToastItem[]) => void;
let toasts: ToastItem[] = [];
const listeners = new Set<Listener>();
let seq = 0;

const emit = () => listeners.forEach((l) => l(toasts));

export function dismiss(id?: string) {
  toasts = toasts.map((t) => (id === undefined || t.id === id ? { ...t, open: false } : t));
  emit();
  setTimeout(() => {
    toasts = toasts.filter((t) => t.open);
    emit();
  }, 300);
}

export function toast(props: Omit<ToastItem, "id" | "open" | "onOpenChange">) {
  const id = String(++seq);
  const item: ToastItem = { ...props, id, open: true, onOpenChange: (open) => !open && dismiss(id) };
  toasts = [item, ...toasts].slice(0, 5);
  emit();
  return { id, dismiss: () => dismiss(id) };
}

export function useToast() {
  const [state, setState] = useState(toasts);
  useEffect(() => {
    listeners.add(setState);
    return () => {
      listeners.delete(setState);
    };
  }, []);
  return { toasts: state, toast, dismiss };
}
