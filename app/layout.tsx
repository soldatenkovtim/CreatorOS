import Register from "./mobile/Register";
import { Suspense } from "react";
import { AcquisitionPreference } from "./AcquisitionPreference";
import { attributionWindow } from "@/lib/business/attribution";
import type { Metadata } from "next";
import { requestLanguage } from "@/lib/i18n/request";
import { message } from "@/lib/i18n/messages";
import { BrowserLanguage } from "@/components/BrowserLanguage";
import "./globals.css";
export async function generateMetadata(): Promise<Metadata> {
  const language = await requestLanguage();
  return {
    robots: {index:false,follow:false},
    title: message(language, "Backstage — пространство автора"),
    description: message(
      language,
      "Рабочее пространство стримера и его сообщества",
    ),
  };
}
export default async function Layout({
  children,
}: {
  children: React.ReactNode;
}) {
  const language = await requestLanguage();
  return (
    <html lang={language}>
      <body>
        <Register/>
        <Suspense fallback={null}>
          <AcquisitionPreference
            days={attributionWindow()}
            title={message(
              language,
              "Сохранить источник перехода для статистики регистрации?",
            )}
            yes={message(language, "Разрешить")}
            no={message(language, "Пропустить")}
          />
        </Suspense>
        <BrowserLanguage language={language}>{children}</BrowserLanguage>
      </body>
    </html>
  );
}
