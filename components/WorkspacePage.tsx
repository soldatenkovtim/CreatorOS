import Diagnostics from "@/lib/experience/Diagnostics";
import { PublicDraw } from "./screens/viewer";
import Studio from "./studio/Studio";
import { readStudio } from "@/lib/studio/service";
import { database } from "@/lib/server/database";
import { PublicAnnouncement } from "@/components/activities/Announcement";
import { readAnnouncement } from "@/lib/activities/announcements";
import ActivityScreen from "@/components/activities/ActivityScreen";
import Console from "@/components/activities/Console";
import { Catalog } from "@/components/activities/Catalog";
import {
  activityState,
  consoleState,
  emptyConsole,
  activityFeed,
} from "@/lib/activities/read";
import { SessionScreen } from "@/components/live/SessionScreen";
import { liveState } from "@/lib/live/engine";
import { ServiceError } from "@/lib/server/model";
import { dashboard } from "@/lib/live/dashboard";
import { twitchChatStatus } from "@/lib/integrations/twitch-chat";
import { viewerOAuthAvailable } from "@/lib/integrations/twitch-viewer";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import Shell from "@/components/Shell";
import Overview from "@/components/Overview";
import Screen from "@/components/screens";
import { demoState } from "@/lib/demo";
import { creatorNav, viewerNav } from "@/lib/navigation";
import { readState } from "@/lib/server/service";
import { twitchStatus } from "@/lib/integrations/twitch";
type Args = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};
export default async function Page({ params, searchParams }: Args) {
  const segments = (await params).path || [];
  const [area = "creator", section = area === "creator" ? "overview" : "home"] =
    segments;
  const rewardDetail =
    area === "creator" && section === "rewards" && segments.length === 3;
  const liveControl =
    area === "creator" && section === "live" && segments.length === 3;
  const allowDemo =
    process.env.BACKSTAGE_DEMO_MODE === "preview" &&
    ["local", "test", "staging"].includes(process.env.BACKSTAGE_ENV || "");
  const token = (await cookies()).get("bs_session")?.value;
  const stateForViewer = (slug?: string) =>
    readState(token, slug, {
      viewer: "Зритель",
      archived: "Архивное сообщество",
    });
  const control =
    area === "creator" && section === "activities" && segments.length === 3;
  const overlay =
    area === "overlay" && section === "activity" && segments.length === 3;
  if (control || overlay || (area === "a" && segments.length === 2)) {
    const id = control || overlay ? segments[2] : section;
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) notFound();
    const view = control ? "control" : overlay ? "overlay" : "public";
    let initial;
    try {
      initial = await activityState(id, view, token);
    } catch (e) {
      if (e instanceof ServiceError && [403, 404].includes(e.status))
        notFound();
      throw e;
    }
    const screen = (
      <ActivityScreen
        initial={initial}
        view={view}
        oauthAvailable={viewerOAuthAvailable()}
      />
    );
    if (!control) return screen;
    const d = await stateForViewer();
    return (
      <Shell
        viewer={false}
        section="activities"
        demo={false}
        data={{
          user: d.user,
          workspace: d.workspace,
          hasNewAwards: d.inventory.some((x) => !x.claimed),
        }}
      >
        {screen}
      </Shell>
    );
  }
  if (segments.length > 2 && !rewardDetail && !liveControl) notFound();
  const query = Object.fromEntries(
    Object.entries(await searchParams).map(([k, v]) => [
      k,
      Array.isArray(v) ? v[0] : v,
    ]),
  );
  if (rewardDetail) {
    query.id = segments[2];
    delete query.new;
  }
  if (liveControl || ["r", "claim", "overlay"].includes(area)) {
    const id = liveControl ? segments[2] : section;
    if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) notFound();
    let state;
    try {
      state = await liveState(
        id,
        token,
        liveControl ? "control" : area === "overlay" ? "overlay" : "public",
      );
    } catch (e) {
      if (e instanceof ServiceError && [403, 404].includes(e.status))
        notFound();
      throw e;
    }
    if (!liveControl)
      return (
        <SessionScreen
          id={id}
          view={
            area === "overlay"
              ? "overlay"
              : area === "claim"
                ? "claim"
                : "public"
          }
          initial={state}
          oauthAvailable={viewerOAuthAvailable()}
        />
      );
    const data = await stateForViewer();
    const chat = data.workspace
      ? await twitchChatStatus(data.workspace.id)
      : null;
    return (
      <Shell
        viewer={false}
        section="rewards"
        demo={false}
        data={{
          user: data.user,
          workspace: data.workspace,
          hasNewAwards: data.inventory.some((i) => !i.claimed),
        }}
      >
        <SessionScreen
          id={id}
          view="manage"
          initial={state}
          chatConnected={chat?.connected}
          chatAvailable={chat?.canSend}
        />
      </Shell>
    );
  }
  if (area === "admin") {
    const state = await stateForViewer();
    if (state.user?.role !== "admin") notFound();
    return (
      <main className="standalone">
        <h1>Администрирование</h1>
        <p>Доступ администратора платформы подтверждён.</p>
        <Link href="/">Открыть рабочее пространство</Link>
      </main>
    );
  }
  if (area === "c") {
    const state = await stateForViewer(section);
    const demo =
      allowDemo &&
      !state.publicSpace &&
      section === "orbit-studio" &&
      !state.user;
    if (!state.publicSpace && !demo) notFound();
    return (
      <main className="standalone">
        <Link href="/" className="brand">
          <img src="/brand.svg" alt="" width="33" />
          Backstage
        </Link>
        {!demo && (
          <PublicAnnouncement
            slug={section}
            initial={await readAnnouncement(section)}
          />
        )}
        <Screen
          space="public"
          section={section}
          data={demo ? demoState() : state}
          query={query}
          demo={demo}
        />
      </main>
    );
  }
  const viewer = area === "viewer";
  if (
    (!viewer && area !== "creator") ||
    !Object.hasOwn(viewer ? viewerNav : creatorNav, section)
  )
    notFound();
  let data = await stateForViewer();
  const demo =
    allowDemo && !data.user && (!viewer || data.communities.length === 0);
  if (demo) data = demoState();
  if (!viewer && !data.user && !demo)
    redirect("/auth/login?next=/creator/" + section);
  if (!data.user && !demo && viewer && !["home", "discover"].includes(section))
    redirect("/auth/login?next=/viewer/" + section);
  const newWorkspaceScreen =
    !viewer && ["live", "activities"].includes(section);
  if (newWorkspaceScreen && data.user && !data.workspace)
    redirect("/creator/overview");
  const studio =
    !viewer &&
    section === "community" &&
    !demo &&
    data.workspace &&
    ["creator", "manager"].includes(data.user?.role || "")
      ? await readStudio(await database(), token)
      : null;
  const consoleData = newWorkspaceScreen
    ? demo
      ? emptyConsole
      : await consoleState(token)
    : null;
  const feed =
    viewer && ["home", "discover", "activity"].includes(section)
      ? await activityFeed(token)
      : [];
  const twitch =
    section === "integrations" || section === "profile"
      ? await twitchStatus(data.user?.id)
      : { available: false, connected: false };
  const liveDashboard =
    !viewer &&
    section === "rewards" &&
    data.user &&
    data.workspace &&
    !query.id &&
    !query.new
      ? await dashboard(token)
      : undefined;
  const operations =
    !viewer && section === "overview" && data.user && data.workspace && !demo
      ? await consoleState(token)
      : null;
  const chat =
    section === "integrations" && data.workspace && !demo
      ? await twitchChatStatus(data.workspace.id)
      : null;
  return (
    <>
      <a className="skip" href="#main">
        К содержимому
      </a>
      <Shell
        key={area + section}
        viewer={viewer}
        section={section}
        data={{
          user: data.user,
          workspace: data.workspace,
          hasNewAwards: data.inventory.some((i) => !i.claimed),
        }}
        demo={demo}
      >
        {studio && data.workspace ? (
          <Studio
            workspace={data.workspace}
            state={studio}
            activities={data.rewards
              .filter(
                (r) =>
                  r.workspaceId === data.workspace?.id &&
                  r.status === "published",
              )
              .map((r) => (
                <PublicDraw
                  key={r.id}
                  r={r}
                  signed={false}
                  login="/auth/login"
                />
              ))}
          />
        ) : consoleData ? (
          section === "live" ? (
            <Console initial={consoleData} launch={query.launch} />
          ) : (
            <Catalog items={consoleData.items} demo={demo} />
          )
        ) : !viewer && section === "overview" && data.workspace ? (
          <Overview operations={operations} data={data} demo={demo} />
        ) : (
          <Screen
            space={viewer ? "viewer" : "creator"}
            section={section}
            data={data}
            demo={demo}
            query={query}
            activityFeed={feed}
            liveDashboard={liveDashboard}
            twitch={{
              ...twitch,
              chatAvailable: chat?.available,
              chatConnected: chat?.connected,
            }}
          />
        )}
        {!viewer&&section==='integrations'&&data.workspace&&!demo&&['creator','manager'].includes(data.user?.role||'')&&<Diagnostics workspace={data.workspace.id}/>}
      </Shell>
    </>
  );
}
