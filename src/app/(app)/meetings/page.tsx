import { redirect } from "next/navigation";

// Meetings now live in the combined Visits & Meetings tab.
export default async function MeetingsRedirect({ searchParams }: { searchParams: Promise<Record<string, string>> }) {
  const sp = new URLSearchParams(await searchParams);
  if (!sp.has("view")) sp.set("view", "upcoming");
  redirect(`/visits?${sp}`);
}
