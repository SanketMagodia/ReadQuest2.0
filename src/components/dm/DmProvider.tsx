"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type DmTarget = {
  conversationId?: string;
  username?: string;
  newGroup?: boolean;
};

type DmContextValue = {
  open: boolean;
  setOpen: (open: boolean) => void;
  target: DmTarget | null;
  openInbox: () => void;
  openWithUser: (username: string) => void;
  openConversation: (conversationId: string) => void;
  openNewGroup: () => void;
  /** Goes up whenever a chat changed, so lists elsewhere can reload. */
  inboxRev: number;
  touchInbox: () => void;
  clearTarget: () => void;
};

const DmContext = createContext<DmContextValue | null>(null);

export function DmProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState<DmTarget | null>(null);

  const openInbox = useCallback(() => {
    setTarget(null);
    setOpen(true);
  }, []);

  const openWithUser = useCallback((username: string) => {
    setTarget({ username: username.toLowerCase() });
    setOpen(true);
  }, []);

  const openConversation = useCallback((conversationId: string) => {
    setTarget({ conversationId });
    setOpen(true);
  }, []);

  const openNewGroup = useCallback(() => {
    setTarget({ newGroup: true });
    setOpen(true);
  }, []);

  const [inboxRev, setInboxRev] = useState(0);
  const touchInbox = useCallback(() => setInboxRev((n) => n + 1), []);

  const clearTarget = useCallback(() => {
    setTarget(null);
  }, []);

  const value = useMemo(
    () => ({
      open,
      setOpen,
      target,
      openInbox,
      openWithUser,
      openConversation,
      openNewGroup,
      inboxRev,
      touchInbox,
      clearTarget,
    }),
    [
      open,
      target,
      openInbox,
      openWithUser,
      openConversation,
      openNewGroup,
      inboxRev,
      touchInbox,
      clearTarget,
    ]
  );

  return <DmContext.Provider value={value}>{children}</DmContext.Provider>;
}

export function useDm() {
  const ctx = useContext(DmContext);
  if (!ctx) {
    throw new Error("useDm must be used within DmProvider");
  }
  return ctx;
}
