"use client";

import { useEffect, useState } from "react";

/** True once this origin's active worker confirms the complete shell is cached. */
export function useOffline(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const sw = navigator.serviceWorker;
    let disposed = false;
    let channel: MessageChannel | undefined;
    function check() {
      if (disposed) return;
      channel?.port1.close();
      if (!sw.controller) {
        setReady(false);
        return;
      }
      channel = new MessageChannel();
      channel.port1.onmessage = ({ data }) => {
        if (!disposed) setReady(data === true);
      };
      sw.controller.postMessage("crux:check-shell", [channel.port2]);
    }
    function register() {
      // An existing, activated worker can still respond if the device is offline.
      check();
      void sw.register("/sw.js", { scope: "/", updateViaCache: "none" })
        .then(check, check);
    }
    register();
    sw.addEventListener("controllerchange", check);
    window.addEventListener("online", register);
    window.addEventListener("pageshow", check);
    return () => {
      disposed = true;
      channel?.port1.close();
      sw.removeEventListener("controllerchange", check);
      window.removeEventListener("online", register);
      window.removeEventListener("pageshow", check);
    };
  }, []);
  return ready;
}
