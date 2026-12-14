/** Ghana university directory seed data used by `npm run seed`. */
export type CampusSeed = {
  name: string;
  address: string;
  latitude: number | null;
  longitude: number | null;
  description?: string;
};

export type UniversitySeed = {
  name: string;
  short_name: string;
  code: string;
  city: string;
  region: string;
  description: string;
  latitude: number | null;
  longitude: number | null;
  campuses: CampusSeed[];
};

export const UNIVERSITY_SEED: UniversitySeed[] = [
  {
    name: "Accra Technical University",
    short_name: "ATU",
    code: "atu",
    city: "Accra",
    region: "Greater Accra",
    description:
      "Public technical university in central Accra. The main campus is on Barnes Road, near the central business district and easily reached from Adabraka, Kokomlemle and Osu.",
    latitude: 5.5566,
    longitude: -0.2074,
    campuses: [
      {
        name: "Main Campus",
        address: "Barnes Road, Accra",
        latitude: 5.5566,
        longitude: -0.2074,
      },
      {
        name: "North Campus",
        address: "Near Mampong, Accra",
        latitude: 5.6043,
        longitude: -0.2092,
        description: "Engineering and applied science blocks north of the city centre.",
      },
    ],
  },
  {
    name: "University of Ghana",
    short_name: "UG",
    code: "ug",
    city: "Accra",
    region: "Greater Accra",
    description:
      "Ghana's oldest and largest university. Students are based at Legon in north-eastern Accra or at the City Campus in the central business district.",
    latitude: 5.6505,
    longitude: -0.1872,
    campuses: [
      {
        name: "Legon Campus",
        address: "Legon, Accra",
        latitude: 5.6505,
        longitude: -0.1872,
        description: "Main campus, with halls of residence and teaching departments.",
      },
      {
        name: "City Campus",
        address: "Korle Bu / Adabraka area, Accra",
        latitude: 5.5399,
        longitude: -0.2253,
        description: "Distance and continuing education programmes in central Accra.",
      },
    ],
  },
  {
    name: "University of Professional Studies, Accra",
    short_name: "UPSA",
    code: "upsa",
    city: "Accra",
    region: "Greater Accra",
    description:
      "Public university focused on business, management and professional studies, located on the Madina road at Shiashie, east of central Accra.",
    latitude: 5.6367,
    longitude: -0.1697,
    campuses: [
      {
        name: "Madina Campus",
        address: "Off Trinity College Road, Shiashie, Accra",
        latitude: 5.6367,
        longitude: -0.1697,
      },
    ],
  },
  {
    name: "Kwame Nkrumah University of Science and Technology",
    short_name: "KNUST",
    code: "knust",
    city: "Kumasi",
    region: "Ashanti",
    description:
      "Ghana's leading science and technology university, at Ayeduase in Kumasi. Student accommodation is concentrated in Ayeduase, Bomso, Kentinkrono and Asuoyeboah.",
    latitude: 6.6732,
    longitude: -1.5716,
    campuses: [
      {
        name: "Main Campus",
        address: "Ayeduase, Kumasi",
        latitude: 6.6732,
        longitude: -1.5716,
      },
    ],
  },
];

/** Great-circle distance in kilometres, rounded to one decimal place. */
export function haversineKm(
  aLat: number,
  aLng: number,
  bLat: number,
  bLng: number,
): number {
  const toRad = (value: number) => (value * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(bLat - aLat);
  const dLng = toRad(bLng - aLng);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)) * 10) / 10;
}

/** Facilities offered as multi-select options when a manager lists a hostel. */
export const FACILITY_OPTIONS = [
  "24/7 security",
  "Gated compound",
  "CCTV",
  "Backup water storage",
  "Borehole water",
  "Prepaid electricity meter",
  "Backup generator",
  "Wifi",
  "Furnished rooms",
  "Shared kitchen",
  "Kitchenette",
  "Ensuite bathroom",
  "Shared bathroom",
  "Study area",
  "Laundry area",
  "Car park",
  "Balcony",
  "Air conditioning",
  "Fan",
  "Wheelchair access",
] as const;

export const RESERVATION_PACKAGES = [
  { code: "one_week", label: "1 week", days: 7, amountMinor: 10000, platformShareMinor: 10000, managerCompensationMinor: 0, recommended: false },
  { code: "two_weeks", label: "2 weeks", days: 14, amountMinor: 15000, platformShareMinor: 15000, managerCompensationMinor: 0, recommended: true },
  { code: "one_month", label: "1 month", days: 30, amountMinor: 28000, platformShareMinor: 14000, managerCompensationMinor: 14000, recommended: false },
] as const;

export type PackageCode = (typeof RESERVATION_PACKAGES)[number]["code"];

export function findPackage(code: string) {
  return RESERVATION_PACKAGES.find((item) => item.code === code) ?? null;
}
