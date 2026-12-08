export const C = {
  hud: "#23263A",
  hud2: "#2E3250",
  pink: "#F4A6C6",
  hot: "#FF5C9A",
  ink: "#1B1D2B",
  mute: "#6B7090",
  bg: "#EEF0F7",
  panel: "#FFFFFF",
  line: "#D6D9E8",
  white: "#EEF0FA",
};

export type MissionStatus = "open" | "active" | "done" | "declined";

export type Mission = {
  id: string;
  from_id: string;
  to_id: string;
  title: string;
  note: string | null;
  place: string | null;
  category: string;
  reward: number;
  lat: number;
  lng: number;
  status: MissionStatus;
  created_at: string;
  accepted_at: string | null;
  done_at: string | null;
};

export type Profile = {
  id: string;
  display_name: string;
  invite_code: string;
  partner_id: string | null;
  push_token: string | null;
};

export const CATEGORIES: Record<string, string> = {
  coffee: "☕",
  food: "🍴",
  shop: "🛍️",
  shirt: "👕",
  home: "🏠",
  car: "🚗",
  gift: "🎁",
  heart: "💗",
};

export const PRESETS: { title: string; category: string; reward: number; note?: string }[] = [
  { title: "Bring me coffee", category: "coffee", reward: 2, note: "Iced, please" },
  { title: "Pick up dry cleaning", category: "shirt", reward: 3 },
  { title: "Grab dinner", category: "food", reward: 2 },
  { title: "Build furniture", category: "home", reward: 5 },
  { title: "Snack run", category: "shop", reward: 1 },
  { title: "Car wash", category: "car", reward: 3 },
  { title: "Surprise me", category: "gift", reward: 4 },
];

export const RANKS: [number, string][] = [
  [0, "Rookie"],
  [5, "Reliable"],
  [15, "Errand runner"],
  [30, "Certified keeper"],
  [60, "Living legend"],
];

export const rankFor = (hearts: number) => [...RANKS].reverse().find(([n]) => hearts >= n)![1];
