import { redirect } from "next/navigation";

export default async function MeetingRedirect({ params }: { params: Promise<{ id: string }> }) {
  redirect(`/visits/${(await params).id}`);
}
