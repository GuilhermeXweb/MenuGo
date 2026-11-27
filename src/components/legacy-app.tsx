"use client";

import dynamic from "next/dynamic";

const LegacyApp = dynamic(() => import("../../apps/web/src/App"), { ssr: false });

export default function LegacyAppShell() {
  return <LegacyApp />;
}
