"use client";
import { useBrowserLanguage } from "@/components/BrowserLanguage";
import { boundaryMessages } from "@/generated/i18n/boundary";
export default function ErrorBoundary({ reset }: { reset: () => void }) {
  const copy = boundaryMessages[useBrowserLanguage()];
  return (
    <main className="standalone system-state">
      <h1>{copy[0]}</h1>
      <p>{copy[1]}</p>
      <button className="primary" onClick={reset}>
        {copy[2]}
      </button>
    </main>
  );
}
