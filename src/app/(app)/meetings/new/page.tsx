import { redirect } from "next/navigation";

export default async function NewMeetingRedirect({ searchParams }: { searchParams: Promise<{ prospect?: string }> }) {
  const { prospect } = await searchParams;
  redirect(`/visits/new?kind=meeting${prospect ? `&prospect=${encodeURIComponent(prospect)}` : ""}`);
}
