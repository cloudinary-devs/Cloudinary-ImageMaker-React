import { useReducer, type ReactNode } from "react";
import { InviteContext } from "./InviteContext";
import { initialState, inviteReducer } from "./inviteMachine";

export function InviteProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(inviteReducer, initialState);
  return <InviteContext value={{ state, dispatch }}>{children}</InviteContext>;
}
