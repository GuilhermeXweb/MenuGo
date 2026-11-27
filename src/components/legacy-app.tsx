"use client";

import dynamic from "next/dynamic";
import { useEffect } from "react";

const LegacyApp = dynamic(() => import("../../apps/web/src/App"), { ssr: false });

export default function LegacyAppShell() {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js");
    }
  }, []);

  return <LegacyApp />;
}
