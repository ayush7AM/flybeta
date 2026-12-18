// ── Approved Vision videos ──────────────────────────────────────────────
// One short, hand-picked video per level for learners aged 10–13.
// Every video was checked on YouTube (Oct 2026): it exists, allows embedding,
// has captions (needed by Synapse) and is marked family-safe.
//
// Lessons show a video with <watch id="VIDEO_ID"></watch>. The server only
// lets Synapse quiz videos that appear in a lesson that way, so to add or
// swap a video: update this list AND the <watch> tag in the level's JSON.

const VIDEOS = [
  // ── AI & Machine Learning ─────────────────────────────────────────────
  { id: 'OeU5m6vRyCk', track: 'ai', level: 1, title: 'AI: What is Machine Learning?', channel: 'Code.org', seconds: 176 },
  { id: 'x2mRoFNm22g', track: 'ai', level: 2, title: 'AI: Training Data & Bias', channel: 'Code.org', seconds: 160 },
  { id: 'JrXazCEACVo', track: 'ai', level: 3, title: 'How Neural Networks Work', channel: 'Code.org', seconds: 304 },
  { id: '2hXG8v8p0KM', track: 'ai', level: 4, title: 'How Computer Vision Works', channel: 'Code.org', seconds: 384 },
  { id: 'X-AWdfSFCHQ', track: 'ai', level: 5, title: 'How Chatbots and Large Language Models Work', channel: 'Code.org', seconds: 441 },
  { id: 'LVV_93mBfSU', track: 'ai', level: 6, title: 'The Internet: How Search Works', channel: 'Code.org', seconds: 312 },
  { id: 'T2qQGqZxkD0', track: 'ai', level: 7, title: 'Teachable Machine 2.0: Making AI easier for everyone', channel: 'Google', seconds: 129 },
  { id: 'X994dDnmRmY', track: 'ai', level: 8, title: 'Does AI Have Creativity and Imagination?', channel: 'Code.org', seconds: 317 },
  { id: 'tJQSyzBUAew', track: 'ai', level: 9, title: 'Ethics & AI: Equal Access and Algorithmic Bias', channel: 'Code.org', seconds: 204 },

  // ── Cloud Computing ───────────────────────────────────────────────────
  { id: 'z8y_eTP9Js0', track: 'cloud', level: 1, title: 'What is Cloud Storage?', channel: 'Tynker', seconds: 326 },
  { id: 'AYdF7b3nMto', track: 'cloud', level: 2, title: 'The Internet: Packets, Routing & Reliability', channel: 'Code.org', seconds: 385 },
  { id: 'USCBCmwMCDA', track: 'cloud', level: 3, title: 'How Computers Work: Binary & Data', channel: 'Code.org', seconds: 359 },
  { id: 'zDAYZU4A3w0', track: 'cloud', level: 4, title: 'Google Data Center 360° Tour', channel: 'Google Cloud Tech', seconds: 508 },
  { id: 'kBXQZMmiA4s', track: 'cloud', level: 5, title: 'The Internet: HTTP & HTML', channel: 'Code.org', seconds: 427 },
  { id: 'ZhEf7e4kopM', track: 'cloud', level: 6, title: 'The Internet: Wires, Cables & Wifi', channel: 'Code.org', seconds: 401 },
  { id: 'qLMIK5YVgfA', track: 'cloud', level: 7, title: 'How Not To Get Hacked: Passwords', channel: 'Code.org', seconds: 110 },
  { id: '6hfOvs8pY1k', track: 'cloud', level: 8, title: "What's an algorithm?", channel: 'TED-Ed', seconds: 297 },
  { id: 'z3Y-gsBKChc', track: 'cloud', level: 9, title: 'Why are AI data centers using so much electricity?', channel: 'TED-Ed', seconds: 396 },

  // ── Data Science ──────────────────────────────────────────────────────
  { id: 'V_MHbCQIAnA', track: 'data', level: 1, title: 'What is Data?', channel: 'Tynker', seconds: 169 },
  { id: 'zF_dBk8EPDk', track: 'data', level: 2, title: 'Data! (Mini Math Movies)', channel: 'Scratch Garden', seconds: 492 },
  { id: 'n34OnLnKzIg', track: 'data', level: 3, title: 'Writing Good Survey Questions', channel: "Dr Nic's Maths and Stats", seconds: 207 },
  { id: 'kiQ6MUQZHSs', track: 'data', level: 4, title: 'Reading bar graphs', channel: 'Khan Academy', seconds: 179 },
  { id: 'h8EYEJ32oQ8', track: 'data', level: 5, title: 'Statistics intro: Mean, median, and mode', channel: 'Khan Academy', seconds: 533 },
  { id: '36v2EXZRzUE', track: 'data', level: 7, title: 'Reading line graphs', channel: 'Khan Academy', seconds: 140 },
  { id: 'E91bGT9BjYk', track: 'data', level: 9, title: 'How to spot a misleading graph', channel: 'TED-Ed', seconds: 250 },
];

export const TRACKS = [
  { slug: 'ai', name: 'AI & Machine Learning', color: 'var(--color-violet)' },
  { slug: 'cloud', name: 'Cloud Computing', color: 'var(--color-cobalt)' },
  { slug: 'data', name: 'Data Science', color: 'var(--color-emerald)' },
];

/** Privacy-enhanced YouTube player: no tracking cookies until the video plays. */
export const embedUrl = (id) => `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`;

export const thumbnailUrl = (id) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

export const formatLength = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export const getVideoById = (id) => VIDEOS.find((v) => v.id === id);

export const getVideosByTrack = (slug) =>
  VIDEOS.filter((v) => v.track === slug).sort((a, b) => a.level - b.level);

/** Highest level this learner can open in a track (guests: Level 1 only). */
export const highestUnlocked = (user, slug) =>
  user?.domain_progress?.find((p) => p.domain_name === slug)?.highest_unlocked_level || 1;

export default VIDEOS;
