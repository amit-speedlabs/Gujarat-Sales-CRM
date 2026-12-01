import { NextResponse } from "next/server";
import { getCurrentUser, getTeamIds } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { canViewProspect } from "@/lib/scope";
import { readUpload } from "@/server/storage";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const { id } = await params;
  const file = await prisma.attachment.findUnique({ where: { id }, include: { prospect: true } });
  const teamIds = await getTeamIds(user.id);
  if (!file || !canViewProspect({ id: user.id, role: user.role, states: user.states }, teamIds, file.prospect))
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const body = await readUpload(file.storageKey);
    const inline = file.mimeType.startsWith("image/") || file.mimeType === "application/pdf";
    return new NextResponse(new Uint8Array(body), {
      headers: {
        "Content-Type": file.mimeType,
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${encodeURIComponent(file.fileName)}"`,
        "Cache-Control": "private, max-age=3600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "File missing" }, { status: 404 });
  }
}
