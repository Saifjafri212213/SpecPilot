import type { Brief, Project, Spec } from "./spec.ts";

export const templates: { title: string; category: string; brief: Brief }[] = [
  {
    title: "Campus venue booking", category: "Education",
    brief: {
      name: "Campus Venue Booking", platform: "Web application",
      idea: "Build a platform for university students and staff to reserve campus venues, request events, avoid overlapping bookings, and obtain approval from venue administrators.",
      audience: "Students, event organizers, and university administrators",
      constraints: "Prevent conflicting time slots. Use role-based permissions. Mobile-friendly interface."
    }
  },
  {
    title: "Freelancer client portal", category: "Business",
    brief: {
      name: "Freelancer Client Portal", platform: "Web application",
      idea: "Build a dashboard for freelancers to manage clients, deliverables, project milestones, invoices, and client feedback in one place.",
      audience: "Independent freelancers and small agencies",
      constraints: "Email notifications are optional. Support simple invoice status tracking; no payment processing in the MVP."
    }
  },
  {
    title: "Open-source issue tracker", category: "Developer tools",
    brief: {
      name: "Open-source Issue Tracker", platform: "Web application",
      idea: "Build a workspace for developers to discover public GitHub issues matching their skills, bookmark issues and track progress from assignment through pull request review.",
      audience: "First-time open-source contributors",
      constraints: "Respect API rate limits. Use public GitHub data. Do not automatically post comments or create pull requests."
    }
  }
];

const sampleSpec: Spec = {
  summary: "A centralized reservation workspace that helps campus organizers find available spaces, submit event requests, and receive approvals without scheduling conflicts.",
  audience: ["Student organizers", "Faculty coordinators", "Venue administrators"],
  goals: ["Reduce manual venue coordination", "Prevent double bookings", "Make approval status visible to organizers"],
  assumptions: ["University identity accounts are available in a future release.", "Confirm venue capacity and cancellation policies with campus administration."],
  requirements: [
    { title: "Browse available venues", description: "Display each venue's capacity, available facilities and booking calendar.", priority: "Must have", acceptance: ["Filter venues by date and capacity.", "Show unavailable slots clearly."] },
    { title: "Request a reservation", description: "Organizers can select a venue and submit an event with a time range.", priority: "Must have", acceptance: ["Require valid start and end times.", "Reject overlapping approved or pending reservations."] },
    { title: "Approve booking requests", description: "Administrators review requests for venues they manage.", priority: "Must have", acceptance: ["Approve or reject with a reason.", "Organizers can see the new status."] },
    { title: "Track upcoming events", description: "Show users a personal calendar and reservation status.", priority: "Should have", acceptance: ["List upcoming and past requests.", "Filter requests by status."] }
  ],
  stories: [
    { role: "student organizer", want: "find available venues for my event", benefit: "I can avoid scheduling conflicts", criteria: ["Filter by date and capacity.", "Display only reservable time slots."] },
    { role: "venue administrator", want: "review reservation requests", benefit: "I can allocate facilities fairly", criteria: ["Show pending requests.", "Record approve or reject decisions."] }
  ],
  entities: [
    { name: "User", purpose: "Stores organizer and administrator identities.", fields: ["id: ObjectId", "name: string", "email: string (unique)", "role: organizer | admin"] },
    { name: "Venue", purpose: "Stores reservable campus facilities.", fields: ["id: ObjectId", "name: string", "capacity: number", "facilities: string[]", "managerId: ObjectId"] },
    { name: "Booking", purpose: "Tracks reservation requests and approval status.", fields: ["id: ObjectId", "venueId: ObjectId", "organizerId: ObjectId", "startsAt: Date", "endsAt: Date", "status: pending | approved | rejected"] }
  ],
  endpoints: [
    { method: "GET", path: "/api/venues", description: "List and filter venues by capacity and availability." },
    { method: "POST", path: "/api/bookings", description: "Validate and create a reservation request." },
    { method: "GET", path: "/api/bookings", description: "List reservations accessible to the current user." },
    { method: "PATCH", path: "/api/bookings/:id", description: "Approve, reject or cancel an authorized reservation." }
  ],
  stack: [
    { layer: "Frontend", technology: "React + Vite + TypeScript", rationale: "Responsive interface with client-side rendering." },
    { layer: "Backend", technology: "Node.js + Express REST API", rationale: "Keep validation and access control on the server." },
    { layer: "Database", technology: "MongoDB", rationale: "Store venues, users and reservations with indexed query fields." }
  ],
  tasks: [
    { title: "Configure project and database", phase: "Foundation", description: "Set up environment variables and schemas.", estimate: "2–3 hours" },
    { title: "Build venue directory", phase: "Core features", description: "Design venue search and availability filters.", estimate: "4–6 hours" },
    { title: "Implement booking validation", phase: "Core features", description: "Validate dates and enforce conflict rules server-side.", estimate: "4–6 hours" },
    { title: "Build approvals dashboard", phase: "Core features", description: "Add permission checks and approve/reject actions.", estimate: "3–5 hours" },
    { title: "Test and deploy", phase: "Release", description: "Verify access rules, scheduling conflicts and deployment.", estimate: "3–4 hours" }
  ],
  risks: [
    { title: "Concurrent reservations", mitigation: "Use transactional or atomic conflict checks; test two simultaneous booking attempts." },
    { title: "Unauthorized approvals", mitigation: "Enforce ownership and role checks for every mutation on the server." }
  ]
};

export const sampleProject: Project = {
  id: "sample-campus", brief: templates[0].brief, spec: sampleSpec,
  completedTasks: [0], source: "sample", createdAt: "2026-12-18T00:00:00.000Z", updatedAt: "2026-12-18T00:00:00.000Z"
};
