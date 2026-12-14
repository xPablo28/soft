/**
 * Single source of truth for the two questionnaires.
 *
 * The same definitions are used by:
 *  - the respondent forms (field rendering and validation),
 *  - the review step before submission,
 *  - the server-side submission endpoint (validation of every stored value),
 *  - the administrator dashboard and CSV exports (labels).
 *
 * Option values are stable machine keys. They are never re-used, so stored
 * responses keep their meaning if wording changes later.
 */

export type SurveyType = "student" | "manager";

export type LocationKey = "atu" | "ug_city";

export const LOCATIONS: { value: LocationKey; label: string; short: string }[] = [
  { value: "atu", label: "Accra Technical University (ATU)", short: "ATU" },
  { value: "ug_city", label: "University of Ghana City Campus", short: "UG City Campus" },
];

type Option = { value: string; label: string };

const yesNo: Option[] = [
  { value: "yes", label: "Yes" },
  { value: "no", label: "No" },
];

export const PACKAGES = [
  { value: "1_week", label: "1 week", price: "GH\u20b5100", amount: 100 },
  { value: "2_weeks", label: "2 weeks", price: "GH\u20b5150", amount: 150 },
  { value: "1_month", label: "1 month", price: "GH\u20b5280", amount: 280 },
] as const;

export type PackageValue = (typeof PACKAGES)[number]["value"];

/** Money format used across the app: GH₵100, GH₵1,250 */
export function formatCedis(amount: number | string | null | undefined): string {
  if (amount === null || amount === undefined || amount === "") return "—";
  const value = typeof amount === "string" ? Number(amount) : amount;
  if (!Number.isFinite(value)) return "—";
  return `GH\u20b5${value.toLocaleString("en-GH", { maximumFractionDigits: 2 })}`;
}

export const PRIORITY_FACTORS = [
  { key: "distance", label: "Distance from campus" },
  { key: "price", label: "Price" },
  { key: "security", label: "Security" },
  { key: "utilities", label: "Electricity and water" },
  { key: "wifi", label: "Wi-Fi" },
  { key: "occupancy", label: "Room occupancy" },
  { key: "cleanliness", label: "Cleanliness" },
  { key: "facilities", label: "Available facilities" },
] as const;

export const IMPORTANCE_SCALE: Option[] = [
  { value: "1", label: "Not important" },
  { value: "2", label: "Slightly important" },
  { value: "3", label: "Moderately important" },
  { value: "4", label: "Important" },
  { value: "5", label: "Extremely important" },
];

export type FieldDef =
  | {
      kind: "single";
      name: string;
      label: string;
      help?: string;
      required?: boolean;
      options: Option[];
      requiredOtherFor?: string;
      otherField?: string;
    }
  | {
      kind: "multi";
      name: string;
      label: string;
      help?: string;
      required?: boolean;
      options: Option[];
      otherField?: string;
    }
  | { kind: "text"; name: string; label: string; help?: string; required?: boolean; maxLength?: number; placeholder?: string }
  | { kind: "textarea"; name: string; label: string; help?: string; required?: boolean; maxLength?: number; placeholder?: string }
  | { kind: "number"; name: string; label: string; help?: string; required?: boolean; min?: number; max?: number; suffix?: string; integer?: boolean }
  | { kind: "matrix"; name: string; label: string; help?: string; rows: { key: string; label: string }[]; scale: Option[] };

export type SectionDef = {
  id: string;
  title: string;
  intro?: string;
  fields: FieldDef[];
};

/* ------------------------------------------------------------------------- */
/* Student questionnaire                                                     */
/* ------------------------------------------------------------------------- */

export const STUDENT_SECTIONS: SectionDef[] = [
  {
    id: "student_a",
    title: "Section A: Background Information",
    fields: [
      {
        kind: "single",
        name: "institution",
        label: "Which institution are you associated with?",
        required: true,
        options: [
          { value: "atu", label: "Accra Technical University (ATU)" },
          { value: "ug", label: "University of Ghana City Campus" },
        ],
        requiredOtherFor: "other",
        otherField: "institution_other",
      },
      {
        kind: "single",
        name: "educational_status",
        label: "What is your current educational status?",
        required: true,
        options: [
          { value: "awaiting_admission", label: "Awaiting university admission" },
          { value: "admitted_not_enrolled", label: "Admitted but not yet enrolled" },
          { value: "currently_enrolled", label: "Currently enrolled" },
          { value: "planning_to_apply", label: "Planning to apply to university" },
          { value: "other", label: "Other" },
        ],
      },
      {
        kind: "multi",
        name: "universities_applied_to",
        label: "Which university or universities have you applied to?",
        help: "Select all that apply, or use the text box for any other institution.",
        required: true,
        options: [
          { value: "atu", label: "Accra Technical University (ATU)" },
          { value: "ug", label: "University of Ghana (Legon)" },
          { value: "ug_city", label: "University of Ghana City Campus" },
          { value: "knust", label: "KNUST" },
          { value: "ucc", label: "University of Cape Coast" },
          { value: "uew", label: "University of Education, Winneba" },
          { value: "gimpa", label: "GIMPA" },
          { value: "upsa", label: "UPSA" },
          { value: "not_applied", label: "I have not applied yet" },
        ],
        otherField: "universities_applied_to_other",
      },
      {
        kind: "text",
        name: "programme",
        label: "What programme are you applying for or studying?",
        required: true,
        maxLength: 120,
        placeholder: "e.g. BSc Computer Science",
      },
      {
        kind: "single",
        name: "accommodation_secured",
        label: "Have you secured accommodation for your next academic period?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "still_searching", label: "Still searching" },
        ],
      },
    ],
  },
  {
    id: "student_b",
    title: "Section B: Accommodation Challenges",
    fields: [
      {
        kind: "single",
        name: "accommodation_search_method",
        label: "How do you normally find student accommodation?",
        required: true,
        options: [
          { value: "friends_family", label: "Friends or family" },
          { value: "social_media", label: "Social media" },
          { value: "university_recommendation", label: "University recommendations" },
          { value: "hostel_agents", label: "Hostel agents" },
          { value: "physical_visits", label: "Physical visits" },
          { value: "online_platforms", label: "Online platforms" },
          { value: "other", label: "Other" },
        ],
        requiredOtherFor: "other",
        otherField: "accommodation_search_method_other",
      },
      {
        kind: "textarea",
        name: "accommodation_challenges",
        label: "What is your biggest challenge when searching for accommodation?",
        required: true,
        maxLength: 1200,
      },
      {
        kind: "single",
        name: "prior_accommodation_difficulty",
        label: "Have you ever experienced difficulty finding accommodation after receiving admission?",
        required: true,
        options: yesNo,
      },
      {
        kind: "single",
        name: "travelled_without_accommodation",
        label: "Have you ever travelled to a university location before securing accommodation?",
        required: true,
        options: yesNo,
      },
      {
        kind: "matrix",
        name: "hostel_selection_priorities",
        label: "How important are the following factors when choosing a hostel?",
        help: "Rate every factor on a five-point scale.",
        rows: PRIORITY_FACTORS.map((f) => ({ key: f.key, label: f.label })),
        scale: IMPORTANCE_SCALE,
      },
    ],
  },
  {
    id: "student_c",
    title: "Section C: Platform Interest",
    fields: [
      {
        kind: "single",
        name: "platform_interest",
        label: "Would you use an online platform that allows you to discover and reserve hostels before travelling to campus?",
        required: true,
        options: [
          { value: "definitely", label: "Definitely" },
          { value: "probably", label: "Probably" },
          { value: "unsure", label: "Unsure" },
          { value: "probably_not", label: "Probably not" },
          { value: "definitely_not", label: "Definitely not" },
        ],
      },
      {
        kind: "single",
        name: "pre_admission_reservation_interest",
        label: "Would you be comfortable reserving accommodation before receiving your admission letter, provided the terms were clear?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "unsure", label: "Unsure" },
        ],
      },
      {
        kind: "multi",
        name: "expected_hostel_information",
        label: "What information would you expect to see before reserving a hostel?",
        help: "Select everything you would want to see.",
        required: true,
        options: [
          { value: "hostel_photos", label: "Hostel photographs" },
          { value: "room_photos", label: "Room photographs" },
          { value: "prices", label: "Prices" },
          { value: "facilities", label: "Facilities" },
          { value: "distance", label: "Distance from campus" },
          { value: "availability", label: "Room availability" },
          { value: "reviews", label: "Reviews" },
          { value: "security_info", label: "Security information" },
          { value: "other", label: "Other" },
        ],
        otherField: "expected_hostel_information_other",
      },
      {
        kind: "single",
        name: "confidence_in_verified_information",
        label: "Would verified hostel information increase your confidence?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "unsure", label: "Unsure" },
        ],
      },
      {
        kind: "single",
        name: "platform_communication_preference",
        label: "Would you prefer to communicate with the hostel through the platform?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "no_preference", label: "No preference" },
        ],
      },
    ],
  },
  {
    id: "student_d",
    title: "Section D: Pricing Validation",
    intro:
      "The proposed reservation fees are listed below. These are research prices only: no payment is collected through this survey.",
    fields: [
      {
        kind: "single",
        name: "preferred_package",
        label: "Which package would you most likely choose?",
        required: true,
        options: [
          { value: "1_week", label: "1 week \u2014 GH\u20b5100" },
          { value: "2_weeks", label: "2 weeks \u2014 GH\u20b5150" },
          { value: "1_month", label: "1 month \u2014 GH\u20b5280" },
          { value: "none", label: "None" },
        ],
      },
      {
        kind: "single",
        name: "price_affordability",
        label: "How would you describe these prices?",
        required: true,
        options: [
          { value: "very_affordable", label: "Very affordable" },
          { value: "affordable", label: "Affordable" },
          { value: "neither", label: "Neither affordable nor expensive" },
          { value: "expensive", label: "Expensive" },
          { value: "very_expensive", label: "Very expensive" },
        ],
      },
      {
        kind: "single",
        name: "willingness_to_pay",
        label:
          "Would you actually pay the selected reservation fee if the accommodation and reservation conditions were verified?",
        required: true,
        options: [
          { value: "definitely", label: "Definitely" },
          { value: "probably", label: "Probably" },
          { value: "unsure", label: "Unsure" },
          { value: "probably_not", label: "Probably not" },
          { value: "definitely_not", label: "Definitely not" },
        ],
      },
      {
        kind: "number",
        name: "maximum_monthly_reservation_price",
        label: "What is the maximum amount you would pay for a one-month advance reservation?",
        help: "Enter an amount in Ghana cedis.",
        required: true,
        min: 0,
        max: 100000,
        suffix: "GH\u20b5",
      },
      {
        kind: "textarea",
        name: "trust_requirements",
        label: "What would make you comfortable paying a reservation fee?",
        required: true,
        maxLength: 1200,
      },
    ],
  },
  {
    id: "student_e",
    title: "Section E: Trust and Expectations",
    fields: [
      {
        kind: "textarea",
        name: "distrust_concerns",
        label: "What would make you distrust an online hostel reservation platform?",
        required: true,
        maxLength: 1200,
      },
      {
        kind: "single",
        name: "receipt_expectation",
        label: "Would you expect a confirmation receipt and unique reservation ID after payment?",
        required: true,
        options: yesNo,
      },
      {
        kind: "single",
        name: "reminder_preference",
        label: "Would you like reminders before your reservation expires?",
        required: true,
        options: yesNo,
      },
      {
        kind: "single",
        name: "extension_interest",
        label: "If your admission is delayed, would you consider paying to extend your reservation?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "depends_on_cost", label: "Depends on the cost" },
        ],
      },
      {
        kind: "textarea",
        name: "additional_features",
        label: "What additional features would you like the platform to provide?",
        required: false,
        maxLength: 1200,
      },
    ],
  },
];

/* ------------------------------------------------------------------------- */
/* Hostel manager questionnaire                                              */
/* ------------------------------------------------------------------------- */

export const MANAGER_SECTIONS: SectionDef[] = [
  {
    id: "manager_a",
    title: "Section A: Hostel Information",
    fields: [
      {
        kind: "text",
        name: "hostel_name",
        label: "Hostel name",
        required: true,
        maxLength: 120,
        placeholder: "Name of the hostel",
      },
      {
        kind: "text",
        name: "hostel_location",
        label: "Hostel location",
        help: "Area, street or landmark.",
        required: true,
        maxLength: 160,
        placeholder: "e.g. Ayawaso, near ATU campus",
      },
      {
        kind: "text",
        name: "student_population_served",
        label: "Primary institution or student population served",
        required: true,
        maxLength: 160,
        placeholder: "e.g. ATU students",
      },
      {
        kind: "number",
        name: "number_of_rooms",
        label: "Approximate number of rooms",
        required: true,
        min: 0,
        max: 10000,
        integer: true,
        suffix: "rooms",
      },
      {
        kind: "text",
        name: "room_categories",
        label: "Available room categories",
        help: "For example: single, double, four-in-a-room.",
        required: true,
        maxLength: 240,
      },
      {
        kind: "text",
        name: "accommodation_prices",
        label: "Current accommodation prices in GH\u20b5",
        help: "State the price per room category and the period it covers.",
        required: true,
        maxLength: 240,
        placeholder: "e.g. Double room GH\u20b52,500 per semester",
      },
      {
        kind: "number",
        name: "rooms_available",
        label: "Number of rooms normally available before the academic year begins",
        required: true,
        min: 0,
        max: 10000,
        integer: true,
        suffix: "rooms",
      },
    ],
  },
  {
    id: "manager_b",
    title: "Section B: Existing Business Challenges",
    fields: [
      {
        kind: "textarea",
        name: "student_discovery_methods",
        label: "How do students normally discover your hostel?",
        required: true,
        maxLength: 800,
      },
      {
        kind: "text",
        name: "enquiry_period",
        label: "When do you usually start receiving accommodation enquiries?",
        help: "For example: five months before the academic year begins.",
        required: true,
        maxLength: 240,
      },
      {
        kind: "single",
        name: "pre_admission_enquiries",
        label: "Do you receive enquiries from students awaiting admission?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "unsure", label: "Unsure" },
        ],
      },
      {
        kind: "textarea",
        name: "operational_challenges",
        label: "What are your biggest challenges in managing hostel reservations?",
        required: true,
        maxLength: 1200,
      },
      {
        kind: "textarea",
        name: "failed_enquiries",
        label: "Have students ever made enquiries and failed to follow through?",
        help: "Describe what usually happens.",
        required: true,
        maxLength: 1200,
      },
    ],
  },
  {
    id: "manager_c",
    title: "Section C: Advance Reservation Model",
    fields: [
      {
        kind: "single",
        name: "platform_interest",
        label: "Would you be interested in receiving advance reservation requests through an online platform?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "unsure", label: "Unsure" },
        ],
      },
      {
        kind: "single",
        name: "pre_admission_reservation_willingness",
        label: "Would you be willing to reserve accommodation for a student awaiting admission?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "depends_on_conditions", label: "Depends on the conditions" },
        ],
      },
      {
        kind: "single",
        name: "maximum_commitment_period",
        label: "What is the longest period you would be comfortable committing accommodation?",
        required: true,
        options: [
          { value: "1_week", label: "1 week" },
          { value: "2_weeks", label: "2 weeks" },
          { value: "1_month", label: "1 month" },
          { value: "only_after_admission", label: "Only after admission" },
        ],
      },
      {
        kind: "single",
        name: "willingness_to_accept_140",
        label:
          "Would you be willing to commit a room or agreed room category for one month in exchange for GH\u20b5140 compensation?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "depends_on_room", label: "Depends on the room" },
        ],
      },
      {
        kind: "single",
        name: "compensation_adequacy",
        label: "Is GH\u20b5140 sufficient compensation for a one-month reservation commitment?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "depends_on_demand", label: "Depends on demand" },
          { value: "depends_on_room", label: "Depends on the room" },
        ],
      },
      {
        kind: "number",
        name: "reservation_slots",
        label: "How many reservation slots could you allocate?",
        help: "Number of rooms or places you could hold for reservations.",
        required: true,
        min: 0,
        max: 10000,
        integer: true,
        suffix: "slots",
      },
      {
        kind: "single",
        name: "allocation_preference",
        label: "Would you prefer to commit specific rooms or a room category?",
        required: true,
        options: [
          { value: "specific_rooms", label: "Specific rooms" },
          { value: "room_category", label: "Room category" },
          { value: "either", label: "Either" },
        ],
      },
      {
        kind: "textarea",
        name: "commitment_conditions",
        label: "What conditions would you require before confirming a reservation?",
        required: true,
        maxLength: 1200,
      },
    ],
  },
  {
    id: "manager_d",
    title: "Section D: Platform Operations",
    fields: [
      {
        kind: "single",
        name: "dashboard_interest",
        label: "Would you use a manager dashboard to update room availability and prices?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "unsure", label: "Unsure" },
        ],
      },
      {
        kind: "single",
        name: "notification_preference",
        label: "Would you be comfortable receiving booking notifications through the platform?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "unsure", label: "Unsure" },
        ],
      },
      {
        kind: "single",
        name: "reservation_honouring_agreement",
        label: "Would you agree to honour a confirmed reservation throughout the agreed period?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "depends_on_conditions", label: "Depends on the conditions" },
        ],
      },
      {
        kind: "single",
        name: "accommodation_commission_willingness",
        label:
          "Would you be willing to pay an agreed commission on accommodation bookings generated through the platform?",
        required: true,
        options: [
          { value: "yes", label: "Yes" },
          { value: "no", label: "No" },
          { value: "depends_on_rate", label: "Depends on the rate" },
          { value: "unsure", label: "Unsure" },
        ],
      },
      {
        kind: "textarea",
        name: "additional_concerns",
        label: "What concerns or recommendations do you have?",
        required: false,
        maxLength: 1200,
      },
    ],
  },
];

export function sectionsFor(type: SurveyType): SectionDef[] {
  return type === "student" ? STUDENT_SECTIONS : MANAGER_SECTIONS;
}

export function fieldsFor(type: SurveyType): FieldDef[] {
  return sectionsFor(type).flatMap((s) => s.fields);
}

export const SURVEY_META: Record<
  SurveyType,
  { title: string; shortTitle: string; description: string; count: number; minutes: string }
> = {
  student: {
    title: "Student survey",
    shortTitle: "Student",
    description: "For students and prospective students at ATU and the University of Ghana City Campus.",
    count: 25,
    minutes: "8\u201310 minutes",
  },
  manager: {
    title: "Hostel manager survey",
    shortTitle: "Hostel manager",
    description: "For hostel owners and managers who serve students in Accra.",
    count: 25,
    minutes: "7\u20139 minutes",
  },
};

/* ------------------------------------------------------------------------- */
/* Helpers used by forms, review pages, dashboard and exports                */
/* ------------------------------------------------------------------------- */

export function labelForOption(options: Option[], value: string | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return options.find((o) => o.value === value)?.label ?? String(value);
}

export function locationLabel(key: string | null | undefined): string {
  if (!key) return "—";
  return LOCATIONS.find((l) => l.value === key)?.label ?? key;
}

export function locationShort(key: string | null | undefined): string {
  if (!key) return "—";
  return LOCATIONS.find((l) => l.value === key)?.short ?? key;
}

/** Human readable display of a stored answer, used on the review and detail pages. */
export function displayAnswer(field: FieldDef, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  switch (field.kind) {
    case "single":
      return labelForOption(field.options, String(value));
    case "multi": {
      const list = Array.isArray(value) ? value : [];
      if (list.length === 0) return "—";
      return list.map((v) => labelForOption(field.options, String(v))).join(", ");
    }
    case "matrix": {
      const entries = Object.entries((value ?? {}) as Record<string, string>);
      if (entries.length === 0) return "—";
      return entries
        .map(([k, v]) => {
          const row = field.rows.find((r) => r.key === k);
          return `${row?.label ?? k}: ${labelForOption(field.scale, String(v))}`;
        })
        .join("; ");
    }
    case "number": {
      const n = Number(value);
      if (!Number.isFinite(n)) return String(value);
      return field.suffix ? `${n.toLocaleString("en-GH")} ${field.suffix}` : n.toLocaleString("en-GH");
    }
    default:
      return String(value);
  }
}

/** Short display for tables: truncates long text answers. */
export function truncate(value: string, max = 60): string {
  if (value.length <= max) return value;
  return `${value.slice(0, max - 1)}\u2026`;
}
