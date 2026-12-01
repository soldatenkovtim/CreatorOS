"use client";
import { createContext, useEffect, useContext } from "react";
import type { Language } from "@/lib/i18n/locale";
const Context = createContext<Language>("ru");
export const useBrowserLanguage = () => useContext(Context);
export function BrowserLanguage({
  language,
  children,
}: {
  language: Language;
  children: React.ReactNode;
}) {
  useEffect(() => {
    const reload = () => window.location.reload();
    window.addEventListener("languagechange", reload);
    return () => window.removeEventListener("languagechange", reload);
  }, []);
  return <Context.Provider value={language}>{children}</Context.Provider>;
}
