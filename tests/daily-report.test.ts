import { describe, expect, it } from "vitest";
import { clip, inr, reportText, reportTotals, shiftDate, whatsappLink, dayLabel, type DailyReport } from "../src/lib/daily-report";

const base: DailyReport = {
  date: "2026-12-12", dateLabel: "Sat, 12 Dec 2026", repName: "Ravi Patel", repRole: "Sales Executive",
  done: [
    { kind: "Field visit", mode: "In-person", purpose: "Introduction", school: "Shanti Vidyalaya", city: "Surat", time: "10:30 am", outcome: "Positive - interested", notes: "Met *principal*", nextSteps: "Send brochure", photos: 2 },
    { kind: "Meeting", mode: "Online", purpose: "Product Demo", school: "DPS Bopal", city: null, time: "03:00 pm", outcome: "Proposal requested", notes: null, nextSteps: null, photos: 0 },
  ],
  missed: [{ kind: "Field visit", school: "GD Goenka", time: "05:00 pm", status: "Scheduled" }],
  newSchools: [{ school: "New Era School", city: "Vadodara" }],
  stageMoves: [{ school: "DPS Bopal", from: "Connected", to: "Meeting Completed" }],
  newDeals: [{ name: "Robotics", school: "DPS Bopal", amount: 650000, stage: "Proposal" }],
  closedDeals: [],
  tasksDone: 3,
  tomorrow: [{ time: "11:00 am", what: "Field visit · Follow-up", school: "Shanti Vidyalaya" }],
  tomorrowLabel: "Sun, 13 Dec 2026",
  overdueTasks: 1,
};

describe("daily report", () => {
  it("totals visits, meetings and photos", () => {
    expect(reportTotals(base)).toEqual({ visits: 1, meetings: 1, schools: 2, photos: 2, workshops: 0 });
  });

  it("lists workshops conducted", () => {
    const r = { ...base, done: [...base.done, { kind: "Workshop", mode: "In-person", purpose: "Robotics & AI workshop · Free demo · 120 students", school: "Udgam School", city: "Ahmedabad", time: "11:00 am", outcome: "Proposal requested", notes: null, nextSteps: null, photos: 3 }] };
    expect(reportTotals(r).workshops).toBe(1);
    const t = reportText(r);
    expect(t).toContain("🤖 Workshops conducted: *1*");
    expect(t).toContain("*Visits, meetings & workshops (3)*");
    expect(t).toContain("3. Udgam School, Ahmedabad · Workshop · 11:00 am");
    expect(t).toContain("Robotics & AI workshop · Free demo · 120 students → Proposal requested");
    expect(reportText(base)).not.toContain("Workshops");
  });

  it("builds a WhatsApp message with every section", () => {
    const t = reportText(base);
    expect(t).toContain("*Daily Report · Sat, 12 Dec 2026*");
    expect(t).toContain("Field visits: *1*");
    expect(t).toContain("1. Shanti Vidyalaya, Surat · Field visit · 10:30 am");
    expect(t).toContain("2. DPS Bopal · Meeting (online)");
    expect(t).toContain("Introduction → Positive - interested");
    expect(t).toContain("📝 Met principal"); // stray bold markers removed
    expect(t).toContain("*Planned but not done (1)*");
    expect(t).toContain("• New Era School, Vadodara");
    expect(t).toContain("DPS Bopal: Connected → Meeting Completed");
    expect(t).toContain("New: DPS Bopal · ₹6.5 L (Proposal)");
    expect(t).toContain("*Plan for Sun, 13 Dec 2026 (1)*");
    expect(t).toContain("1 overdue task");
    expect(t).toContain("Tasks completed: *3*");
  });

  it("does not repeat the city when the school name already has it", () => {
    const a = { ...base.done[0], school: "Riverside Academy, Gandhinagar", city: "Gandhinagar" };
    expect(reportText({ ...base, done: [a] })).toContain("1. Riverside Academy, Gandhinagar · Field visit");
  });

  it("says so when nothing was logged", () => {
    const t = reportText({ ...base, done: [], missed: [], newSchools: [], stageMoves: [], newDeals: [], tomorrow: [], overdueTasks: 0, tasksDone: 0 });
    expect(t).toContain("No visits or meetings logged.");
    expect(t).toContain("Nothing planned yet.");
    expect(t).not.toContain("Planned but not done");
    expect(t).not.toContain("overdue");
  });

  it("makes wa.me links, adding 91 to 10-digit numbers", () => {
    expect(whatsappLink("Hi & bye")).toBe("https://wa.me/?text=Hi%20%26%20bye");
    expect(whatsappLink("x", "+91 98250 12345")).toBe("https://wa.me/919825012345?text=x");
    expect(whatsappLink("x", "98250 12345")).toBe("https://wa.me/919825012345?text=x");
  });

  it("handles dates and money", () => {
    expect(shiftDate("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDate("2026-03-01", -1)).toBe("2026-02-28");
    expect(dayLabel("2026-12-12")).toBe("Sat, 12 Dec 2026");
    expect(inr(12500)).toBe("₹12,500");
    expect(inr(25000000)).toBe("₹2.5 Cr");
    expect(clip("a ".repeat(100), 10)).toHaveLength(10);
  });
});
