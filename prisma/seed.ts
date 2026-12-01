import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import {
  DEFAULT_CHANNELS, DEFAULT_LEAD_SOURCES, DEFAULT_PROGRAMMES, DEFAULT_STAGES,
} from "../src/lib/constants";
import { normaliseName, phoneKey } from "../src/lib/duplicates";
import { nextCrmId } from "../src/server/crm-id";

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

  if (process.env.SEED_DEMO === "false") return;
  if (await prisma.user.count()) {
    console.log("Users already exist; skipping demo data.");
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
  console.log(`Seeded demo users (password: ${DEMO_PASSWORD}); admin is ${admin.email}`);
}

main().finally(() => prisma.$disconnect());
