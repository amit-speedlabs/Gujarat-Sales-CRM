import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { toCsv } from "@/lib/csv";
import { TEMPLATE_HEADERS } from "@/lib/import-map";

export async function GET() {
  if (!(await getCurrentUser())) return NextResponse.json({ error: "Unauthorised" }, { status: 401 });
  // One school and one coaching institute. Board, NEP stages and affiliation are ignored for coaching;
  // Exams and Teaching Mode are ignored for schools.
  const example = [
    "Sample Public School", "School", "CBSE", "Private", "+91 98765 43210", "info@sample.edu.in", "https://sample.edu.in", "Near Lake",
    "380015", "Gujarat", "Ahmedabad", "Ahmedabad", "Satellite", "1200", "1", "Pre-Primary; Foundation; Preparatory; Middle", "430999", "Sample Trust", "Dr. A. Shah",
    "+91 90000 00000", "principal@sample.edu.in", "", "", "", "English", "2004", "65", "45000", "60000",
    "https://www.google.com/maps/@23.0225,72.5714,17z", "Direct Visit", "Direct Sales", "exec1@crm.local", "Warm",
    "JEE Foundation; AI & Robotics", "500000", "Met at education fair", "", "",
  ];
  const coaching = [
    "Sample Career Academy", "Coaching", "", "Multi-branch chain", "+91 98250 11111", "info@samplecareer.in", "", "2nd floor, City Plaza",
    "395007", "Gujarat", "Surat", "Surat", "Vesu", "650", "3", "", "", "Sample Education Pvt Ltd", "Mr. R. Patel",
    "+91 98250 22222", "", "", "", "", "English", "2012", "28", "60000", "120000",
    "", "Direct Visit", "Direct Sales", "exec1@crm.local", "Hot",
    "AI Olympiad", "300000", "Wants test-series platform", "JEE; NEET; Foundation", "Hybrid",
  ];
  const csv = toCsv([example, coaching], TEMPLATE_HEADERS.map((h, i) => [h, (r: string[]) => r[i]] as [string, (r: string[]) => unknown]));
  return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="prospect-import-template.csv"' } });
}
