// Column mapping for prospect CSV imports. Header matching ignores case, spaces and punctuation,
// so the CSV exported from this CRM can be edited and re-imported.

export const IMPORT_FIELDS = {
  schoolName: ["schoolname", "school", "name", "nameofschool", "institutename", "institute", "coachingname", "schoolinstitutename", "schoolorinstitutename"],
  accountType: ["accounttype", "account", "schoolorcoaching", "schoolcoaching", "segment"],
  category: ["category", "board", "schoolcategory"],
  schoolType: ["type", "schooltype", "institutetype"],
  phone: ["phone", "schoolphone", "phonenumber", "mobile", "contactnumber"],
  email: ["email", "schoolemail"],
  website: ["website", "url"],
  address: ["address", "schooladdress"],
  pinCode: ["pin", "pincode", "postalcode", "zip"],
  state: ["state"],
  district: ["district"],
  city: ["city", "town"],
  area: ["area", "locality", "arealocality"],
  latitude: ["latitude", "lat"],
  longitude: ["longitude", "lng", "long"],
  studentCount: ["students", "studentcount", "noofstudents", "approxstudents", "strength"],
  branchCount: ["branches", "branchcount", "noofbranches"],
  grades: ["grades", "gradesavailable", "nepstages", "stages", "levels", "schoollevels", "gradesnepstages"],
  affiliationNo: ["affiliationno", "affiliationnumber", "boardaffiliationnumber", "affiliation"],
  managementName: ["management", "trust", "managementname", "trustname"],
  principalName: ["principal", "principalname"],
  principalPhone: ["principalphone", "principalcontact", "principalmobile"],
  principalEmail: ["principalemail"],
  coordinatorName: ["coordinator", "coordinatorname"],
  coordinatorPhone: ["coordinatorphone", "coordinatorcontact"],
  coordinatorEmail: ["coordinatoremail"],
  mediumOfInstruction: ["medium", "mediumofinstruction", "language"],
  establishedYear: ["established", "establishedyear", "yearofestablishment", "founded"],
  teacherCount: ["teachers", "teachercount", "noofteachers", "faculty", "facultycount"],
  feeMin: ["feemin", "minfee", "annualfeemin", "feefrom"],
  feeMax: ["feemax", "maxfee", "annualfeemax", "feeto"],
  mapsUrl: ["mapsurl", "googlemaps", "googlemapslink", "maplink", "location", "googlelocation"],
  leadSource: ["leadsource", "source"],
  channel: ["channel", "prospectchannel"],
  assignedToEmail: ["assignedtoemail", "owneremail", "salespersonemail"],
  priority: ["priority", "leadpriority"],
  programmes: ["programmes", "programs", "interestedprogrammes", "products"],
  estimatedPotential: ["estimatedpotential", "potential", "businesspotential"],
  remarks: ["remarks", "notes", "comments"],
  exams: ["exams", "courses", "coursesexams", "examsoffered", "coursesoffered", "examscourses"],
  deliveryMode: ["deliverymode", "teachingmode", "mode", "modeofteaching"],
} as const;

export type ImportField = keyof typeof IMPORT_FIELDS;

export const normHeader = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Map CSV header positions to CRM fields. Unknown columns are ignored. */
export function mapHeaders(headers: string[]): { map: Partial<Record<ImportField, number>>; unknown: string[] } {
  const map: Partial<Record<ImportField, number>> = {};
  const unknown: string[] = [];
  headers.forEach((h, i) => {
    const n = normHeader(h);
    const field = (Object.keys(IMPORT_FIELDS) as ImportField[]).find((f) => (IMPORT_FIELDS[f] as readonly string[]).includes(n));
    if (field && map[field] === undefined) map[field] = i;
    else if (!field && n) unknown.push(h);
  });
  return { map, unknown };
}

export const TEMPLATE_HEADERS = [
  "School Name", "Account Type", "Category", "Type", "Phone", "Email", "Website", "Address", "PIN", "State", "District", "City", "Area",
  "Students", "Branches", "NEP Stages", "Affiliation No", "Management", "Principal", "Principal Phone", "Principal Email",
  "Coordinator", "Coordinator Phone", "Coordinator Email", "Medium", "Established", "Teachers", "Fee Min", "Fee Max",
  "Google Maps Link", "Lead Source", "Channel", "Assigned To Email", "Priority",
  "Programmes", "Estimated Potential", "Remarks", "Exams", "Teaching Mode",
];
