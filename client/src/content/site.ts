// Editable site copy. Anything marked TODO(owner) is placeholder text to confirm or replace.

export const siteCopy = {
  tagline: "A quiet cottage of your own",
  intro:
    "Private cottages set among the trees. Wake to mist and birdsong, spend the day outdoors, and end it by a warm light.",
  // TODO(owner): replace with the real story of the property.
  story: [
    "We started with a simple idea: a place where families and friends can slow down without giving up comfort.",
    "Each cottage stands on its own, so your stay is private. Mornings begin quietly, evenings end around a shared fire, and the days in between are yours to fill or leave empty.",
    "We look after the property ourselves, so there is always someone to call if you need anything.",
  ],
  values: [
    { title: "Private by design", text: "Every cottage is a separate building with its own entrance and porch." },
    { title: "Simple comforts", text: "Clean linen, hot water, reliable WiFi and a good bed. We keep the basics right." },
    { title: "Looked after locally", text: "Our team lives nearby and knows the area, the weather and the best places to eat." },
  ],
};

// TODO(owner): replace with the real activities and food on offer.
export const experiences = [
  { title: "Morning walks", text: "Quiet trails start from the property. Ask us for a route that suits your pace.", tag: "Outdoors" },
  { title: "Bonfire evenings", text: "Evenings by the fire with tea or something hot to eat. Ask at the desk to arrange one.", tag: "On site" },
  { title: "Home-style meals", text: "Simple, freshly cooked meals can be arranged on request.", tag: "Food" },
  { title: "Stargazing", text: "Away from city lights, clear nights show far more stars than you expect.", tag: "On site" },
  { title: "Local sightseeing", text: "We can suggest nearby places to visit and help arrange a driver.", tag: "Nearby" },
  { title: "Slow days", text: "Bring a book. Some of our guests never leave the porch.", tag: "Rest" },
];

// TODO(owner): add real places and distances. No distances are shown until confirmed.
export const gettingHere = [
  "By road: share your starting point when you call and we will send the best route.",
  "By train or air: tell us your arrival time and we can help arrange a pickup.",
  "Parking is available at the property.",
];

export const faqGroups = [
  {
    group: "Booking and payment",
    items: [
      ["How do I book?", "Pick your dates on the cottage page, enter your details and pay online. You get a booking number straight away."],
      ["What does the price include?", "The nightly rate plus GST, which is shown before you pay. There are no hidden fees at checkout."],
      ["How long are my dates held?", "For 15 minutes while you complete payment. If you do not pay, the dates are released."],
      ["Which payment methods work?", "UPI, cards and net banking through our payment partner."],
    ],
  },
  {
    group: "Your stay",
    items: [
      ["What are check-in and check-out times?", "These are shown on the policies page and in your booking."],
      ["Do I need to carry ID?", "Yes. Please carry a government photo ID for every adult guest."],
      ["Are children welcome?", "Yes. Add them when you choose your guests so we can confirm the cottage fits your group."],
      ["Can I arrange meals?", "Ask us when you book or on arrival and we will arrange what we can."],
    ],
  },
  {
    group: "Changes and help",
    items: [
      ["Can I change or cancel a booking?", "Call us with your booking number and we will help. See the terms page for details."],
      ["How do I check my booking?", "Use Find my booking with your booking number and the phone number you booked with."],
      ["Who do I contact if something goes wrong?", "Call the number on the contact page. We answer during the day and for arrivals in the evening."],
    ],
  },
] as const;
