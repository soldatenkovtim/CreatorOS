import { requestLanguage } from "@/lib/i18n/request";
import Demo from "./Demo";
export const metadata = {
  title: "Backstage · Demo",
  robots: { index: false, follow: true },
};
export default async function DemoPage() {
  return <Demo lang={await requestLanguage()} />;
}
