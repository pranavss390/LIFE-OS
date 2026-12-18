"use client";

import { Loader2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";

interface JitsiApi {
  dispose: () => void;
  addListener?: (ev: string, fn: () => void) => void;
}
declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (domain: string, opts: Record<string, unknown>) => JitsiApi;
  }
}

function loadApi(appId: string) {
  return new Promise<void>((resolve, reject) => {
    if (window.JitsiMeetExternalAPI) return resolve();
    const s = document.createElement("script");
    s.src = `https://8x8.vc/${appId}/external_api.js`;
    s.async = true;
    s.onload = () => (window.JitsiMeetExternalAPI ? resolve() : reject(new Error("no api")));
    s.onerror = () => reject(new Error("blocked"));
    document.head.appendChild(s);
  });
}

/** A Jitsi (8x8 JaaS) call shown right here in the page. Camera and microphone start off. */
export function JitsiFrame({ appId, room, jwt, name, onClose, height = 460 }: { appId: string; room: string; jwt?: string; name: string; onClose?: () => void; height?: number | string }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let api: JitsiApi | null = null;
    let dead = false;
    loadApi(appId)
      .then(() => {
        if (dead || !box.current || !window.JitsiMeetExternalAPI) return;
        api = new window.JitsiMeetExternalAPI("8x8.vc", {
          roomName: `${appId}/${room}`,
          parentNode: box.current,
          width: "100%",
          height: "100%",
          ...(jwt ? { jwt } : {}),
          userInfo: { displayName: name },
          configOverwrite: { startWithAudioMuted: true, startWithVideoMuted: true, disableDeepLinking: true, prejoinPageEnabled: true },
          interfaceConfigOverwrite: { MOBILE_APP_PROMO: false },
        });
        api.addListener?.("readyToClose", () => onClose?.());
        setState("ready");
      })
      .catch(() => !dead && setState("error"));
    return () => {
      dead = true;
      api?.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [appId, room, jwt, name]);

  return (
    <div className="relative overflow-hidden rounded-xl border border-parchment/10 bg-black" style={{ height }}>
      <div ref={box} className="h-full w-full" />
      {state === "loading" && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-parchment-muted">
          <Loader2 size={16} className="mr-2 animate-spin" /> Opening the room…
        </div>
      )}
      {state === "error" && <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-parchment-dim">The video room couldn&apos;t load. An ad-blocker or network filter may be blocking 8x8.vc.</div>}
    </div>
  );
}
