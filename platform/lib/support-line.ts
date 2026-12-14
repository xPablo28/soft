/**
 * The support line, in the forms every surface needs.
 *
 * Kept free of server imports so the header, footer and chat widget can all
 * agree on one number. `lib/chat.ts` re-exports this for server-side use.
 */
export const SUPPORT_LINE = {
  phone: "0592502876",
  /** The way it is printed for people. */
  display: "059 250 2876",
  /** Same number in the international form people dial from outside Ghana. */
  phoneInternational: "+233592502876",
  whatsapp: "+233592502876",
  /** Ready for an href; the line actually rings when clicked on a phone. */
  tel: "tel:+233592502876",
  hours: "Monday to Saturday, 8am – 6pm",
  greeting:
    "Hello, you are through to the Hostel Ghana support desk. Tell us what you need help with and someone from the team will reply here. You can also call the support line during working hours.",
} as const;
