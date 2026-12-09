/**
 * Policy pages. These are drafted from the product rules but are NOT legal
 * advice and must be reviewed by a Ghanaian lawyer before launch. The banner
 * rendered on every page says so.
 */
export type LegalDoc = {
  slug: string;
  title: string;
  summary: string;
  sections: { heading: string; paragraphs: string[]; bullets?: string[] }[];
};

const REVIEW = "This document is a draft for review by qualified Ghanaian legal counsel before launch.";

export const LEGAL_DOCS: LegalDoc[] = [
  {
    slug: "terms",
    title: "Terms and Conditions",
    summary: "The rules for using the platform as a student, hostel manager, ambassador or staff member.",
    sections: [
      {
        heading: "Who we are",
        paragraphs: [
          "The platform lists student accommodation submitted by hostel managers and lets students book rooms or reserve them in advance. The platform is not the landlord and does not own or operate any hostel.",
          REVIEW,
        ],
      },
      {
        heading: "Accounts",
        paragraphs: [
          "You must give accurate information and keep your sign-in details private. One account per person. Accounts may be suspended where there is fraud, abuse or a serious safety concern, and the reason is recorded in our audit log.",
        ],
      },
      {
        heading: "Listings and verification",
        paragraphs: [
          "Hostel managers are responsible for the accuracy of their listings, photographs, room categories and prices. The platform reviews listings before they become visible and may suspend a listing that is inaccurate or unsafe. Verification confirms that we have reviewed the information supplied; it is not a guarantee of quality.",
        ],
      },
      {
        heading: "Payments",
        paragraphs: [
          "Payments are processed by Paystack. A booking or reservation is confirmed only after the payment provider confirms the transaction to our server. The platform never asks students to pay a manager outside the platform, and doing so removes the protection described in the refund policy.",
        ],
      },
      {
        heading: "Accommodation money",
        paragraphs: [
          "Accommodation payments are held for hostel managers and settled to them after the booking, separately from platform revenue. Reservation fees are platform revenue, except the disclosed manager compensation for one-month reservations.",
        ],
      },
      {
        heading: "Changes",
        paragraphs: [
          "Prices for reservations are shown before payment. We may change platform fees for future bookings with notice; confirmed bookings and paid reservations keep the terms that applied when they were made.",
        ],
      },
    ],
  },
  {
    slug: "privacy",
    title: "Privacy Policy",
    summary: "What we collect, why, and who can see it, in line with the Data Protection Act, 2012 (Act 843).",
    sections: [
      {
        heading: "What we collect",
        paragraphs: [
          "Account details: name, email address, mobile number and password hash. Academic details you choose to give: stage, universities, programme, admission status, expected arrival. Transaction records: payments, bookings, reservations and support cases.",
          "Payments are processed by the payment provider. We do not store card numbers, mobile money PINs or full payment credentials.",
        ],
      },
      {
        heading: "Why we collect it",
        paragraphs: [
          "To create and secure your account, show relevant hostels, process bookings and reservations, coordinate accommodation, meet accounting and audit obligations, prevent fraud, and provide support.",
        ],
      },
      {
        heading: "Who can see it",
        paragraphs: [
          "Platform staff see records needed to operate the service. A hostel manager sees your name and contact details only after a confirmed booking or reservation with their hostel, and never sees your payment card data. Other students never see your details.",
        ],
      },
      {
        heading: "Your rights",
        paragraphs: [
          "You can ask for a copy of your data, request corrections, or ask for your account to be closed. Some records, such as completed transactions, are kept for accounting and dispute periods. Requests go through the support centre.",
        ],
      },
      {
        heading: "Location data",
        paragraphs: [
          "Maps show approximate hostel locations. We do not track your device location, and the platform does not request GPS access.",
        ],
      },
    ],
  },
  {
    slug: "reservation-policy",
    title: "Reservation Policy",
    summary: "How advance reservations work, when they are confirmed, when they expire and when they can be extended.",
    sections: [
      {
        heading: "What a reservation is",
        paragraphs: [
          "A reservation holds a room near a chosen university for a fixed period: 1 week (GH₵100), 2 weeks (GH₵150) or 1 month (GH₵280). It is not rent and it does not guarantee admission.",
        ],
      },
      {
        heading: "Confirmation",
        paragraphs: [
          "A reservation becomes confirmed only after the hostel manager confirms that a room has been allocated to you, either a specific room or an agreed room category. Until then, no accommodation is guaranteed.",
        ],
      },
      {
        heading: "Expiry",
        paragraphs: [
          "Each reservation has a start date and an expiry date. We notify you before expiry. Reservations do not extend automatically. You may request an extension before expiry, subject to the manager still having a room available and payment of the extension fee.",
        ],
      },
      {
        heading: "University changes and cancellations",
        paragraphs: [
          "If you gain admission to a different university, update your admission status and open a support case. We apply this policy consistently: a reservation fee is non-refundable once the manager has confirmed the allocation because the room has been held out of the market.",
          "If the platform or the hostel cannot provide the reserved accommodation, if a duplicate payment occurred, or if a transaction is shown to be fraudulent, we investigate and refund where appropriate.",
        ],
      },
      {
        heading: "Manager compensation",
        paragraphs: [
          "Where a one-month reservation is confirmed by the hostel manager, the hostel receives a GH₵140 compensation for holding the room for the whole period. Managers do not receive compensation for one-week or two-week reservations under the current commercial arrangement. Students pay only the reservation price shown; the internal split is disclosed to the hostel manager and platform administrators.",
        ],
      },
    ],
  },
  {
    slug: "refunds",
    title: "Cancellation and Refund Policy",
    summary: "When money is returned, how long it takes, and how to report a problem.",
    sections: [
      {
        heading: "Reservation fees",
        paragraphs: [
          "Before a hostel manager confirms the allocation, a reservation can be cancelled with a refund of the reservation fee, less any payment provider cost that the provider does not return. After confirmation, the fee is non-refundable because the room has been held.",
        ],
      },
      {
        heading: "Accommodation bookings",
        paragraphs: [
          "Cancellation terms for a confirmed booking are shown before payment and apply according to how close the move-in date is. Where a hostel cannot provide the room that was paid for, the accommodation payment is refunded in full.",
        ],
      },
      {
        heading: "Always refundable",
        paragraphs: [
          "Duplicate payments, payments taken for a service that was not delivered, and fraudulent transactions are refunded regardless of the cancellation terms.",
        ],
      },
      {
        heading: "How refunds are processed",
        paragraphs: [
          "Refunds are approved by an administrator and returned through the same payment provider. Provider settlement times vary by channel; mobile money is usually faster than card refunds. Every refund has a reference and is recorded in the financial ledger.",
        ],
      },
      {
        heading: "How to raise a problem",
        paragraphs: [
          "Open a support case with the transaction reference. If unresolved, ask for the case to be escalated; the escalation and resolution are recorded in the case history.",
        ],
      },
    ],
  },
  {
    slug: "hostel-manager-agreement",
    title: "Hostel Manager Agreement",
    summary: "The obligations of a hostel manager listing accommodation on the platform.",
    sections: [
      {
        heading: "Accurate information",
        paragraphs: [
          "You must submit accurate photographs, room categories, prices, facilities, security information and availability, and keep them current. Listings that misrepresent a hostel are suspended.",
        ],
      },
      {
        heading: "Honouring reservations",
        paragraphs: [
          "When you confirm an advance reservation, you commit a room or room category for the whole reservation period. A committed room must not be sold to another customer during that period. Where you cannot honour a confirmed reservation, the platform manages a resolution with the student and you remain responsible for the accommodation or the refund.",
        ],
      },
      {
        heading: "Money",
        paragraphs: [
          "Accommodation payments are collected by the platform and settled to you after the booking, less the platform commission disclosed in your dashboard. Reservation compensation applies only to one-month reservations and is payable after you confirm and commit the room for the full period.",
        ],
      },
      {
        heading: "Conduct",
        paragraphs: [
          "Communicate through the platform, never ask a student to pay outside it, and never discriminate against students on grounds that are unlawful in Ghana.",
        ],
      },
    ],
  },
  {
    slug: "ambassador-agreement",
    title: "Ambassador Agreement",
    summary: "How the campus ambassador programme works and when commissions are paid.",
    sections: [
      {
        heading: "Role",
        paragraphs: [
          "Ambassadors are invited by platform staff. You promote the platform on campus using your referral code and link. You must not misrepresent the platform, promise admission, or charge students to use your code.",
        ],
      },
      {
        heading: "Commission",
        paragraphs: [
          "Commission is earned only on qualifying completed accommodation bookings made by students you referred. Registration or a reservation alone does not earn commission. The starting rate is GH₵15 per qualifying completed booking, set by administrators and shown in your dashboard.",
        ],
      },
      {
        heading: "Attribution and fraud",
        paragraphs: [
          "A student can be attributed to one ambassador only. Self-referrals, duplicate accounts, fake bookings and attempts to claim the same booking twice are treated as fraud and result in suspension.",
        ],
      },
      {
        heading: "Payment",
        paragraphs: [
          "Approved commissions are paid to your recorded mobile money or bank details. You are responsible for any tax obligations on your earnings.",
        ],
      },
    ],
  },
];

export function legalDoc(slug: string): LegalDoc | undefined {
  return LEGAL_DOCS.find((doc) => doc.slug === slug);
}
