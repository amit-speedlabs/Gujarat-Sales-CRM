import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEFAULT_CHANNELS, DEFAULT_LEAD_SOURCES, DEFAULT_PROGRAMMES, DEFAULT_STAGES,
} from "../src/lib/constants";
import { normaliseName, phoneKey } from "../src/lib/duplicates";
import { nextCrmId, nextOppId } from "../src/server/crm-id";
import { stageProbability } from "../src/lib/opportunity";
import { seedDemoData } from "./demo-data";

const prisma = new PrismaClient();
const DEMO_PASSWORD = "Demo@123";

async function main() {
  for (const [i, s] of DEFAULT_STAGES.entries()) {
    await prisma.salesStage.upsert({
      where: { name: s.name },
      update: {},
      create: { name: s.name, order: i + 1, color: s.color, isWon: !!s.isWon, isClosed: !!s.isClosed },
    });
  }
  for (const [i, name] of DEFAULT_LEAD_SOURCES.entries())
    await prisma.leadSource.upsert({ where: { name }, update: {}, create: { name, order: i } });
  for (const [i, name] of DEFAULT_CHANNELS.entries())
    await prisma.channel.upsert({ where: { name }, update: {}, create: { name, order: i } });
  for (const [i, p] of DEFAULT_PROGRAMMES.entries())
    await prisma.programme.upsert({ where: { name: p.name }, update: {}, create: { name: p.name, code: p.code, order: i } });

  if (await prisma.user.count()) {
    console.log("Users already exist; master data checked, nothing else to seed.");
    return;
  }

  // Production: create the first administrator from environment variables.
  if (process.env.SEED_DEMO !== "true") {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password) {
      console.warn("No users yet. Set ADMIN_EMAIL and ADMIN_PASSWORD and redeploy to create the first admin.");
      return;
    }
    if (password.length < 8) throw new Error("ADMIN_PASSWORD must be at least 8 characters.");
    await prisma.user.create({
      data: {
        name: process.env.ADMIN_NAME?.trim() || "CRM Admin", email, role: "SUPER_ADMIN",
        passwordHash: await bcrypt.hash(password, 10), mustChangePassword: true,
      },
    });
    console.log(`Created first admin ${email}. They will be asked to change the password at first sign-in.`);
    return;
  }

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const mk = (name: string, email: string, role: string, managerId: string | null = null, states = "") =>
    prisma.user.create({ data: { name, email, role, managerId, states, passwordHash: hash } });

  const admin = await mk("Admin User", "admin@crm.local", "SUPER_ADMIN");
  await mk("Founder", "founder@crm.local", "MANAGEMENT");
  await mk("Sales Ops", "ops@crm.local", "SALES_OPS");
  const stateHead = await mk("Gujarat State Head", "statehead@crm.local", "STATE_HEAD", null, "Gujarat");
  const asmA = await mk("ASM Ahmedabad", "asm.ahd@crm.local", "ASM", stateHead.id);
  const asmS = await mk("ASM Surat", "asm.surat@crm.local", "ASM", stateHead.id);
  const ex1 = await mk("Exec Ahmedabad 1", "exec1@crm.local", "SALES_EXEC", asmA.id);
  const ex2 = await mk("Exec Ahmedabad 2", "exec2@crm.local", "SALES_EXEC", asmA.id);
  const ex3 = await mk("Exec Surat", "exec3@crm.local", "SALES_EXEC", asmS.id);

  const stages = await prisma.salesStage.findMany();
  const stage = (n: string) => stages.find((s) => s.name === n)!.id;
  const sources = await prisma.leadSource.findMany();
  const programmes = await prisma.programme.findMany();
  const prog = (n: string) => programmes.find((p) => p.name.startsWith(n))!.id;

  const samples = [
    { schoolName: "Shree Swaminarayan Vidyalaya", city: "Ahmedabad", district: "Ahmedabad", pinCode: "380015", phone: "+91 98250 11111", category: "CBSE", owner: ex1, mgr: asmA, stageName: "Meeting Scheduled", priority: "Hot", progs: ["School Integrated", "JEE"] },
    { schoolName: "Udgam School for Children", city: "Ahmedabad", district: "Ahmedabad", pinCode: "380054", phone: "+91 98250 22222", category: "CBSE", owner: ex1, mgr: asmA, stageName: "Proposal Shared", priority: "Hot", progs: ["AI & Robotics", "Coding"] },
    { schoolName: "Navrachana International School", city: "Vadodara", district: "Vadodara", pinCode: "390007", phone: "+91 98250 33333", category: "IB", owner: ex2, mgr: asmA, stageName: "Connected", priority: "Warm", progs: ["STEM", "AI Olympiad"] },
    { schoolName: "Ryan International School", city: "Surat", district: "Surat", pinCode: "395007", phone: "+91 98250 44444", category: "CBSE", owner: ex3, mgr: asmS, stageName: "New Prospect", priority: "Cold", progs: ["NEET", "JEE"] },
    { schoolName: "Delhi Public School Surat", city: "Surat", district: "Surat", pinCode: "395017", phone: "+91 98250 55555", category: "CBSE", owner: ex3, mgr: asmS, stageName: "Negotiation", priority: "Hot", progs: ["School Integrated", "Digital Learning"] },
  ];

  for (const s of samples) {
    await prisma.$transaction(async (tx) => {
      const crmId = await nextCrmId(tx);
      const p = await tx.prospect.create({
        data: {
          crmId, schoolName: s.schoolName, nameKey: normaliseName(s.schoolName), category: s.category,
          schoolType: "Private", phone: s.phone, phoneKey: phoneKey(s.phone), state: "Gujarat",
          district: s.district, city: s.city, pinCode: s.pinCode, priority: s.priority,
          leadSourceId: sources[0].id, assignedToId: s.owner.id, reportingManagerId: s.mgr.id,
          createdById: s.owner.id, stageId: stage(s.stageName),
          programmes: { create: s.progs.map((n) => ({ programmeId: prog(n) })) },
        },
      });
      await tx.statusHistory.create({
        data: { prospectId: p.id, toStageId: stage("New Prospect"), changedById: s.owner.id, remarks: "Prospect created" },
      });
      if (s.stageName !== "New Prospect")
        await tx.statusHistory.create({
          data: { prospectId: p.id, fromStageId: stage("New Prospect"), toStageId: stage(s.stageName), changedById: s.owner.id, remarks: "Seeded demo progress" },
        });
    });
  }
  // Demo activity so dashboards and reports have something to show.
  const prospects = await prisma.prospect.findMany();
  const byName = (n: string) => prospects.find((p) => p.schoolName.startsWith(n))!;
  const day = (offset: number, h = 11) => new Date(Date.now() + offset * 864e5 - (Date.now() % 864e5) + (h - 5.5) * 3600e3);
  const visits: [string, typeof ex1, number, string, string | null][] = [
    ["Shree Swaminarayan", ex1, -3, "Positive - interested", "Principal"],
    ["Udgam", ex1, -1, "Proposal requested", "Coordinator"],
    ["Navrachana", ex2, -2, "Decision maker unavailable", null],
    ["Delhi Public", ex3, 0, "Positive - interested", "Principal"],
    ["Ryan", ex3, -5, "Call back later", null],
  ];
  for (const [n, u, d, outcome, met] of visits) {
    const p = byName(n);
    await prisma.meeting.create({
      data: {
        prospectId: p.id, ownerId: u.id, createdById: u.id, kind: "Field visit", mode: "In-person", title: "Follow-up", meetingType: "Follow-up",
        scheduledAt: day(d), status: "Completed", completedAt: day(d), outcome, attendees: met ? `Demo ${met}, ${met}` : null,
        checkInAt: day(d), checkInLat: 23.03 + Math.random() / 10, checkInLng: 72.55 + Math.random() / 10, checkInAcc: 12,
        minutes: "Demo visit", nextSteps: "Share brochure",
      },
    });
  }
  await prisma.meeting.create({
    data: { prospectId: byName("Shree Swaminarayan").id, ownerId: ex1.id, createdById: ex1.id, title: "Product demo with principal", meetingType: "Product Demo", mode: "In-person", scheduledAt: day(2, 12), durationMins: 60 },
  });
  await prisma.meeting.create({
    data: { prospectId: byName("Udgam").id, ownerId: ex1.id, createdById: ex1.id, title: "Proposal discussion", meetingType: "Proposal Discussion", mode: "In-person", scheduledAt: day(-1, 15), status: "Completed", completedAt: day(-1, 16), outcome: "Proposal requested", minutes: "Principal keen on AI & Robotics for grades 6-8." },
  });
  await prisma.followUp.create({
    data: { prospectId: byName("Navrachana").id, assignedToId: ex2.id, createdById: ex2.id, title: "Call trustee for appointment", type: "Call", dueAt: day(-1, 10) },
  });
  const progId = (n: string) => programmes.find((p) => p.name.startsWith(n))!.id;
  const opps: [string, typeof ex1, string, [string, number, number][]][] = [
    ["Udgam", ex1, "Proposal", [["AI & Robotics", 600, 1500], ["Coding", 600, 800]]],
    ["Delhi Public", ex3, "Negotiation", [["School Integrated", 400, 9000]]],
  ];
  for (const [n, u, stage, lines] of opps) {
    const p = byName(n);
    const rows = lines.map(([pn, s, price]) => ({ programmeId: progId(pn), students: s, pricePerUnit: price, amount: s * price }));
    const amount = rows.reduce((a, r) => a + r.amount, 0);
    await prisma.$transaction(async (tx) => {
      await tx.opportunity.create({
        data: {
          oppId: await nextOppId(tx), prospectId: p.id, ownerId: u.id, createdById: u.id, name: `${p.schoolName} 2026-27`, stage,
          probability: stageProbability(stage), academicYear: "2026-27", expectedCloseDate: day(20), amount,
          approvalStatus: amount >= 500000 ? "Pending" : "Not Required", lines: { create: rows },
        },
      });
    });
  }

  await seedDemoData(prisma, { asmA, asmS, teamA: [ex1, ex2], teamS: [ex3] });

  console.log(`Seeded demo users (password: ${DEMO_PASSWORD}); admin is ${admin.email}`);
}

main().finally(() => prisma.$disconnect());
