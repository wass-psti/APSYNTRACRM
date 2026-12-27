import { useCallback, useEffect, useRef, useState } from "react";
import {
  changeCustomization,
  getCustomization,
  mergeCustomization,
  isUnchanged,
  type Action,
  type Customization,
} from "./chat-customization.ts";
import type { ChatroomApi } from "./protocol.ts";
// Read one selected thread on entry or relevant realtime hint, never per message.
export function useChatCustomization(
  api: ChatroomApi | null | undefined,
  workspace: string,
  user: string,
  conversation: string | null,
) {
  const scope = workspace + ":" + user + ":" + (conversation || "");
  const current = useRef(scope);
  current.current = scope;
  const [result, setResult] = useState<{
    scope: string;
    value: Customization;
  } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const pending = useRef(false),
    timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disabled = useRef(false),
    sequence = useRef(0);
  const value = result?.scope === scope ? result.value : null;
  const accept = useCallback(
    (incoming: Customization) => {
      if (current.current !== scope) return;
      setResult((prev) => {
        const merged = mergeCustomization(
          prev?.scope === scope ? prev.value : null,
          incoming,
        );
        return prev?.scope === scope && prev.value === merged
          ? prev
          : { scope, value: merged };
      });
    },
    [scope],
  );
  const refresh = useCallback(async () => {
    if (!api || !conversation || disabled.current) return;
    const id = ++sequence.current;
    try {
      const incoming = await getCustomization(api, workspace, conversation);
      if (current.current === scope && sequence.current === id)
        accept(incoming);
    } catch (e) {
      if (current.current !== scope) return;
      // This candidate is activated before the frontend; older disposable fixtures
      // may lack the endpoint. Do not present a nonfunctional control.
      if (/PGRST202|HTTP 404|Could not find the function/i.test(String(e)))
        disabled.current = true;
      else setError("Unable to refresh conversation customization.");
    }
  }, [api, workspace, conversation, scope, accept]);
  useEffect(() => {
    disabled.current = false;
    setError("");
    setBusy(false);
    pending.current = false;
    void refresh();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = null;
      sequence.current++;
    };
  }, [scope, refresh]);
  const invalidate = useCallback(
    (id: string) => {
      if (id !== conversation || disabled.current || timer.current) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        void refresh();
      }, 80);
    },
    [conversation, refresh],
  );
  const save = useCallback(
    async (change: Action) => {
      if (
        !api ||
        !conversation ||
        !value ||
        pending.current ||
        isUnchanged(value, change)
      )
        return;
      pending.current = true;
      setBusy(true);
      setError("");
      try {
        accept(
          await changeCustomization(
            api,
            workspace,
            conversation,
            value,
            change,
          ),
        );
      } catch (e) {
        if (current.current === scope) {
          setError(
            e instanceof Error ? e.message : "Unable to save customization.",
          );
          void refresh();
        }
      } finally {
        if (current.current === scope) {
          pending.current = false;
          setBusy(false);
        }
      }
    },
    [api, workspace, conversation, value, scope, accept, refresh],
  );
  return { value, busy, error, save, invalidate, refresh };
}
