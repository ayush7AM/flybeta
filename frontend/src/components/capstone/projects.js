/**
 * Level 10 capstone projects, per track.
 *
 * The project form shows these choices and questions; the answers are sent to
 * POST /api/v1/capstone/ and reviewed by Beta (the AI) with "2 stars and a wish".
 * Keep question ids stable — they are stored with each submission.
 */
export const MIN_ANSWER = 40;   // characters: enough to show real thinking
export const MAX_ANSWER = 800;
export const MAX_TITLE = 80;

export const CAPSTONE_PROJECTS = {
  ai: {
    badge: 'AI Builder',
    projects: [
      { id: 'recycling', emoji: '♻️', label: 'Recycling Sorter' },
      { id: 'rps', emoji: '✊', label: 'Rock-Paper-Scissors Referee' },
      { id: 'pet', emoji: '🐾', label: 'Pet Spotter' },
      { id: 'own', emoji: '💡', label: 'My own idea' },
    ],
    questions: [
      { id: 'what', label: 'What does your AI recognise, and what are its classes?', example: 'My AI sorts recycling. Its classes are can, bottle, paper and nothing.' },
      { id: 'data', label: 'How did you collect your examples, and how did you add variety?', example: 'I recorded about 60 examples per class, in daylight and lamplight, from different angles.' },
      { id: 'test', label: 'How did you test it? What went wrong, and what did you change?', example: 'It mixed up cans and bottles in dim light. I added darker examples and my score went from 21/30 to 27/30.' },
      { id: 'impact', label: 'Who could your AI help, and how would you make it fair and safe?', example: 'It could help my family recycle. I would record lots of different hands so it works for everyone.' },
    ],
  },
  cloud: {
    badge: 'Cloud Architect',
    projects: [
      { id: 'webpage', emoji: '🌐', label: 'My Web Page Plan' },
      { id: 'backup', emoji: '🛟', label: 'Family Backup & Safety Plan' },
      { id: 'automation', emoji: '🤖', label: 'Smart Home Automation' },
      { id: 'own', emoji: '💡', label: 'My own idea' },
    ],
    questions: [
      { id: 'what', label: 'What did you design, and who is it for?', example: 'I planned a web page about sea turtles for kids in my class.' },
      { id: 'cloud', label: 'Which cloud ideas does it use, and how?', example: 'The page lives on a server. DNS finds its address, and a CDN keeps copies near visitors so it loads fast.' },
      { id: 'safety', label: 'How does your design keep people and their data safe?', example: 'The admin account uses a long passphrase and two-step login, and the photo album is shared as view only.' },
      { id: 'next', label: 'What could go wrong, and what would you improve next?', example: 'If lots of people visit at once it could crash, so I would add more servers and a load balancer.' },
    ],
  },
  data: {
    badge: 'Data Detective',
    projects: [
      { id: 'survey', emoji: '📋', label: 'The Class Survey' },
      { id: 'tracker', emoji: '🌱', label: 'The One-Week Tracker' },
      { id: 'traps', emoji: '🪤', label: 'The Trap Hunter Report' },
      { id: 'own', emoji: '💡', label: 'My own idea' },
    ],
    questions: [
      { id: 'question', label: 'What question did you investigate?', example: 'What is the most popular after-school activity in my class?' },
      { id: 'collect', label: 'How did you collect and clean your data? How many people or measurements?', example: 'I asked 18 classmates with a fair question and a tally chart. I fixed 2 spellings and removed 1 duplicate.' },
      { id: 'found', label: 'What did you find? Use real numbers and describe your chart.', example: 'My bar chart shows 8 out of 18 chose sports, 5 chose art and 5 chose gaming.' },
      { id: 'traps', label: 'What might fool someone here, and what would you check next?', example: 'I only asked one class, so it might not be true for the whole school. Next I would ask other years too.' },
    ],
  },
};
