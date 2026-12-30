import { SPEAKERS, type Area } from '../api/src/seed/data/speakers';
import { TEAM } from '../api/src/seed/data/site';

// Original 128px portraits from https://randomuser.me/api/portraits/{group}/{number}.jpg
export const portraits = [40, 41, 42, 43, 44, 46, 47, 48, 49, 50].flatMap((n) =>
  ['women', 'men'].map((group) => 'portraits/' + group + '-' + n + '.jpg'),
);
const guests: [string, Area, string, string, string][] = [
  [
    'Ayu Safira',
    'cv',
    'coral reef mapping',
    'removing the blue cast from diver footage',
    'a waterproof field notebook',
  ],
  [
    'Dimas Lazuardi',
    'sys',
    'edge computing',
    'a delay simulator for island networks',
    'building radios',
  ],
  [
    'Naomi Chen',
    'hci',
    'inclusive navigation',
    'testing tactile maps with first year students',
    'the longest walk across campus',
  ],
  [
    'Haris Iskandar',
    'edu',
    'classroom technology',
    'a physics lab that fits in a backpack',
    'learning optics with soap bubbles',
  ],
  [
    'Dina Amalia',
    'ml',
    'food supply forecasting',
    'measuring how harvest estimates change after rain',
    'market day in Bogor',
  ],
  [
    'Ryo Hayashi',
    'robo',
    'soft grippers',
    'picking fruit without bruising it',
    'folding an origami actuator',
  ],
  [
    'Mei Lin Tan',
    'nlp',
    'oral histories',
    'transcribing interviews in multilingual households',
    'family recipe archives',
  ],
  [
    'Rizky Mahendra',
    'data',
    'transit data',
    'identifying missed bus connections from ticket scans',
    'night routes through Jakarta',
  ],
  [
    'Nia Mulyani',
    'bio',
    'birdsong',
    'separating dawn calls from motorcycle noise',
    'where to hear a kingfisher',
  ],
  [
    'Kei Yamada',
    'net',
    'community networks',
    'routing messages between ferries',
    'maps drawn by hand',
  ],
  [
    'Sari Pertiwi',
    'sus',
    'urban shade',
    'tracking pavement temperature under different trees',
    'the coolest street in Depok',
  ],
  [
    'Reza Anwar',
    'hci',
    'music interfaces',
    'testing a gesture controlled metronome',
    'playing in a campus band',
  ],
];
guests.forEach(([fullName, area, focus, now, fun], i) => {
  const nickname = fullName.split(' ')[0];
  SPEAKERS.push({
    key: 'guest' + i,
    fullName,
    nickname,
    gender: i % 2 ? 'male' : 'female',
    headline: 'Research fellow in ' + focus,
    org: ['Universitas Indonesia', 'MGM Laboratory', 'NUS', 'Institut Teknologi Bandung'][i % 4],
    position: 'Research fellow',
    areas: [area],
    weight: 1.3,
    focus,
    now,
    before: nickname + ' joined the seminar after a student workshop on ' + focus + '.',
    fun: 'Ask about ' + fun + '.',
    ask: [now, focus, fun],
    links: [],
    handle: 'guest' + i,
  });
});
const crew = [
  [
    'Tania Dewi',
    'Livestream producer',
    'Directs the multicamera feed and keeps a spare cable in every bag.',
  ],
  ['Bima Santoso', 'Sound engineer', 'Checks every microphone before the first coffee is poured.'],
  ['Leila Anjani', 'Photographer', 'Collects portraits and candid moments for the Friday archive.'],
  [
    'Arif Setiawan',
    'Room coordinator',
    'Makes sure the room opens on time and the front row fills up.',
  ],
  [
    'Rina Azizah',
    'Student host',
    'Welcomes first time visitors and gathers questions from the back row.',
  ],
  ['Aditya Yusuf', 'Video editor', 'Turns the afternoon recording into chapters for the archive.'],
  [
    'Putri Larasati',
    'Accessibility coordinator',
    'Tests captions and helps visitors plan their trip to campus.',
  ],
  [
    'Ivan Prakoso',
    'Publications editor',
    'Checks citations and tracks down open copies of the papers.',
  ],
];
crew.forEach(([name, role, bio], i) =>
  TEAM.push({ name, role, bio, links: [], portrait: portraits[guests.length + i] }),
);
