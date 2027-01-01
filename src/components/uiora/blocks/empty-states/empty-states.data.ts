export type EmptyStateScene = {
  id: string;
  label: string;
  title: string;
  description: string;
  action: string;
  status: string;
  illustrationLabel: string;
  paths: [string, string, string, string];
};

export const emptyStateScenes: EmptyStateScene[] = [
  {
    id: "no-results",
    label: "No results",
    title: "No results for “Q3 roadmap”",
    description: "Two filters are on: owner is Emma Collins and status is archived.",
    action: "Clear filters",
    status: "Filters cleared. Showing all roadmap documents.",
    illustrationLabel: "A document search with an empty magnified page",
    paths: [
      "M82 54 H244 Q266 54 266 76 V172 Q266 194 244 194 H82 Q60 194 60 172 V76 Q60 54 82 54 Z",
      "M76 42 H238 Q260 42 260 64 V164 Q260 186 238 186 H76 Q54 186 54 164 V64 Q54 42 76 42 Z",
      "M194 96 A28 28 0 1 1 194 152 A28 28 0 1 1 194 96 M216 148 L244 176",
      "M78 82 H184 M78 112 H222 M78 142 H194",
    ],
  },
  {
    id: "offline",
    label: "Offline",
    title: "You are offline",
    description: "Edits are saved on this device and sync when the connection returns.",
    action: "Try again",
    status: "Still offline. Your edits remain saved on this device.",
    illustrationLabel: "A cloud with a disconnected line above a saved document",
    paths: [
      "M80 56 H246 Q268 56 268 78 V170 Q268 192 246 192 H80 Q58 192 58 170 V78 Q58 56 80 56 Z",
      "M76 44 H240 Q262 44 262 66 V162 Q262 184 240 184 H76 Q54 184 54 162 V66 Q54 44 76 44 Z",
      "M118 82 A26 26 0 0 1 166 66 A24 24 0 0 1 207 80 A20 20 0 0 1 204 120 H126 A22 22 0 0 1 118 82 M178 134 L194 150 M194 134 L178 150",
      "M78 84 H96 M78 112 H128 M78 142 H104",
    ],
  },
  {
    id: "caught-up",
    label: "Caught up",
    title: "All caught up",
    description: "You have read every message in Inbox. New mail lands here first.",
    action: "Check for mail",
    status: "Checking for new mail. You're still caught up.",
    illustrationLabel: "An open inbox tray with a check mark",
    paths: [
      "M60 166 H300 Q318 166 318 184 V204 Q318 216 306 216 H54 Q42 216 42 204 V184 Q42 166 60 166 Z",
      "M78 52 H242 Q264 52 264 74 V164 H56 V74 Q56 52 78 52 Z",
      "M132 104 L162 134 L224 72",
      "M78 84 H182 M78 114 H144",
    ],
  },
  {
    id: "not-found",
    label: "Not found",
    title: "Page not found",
    description: "The link to /projects/atlas-2023 is broken, or the page has moved.",
    action: "Find the page",
    status: "Search opened. Find the page from your workspace.",
    illustrationLabel: "A torn document with a missing page corner",
    paths: [
      "M84 54 H238 L262 80 V172 Q262 194 240 194 H84 Q62 194 62 172 V76 Q62 54 84 54 Z",
      "M78 44 H220 L254 80 V162 Q254 184 232 184 H78 Q56 184 56 162 V66 Q56 44 78 44 Z",
      "M220 44 V78 Q220 82 224 82 H254",
      "M82 108 H182 M82 138 H160 M82 158 H132",
    ],
  },
];
