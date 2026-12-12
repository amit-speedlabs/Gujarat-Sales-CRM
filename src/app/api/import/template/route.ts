import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { TEMPLATE_HEADERS } from "@/lib/import-map";

export async function GET() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  const example = [
    "Sample Public School", "CBSE", "Private", "+91 98765 43210", "info@sample.edu.in", "https://sample.edu.in", "Near Lake",
    "380015", "Gujarat", "Ahmedabad", "Ahmedabad", "Satellite", "1200", "1", "Pre-Primary; Foundation; Preparatory; Middle", "430999", "Sample Trust", "Dr. A. Shah",
    "+91 90000 00000", "principal@sample.edu.in", "", "", "", "English", "2004", "65", "45000", "60000",
    "https://www.google.com/maps/@23.0225,72.5714,17z", "Direct Visit", "Direct Sales", "exec1@crm.local", "Warm",
    "JEE Foundation; AI & Robotics", "500000", "Met at education fair",
  ];
  const csv = toCsv([example], TEMPLATE_HEADERS.map((h, i) => [h, (r: string[]) => r[i]] as [string, (r: string[]) => unknown]));
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="prospect-import-template.csv"' } });
}
