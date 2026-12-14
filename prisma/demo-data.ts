// Demo-only data: ~80 fictional schools with six months of history so dashboards and
// analytics have something to show. Runs only when SEED_DEMO=true. Names are generic.
import type { PrismaClient, User } from "@prisma/client";
import { normaliseName, phoneKey } from "../src/lib/duplicates";
import { nextCrmId, nextOppId } from "../src/server/crm-id";
import { OPP_STAGES, stageProbability, LOST_REASONS } from "../src/lib/opportunity";
import { FACILITIES } from "../src/lib/school-profile";
import { ACTIVITY_OUTCOMES, ACTIVITY_PURPOSES } from "../src/lib/constants";
import { NEP_STAGE_KEYS } from "../src/lib/nep-stages";
import { COACHING_FACILITIES, COACHING_TYPES, DELIVERY_MODES, EXAM_KEYS } from "../src/lib/account-type";

// Small deterministic RNG so every seed produces the same demo.
let seed = 42;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)];
const int = (a: number, b: number) => Math.floor(a + rnd() * (b - a + 1));

const PLACES: { city: string; district: string; lat: number; lng: number; team: "A" | "S" }[] = [
  { city: "Ahmedabad", district: "Ahmedabad", lat: 23.03, lng: 72.57, team: "A" },
  { city: "Gandhinagar", district: "Gandhinagar", lat: 23.22, lng: 72.65, team: "A" },
  { city: "Vadodara", district: "Vadodara", lat: 22.31, lng: 73.18, team: "A" },
  { city: "Anand", district: "Anand", lat: 22.56, lng: 72.95, team: "A" },
  { city: "Mehsana", district: "Mehsana", lat: 23.6, lng: 72.39, team: "A" },
  { city: "Rajkot", district: "Rajkot", lat: 22.3, lng: 70.8, team: "A" },
  { city: "Surat", district: "Surat", lat: 21.17, lng: 72.83, team: "S" },
  { city: "Navsari", district: "Navsari", lat: 20.95, lng: 72.92, team: "S" },
  { city: "Valsad", district: "Valsad", lat: 20.61, lng: 72.93, team: "S" },
  { city: "Bharuch", district: "Bharuch", lat: 21.7, lng: 72.98, team: "S" },
];
const PREFIX = ["Shanti", "Sardar", "Gyan", "Vidya", "Sanskar", "Navjeevan", "Prakash", "Sunrise", "Green Valley", "Little Flower", "Om", "Kendriya", "Saraswati", "Tapovan", "Global", "Riverside", "Silver Oak", "Apex", "Lotus", "Nirma"];
const SUFFIX = ["Vidyalaya", "Public School", "International School", "High School", "Vidya Mandir", "Academy", "English School", "Convent School"];
const C_PREFIX = ["Akash", "Vidyadeep", "Momentum", "Pinnacle", "Catalyst", "Eklavya", "Sankalp", "Prayas", "Quantum", "Gurukul"];
const C_SUFFIX = ["Classes", "Career Academy", "Coaching Centre", "Tutorials", "Institute"];
const FIRST = ["Hetal", "Rakesh", "Nirali", "Mehul", "Komal", "Bhavesh", "Priya", "Jignesh", "Falguni", "Ketan", "Dipika", "Harsh"];
const LAST = ["Patel", "Shah", "Desai", "Joshi", "Mehta", "Trivedi", "Parikh", "Vyas", "Pandya", "Bhatt"];
const person = () => `${pick(FIRST)} ${pick(LAST)}`;
const phone = () => `+91 9${int(100000000, 999999999)}`;

// Stage path a school walks; the last index reached is drawn per school.
const PATH = ["New Prospect", "Contact Attempted", "Connected", "Meeting Scheduled", "Meeting Completed", "Interested", "Proposal Shared", "Negotiation", "Decision Pending", "Won / Converted"];

export async function seedDemoData(prisma: PrismaClient, users: { asmA: User; asmS: User; teamA: User[]; teamS: User[] }) {
  const stages = await prisma.salesStage.findMany();
  const stageId = (n: string) => stages.find((s) => s.name === n)!.id;
  const sources = await prisma.leadSource.findMany();
  const channels = await prisma.channel.findMany();
  const programmes = (await prisma.programme.findMany()).filter((p) => p.name !== "Other");
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 864e5 - int(0, 8) * 3600e3);

  for (let i = 0; i < 80; i++) {
    const place = pick(PLACES);
    const owner = place.team === "A" ? pick(users.teamA) : pick(users.teamS);
    const mgr = place.team === "A" ? users.asmA : users.asmS;
    // Every fourth record is a coaching institute.
    const coaching = i % 4 === 3;
    const board = rnd() < 0.5 ? "CBSE" : rnd() < 0.6 ? "GSEB" : pick(["ICSE", "IB", "Cambridge", "Other"]);
    const students = rnd() < 0.08 ? null : coaching ? pick([60, 150, 280, 450, 900, 1600, 3500]) + int(-20, 20) : pick([350, 600, 850, 1200, 1500, 1900, 2400, 3000, 4200]) + int(-80, 80);
    const feeBase = board === "IB" || board === "Cambridge" ? int(150, 320) : board === "GSEB" ? int(12, 45) : int(30, 120);
    const rich = rnd() > 0.3;
    const name = coaching ? `${pick(C_PREFIX)} ${pick(C_SUFFIX)}, ${place.city}` : `${pick(PREFIX)} ${pick(SUFFIX)}, ${place.city}`;
    const createdDays = int(5, 180);
    // How far along the funnel this school has gone, plus closed-out outcomes.
    const r = rnd();
    let reach = r < 0.25 ? int(0, 1) : r < 0.55 ? int(2, 4) : r < 0.86 ? int(5, 8) : 9;
    if (createdDays < 20) reach = Math.min(reach, 3);
    const ending = reach < 9 && rnd() < (reach >= 5 ? 0.4 : 0.15) ? (reach >= 5 ? pick(["Lost", "Lost", "On Hold"]) : pick(["Lost", "Not Interested", "On Hold"])) : null;
    const lat = place.lat + (rnd() - 0.5) / 12;
    const lng = place.lng + (rnd() - 0.5) / 12;

    await prisma.$transaction(async (tx) => {
      const p = await tx.prospect.create({
        data: {
          crmId: await nextCrmId(tx), schoolName: name, nameKey: normaliseName(name), category: coaching ? null : board,
          accountType: coaching ? "Coaching" : "School",
          exams: coaching ? EXAM_KEYS.filter((k, j) => (j < 4 ? rnd() < 0.45 : rnd() < 0.12) && k !== "Other").join(",") : "",
          deliveryMode: coaching && rnd() < 0.8 ? pick(DELIVERY_MODES) : null,
          schoolType: coaching ? pick(COACHING_TYPES) : pick(["Private", "Private", "Trust-managed", "Chain School", "Semi-Government"]),
          phone: phone(), phoneKey: null, email: rich ? `office${i}@school.example` : null,
          address: rich ? `${int(1, 200)}, ${pick(["Ring Road", "Station Road", "College Road", "Highway", "Main Bazaar"])}` : null,
          pinCode: rich ? String(int(360000, 396999)) : null, state: "Gujarat", district: place.district, city: place.city,
          latitude: rich || rnd() > 0.5 ? Number(lat.toFixed(6)) : null, longitude: rich || rnd() > 0.5 ? Number(lng.toFixed(6)) : null,
          studentCount: students, teacherCount: students && rich ? Math.round(students / int(22, 35)) : null,
          feeMin: rnd() < 0.75 ? feeBase * 1000 : null, feeMax: rnd() < 0.75 ? Math.round(feeBase * 1.35) * 1000 : null,
          mediumOfInstruction: rnd() < 0.85 ? (board === "GSEB" ? pick(["Gujarati", "English", "Bilingual (English + Gujarati)"]) : "English") : null,
          establishedYear: rnd() < 0.6 ? int(1965, 2018) : null,
          grades: coaching ? "" : rnd() < 0.85 ? NEP_STAGE_KEYS.slice(0, pick([4, 5, 6, 6])).join(",") : "",
          facilities: (coaching ? COACHING_FACILITIES : FACILITIES).filter(() => rnd() < 0.45).join(","),
          affiliationNo: rich && !coaching ? String(int(430000, 439999)) : null, managementName: rich ? (coaching ? `${pick(C_PREFIX)} Edu Pvt Ltd` : `${pick(PREFIX)} Education Trust`) : null,
          principalName: rnd() < 0.85 ? `Dr. ${person()}` : null, principalPhone: rnd() < 0.7 ? phone() : null,
          coordinatorName: rnd() < 0.55 ? person() : null, coordinatorPhone: rnd() < 0.55 ? phone() : null,
          leadSourceId: pick(sources).id, channelId: pick(channels).id, assignedToId: owner.id, reportingManagerId: mgr.id,
          createdById: owner.id, priority: pick(["Hot", "Warm", "Warm", "Cold"]), estimatedPotential: students ? Math.round(students * int(600, 2500) / 1000) * 1000 : null,
          stageId: stageId(ending ?? PATH[reach]), stageChangedAt: daysAgo(0), createdAt: daysAgo(createdDays),
          programmes: { create: programmes.filter(() => rnd() < 0.25).slice(0, 3).map((pr) => ({ programmeId: pr.id })) },
          contacts: rich && rnd() < 0.6 ? { create: [
            { name: person(), designation: pick(["Vice Principal", "Academic Coordinator", "Computer / IT Faculty", "Science Faculty"]), department: pick([null, "Secondary", "Science", "Maths"]), phone: phone() },
            ...(rnd() < 0.5 ? [{ name: person(), designation: "Trustee / Owner", phone: phone(), isDecisionMaker: true }] : []),
          ] } : undefined,
        },
      });
      await tx.prospect.update({ where: { id: p.id }, data: { phoneKey: phoneKey(p.phone) } });

      // Status history spread from creation to today.
      let t = createdDays;
      const steps = [...PATH.slice(0, reach + 1)];
      if (ending) steps.push(ending);
      let prev: string | null = null;
      let lastAt = daysAgo(createdDays);
      for (const st of steps) {
        const at = daysAgo(t);
        await tx.statusHistory.create({ data: { prospectId: p.id, fromStageId: prev ? stageId(prev) : null, toStageId: stageId(st), changedById: owner.id, remarks: prev ? "Demo progress" : "Prospect created", createdAt: at } });
        prev = st; lastAt = at;
        t = Math.max(0, t - int(2, Math.max(3, Math.floor(createdDays / (steps.length + 1)) + 6)));
      }
      await tx.prospect.update({ where: { id: p.id }, data: { stageChangedAt: lastAt } });

      // Visits and meetings in proportion to progress.
      const nVisits = reach === 0 ? int(0, 1) : int(1, Math.min(5, reach + 1));
      for (let v = 0; v < nVisits; v++) {
        const at = daysAgo(int(0, createdDays));
        const purpose = pick(ACTIVITY_PURPOSES);
        const gps = rnd() < 0.8;
        await tx.meeting.create({ data: {
          prospectId: p.id, ownerId: owner.id, createdById: owner.id, kind: "Field visit", mode: "In-person", title: purpose, meetingType: purpose,
          scheduledAt: at, status: "Completed", completedAt: at, outcome: pick(ACTIVITY_OUTCOMES),
          checkInAt: gps ? at : null, checkInLat: gps ? lat : null, checkInLng: gps ? lng : null, attendees: rnd() < 0.6 ? person() : null, minutes: "Demo visit",
        } });
      }
      if (reach >= 3) {
        const at = daysAgo(int(1, Math.max(2, createdDays - 3)));
        await tx.meeting.create({ data: {
          prospectId: p.id, ownerId: owner.id, createdById: owner.id, title: "Demo for management", meetingType: pick(["Introduction", "Product Demo", "Proposal Discussion"]),
          scheduledAt: at, status: reach >= 4 ? "Completed" : pick(["Scheduled", "Cancelled"]), completedAt: reach >= 4 ? at : null,
          outcome: reach >= 4 ? pick(["Positive - next step agreed", "Proposal requested", "Decision pending", "Needs more information"]) : null,
        } });
      }
      for (let f = 0; f < int(0, 3); f++) {
        const due = daysAgo(int(-10, Math.min(60, createdDays)));
        const done = due.getTime() < now && rnd() < 0.7;
        await tx.followUp.create({ data: {
          prospectId: p.id, assignedToId: owner.id, createdById: owner.id, title: pick(["Call principal", "Share brochure", "Send proposal", "Confirm demo date"]),
          type: pick(["Call", "Visit", "WhatsApp", "Email"]), dueAt: due, status: done ? "Done" : "Open",
          completedAt: done ? new Date(due.getTime() + (rnd() < 0.7 ? 0 : int(2, 6)) * 864e5) : null,
        } });
      }
      // Opportunities from "Interested" onwards; Lost schools sometimes had one too.
      if (reach >= 5 || (ending === "Lost" && reach >= 4)) {
        const won = reach === 9;
        const lost = ending === "Lost";
        const stage = won ? "Won" : lost ? "Lost" : OPP_STAGES[Math.min(4, reach - 5)].name;
        const lines = programmes.filter(() => rnd() < 0.3).slice(0, 2);
        if (!lines.length) lines.push(pick(programmes));
        const rows = lines.map((pr) => { const s = Math.round((students ?? 800) * (0.2 + rnd() * 0.4)); const price = pick([500, 800, 1200, 1500, 2000]); return { programmeId: pr.id, students: s, pricePerUnit: price, amount: s * price }; });
        const amount = rows.reduce((a, x) => a + x.amount, 0);
        const created = daysAgo(Math.max(1, Math.floor(createdDays * 0.5)));
        await tx.opportunity.create({ data: {
          oppId: await nextOppId(tx), prospectId: p.id, ownerId: owner.id, createdById: owner.id, name: `${name.split(",")[0]} 2026-27`, stage,
          probability: stageProbability(stage), academicYear: "2026-27", amount, createdAt: created,
          expectedCloseDate: won || lost ? null : new Date(now + int(-10, 150) * 864e5),
          closedAt: won || lost ? lastAt : null, lostReason: lost ? pick(LOST_REASONS) : null,
          approvalStatus: amount >= 500000 ? (won ? "Approved" : "Pending") : "Not Required", lines: { create: rows },
        } });
      }
    }, { timeout: 30000 });
  }
  console.log("Seeded 80 demo schools with six months of activity.");
}

