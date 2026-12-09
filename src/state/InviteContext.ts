import { createContext, useContext, type Dispatch } from "react";
import type { InviteAction, InviteState } from "./inviteMachine";

export interface InviteContextValue {
  state: InviteState;
  dispatch: Dispatch<InviteAction>;
}

export const InviteContext = createContext<InviteContextValue | null>(null);

export function useInvite(): InviteContextValue {
  const ctx = useContext(InviteContext);
  if (!ctx) throw new Error("useInvite must be used within <InviteProvider>");
  return ctx;
}
