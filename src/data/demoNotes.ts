import { DOODLES, type Doodle } from "@/tunnel/notes/doodles";
import { seeded } from "@/tunnel/random";

/** Sample notes for the demonstration wall. Written for this project; none are real visitors' notes. */
export const DEMO_NOTES: string[] = [
  "You’re doing better than you think", "Call your mom", "I moved here 3 weeks ago and today someone held the door", "breathe", "We’re all just trying to get home",
  "It gets lighter", "To the girl crying on the L: me too. We’re ok.", "HOPE", "I passed my exam!!!", "Be soft. Be loud. Be here.", "Thank you for asking how I was",
  "New York I love you, please fix the escalator", "tell them.", "I’m scared and I’m going anyway", "Te quiero abuela", "You are allowed to rest", "What if it all works out?",
  "I forgave him", "Nobody has it figured out", "Smile at one stranger today", "LOVE IS LOUDER", "I got the job!", "Dear me at 16: we made it", "Still here ♥", "Keep going",
  "I haven’t told anyone but I think I’m happy", "My daughter took her first steps this morning", "I miss who I was before", "Be the person you needed", "It’s ok to start over at 52",
  "I read every single one of these", "Whoever plays cello at 7am: you save my week", "Quit smoking. Day 1. Again.", "I don’t know what I’m doing but I’m doing it", "She said yes!!",
  "He said no and I’m still standing", "Grief is just love with nowhere to go", "Ask for help. I did.", "The rent is too high and the skyline is too pretty", "I came out to my dad. He hugged me.",
  "Somebody loves you. Statistically.", "I’m a nurse. I’m tired. Thank you for clapping.", "First day of school (I’m 34)", "Eat something today", "My stop was 20 minutes ago",
  "You can be sad and still be fun at parties", "I hope the test comes back ok", "It did!!! (see the blue one)", "To my roommate: I ate your dumplings. I’m sorry.", "Every train is somebody’s train home",
  "I learned to swim this year", "Don’t text them", "Text them", "Papá, ya llegué", "I’m not lost I’m early", "We don’t have to agree to be kind", "Listen more", "There’s room for you here",
  "I wrote a song. Nobody’s heard it. It’s good.", "If you’re reading this take one slow breath", "Therapy is expensive. This was free.", "I ran 1 mile without stopping", "Be gentle, everyone’s carrying something",
  "I paid it all off today", "I still set the table for two", "It was not your fault", "Two years in remission", "Tell the truth, even quietly", "I want to go home but I don’t know where it is",
  "My son is deaf and he LOVES the vibration of the trains", "Dance like the express is running local", "I’m proud of you. Yes, you.", "Ich vermisse dich", "Merci pour le sourire", "우리는 괜찮을 거야", "加油",
  "שלום", "سلام", "Tudo vai dar certo", "Coraggio", "I left. It was the right thing.", "I stayed. It was the right thing.", "What are you waiting for?", "Good things take the local",
  "I’m learning to like my own company", "This city broke my heart and then bought me a coffee", "Hi from Ohio", "I hope you see the ocean soon", "Anger is allowed. Then what?", "Vote", "Water your plants",
  "I’m 9 and I like your wall", "I’m 81 and I like your wall", "More art please", "Sorry I was short with you this morning", "You were right about the haircut", "Made it to Friday", "I deleted the app",
  "Nobody noticed I cut my hair so: I CUT MY HAIR", "My visa came through!", "I believe her", "I’m trying", "Be curious, not certain", "She would have loved this", "I’m glad I didn’t",
  "Small steps count", "Someone here needs to hear: leave.", "Learning English. This is my first note.", "Can’t wait to meet you, baby girl", "I am more than my worst day", "Make the call", "Go outside",
  "I’d rather be kind than right (working on it)", "My band broke up", "The band is back together", "What would you do if you weren’t afraid?", "Slow down", "See you tomorrow", "Give up your seat", "I did it for me",
];

const NAMES = "Ana, Ben, Carlos, Dee, Eli, Fatima, Grace, Hana, Ivan, Jo, Kai, Lena, Marcus, Nia, Omar, Priya, Ruth, Sam, Tomás, Uma, Vic, Wen, Yusuf, Zoe, Grandma, Dad, Mom, Papi, Nana, Coach".split(", ");
const DEEDS = ["gave me their umbrella", "returned my wallet", "let me cry on their shoulder", "carried my stroller up the stairs", "taught me to read music", "said my accent was beautiful", "waited with me", "paid for my coffee", "told me I’d be ok", "laughed at my joke", "drew on this wall", "walked me home", "gave up their seat", "noticed", "kept my secret", "drove all night", "believed me"];
const DID = ["called my sister", "didn’t cry", "cried and it was fine", "said no", "said yes", "cooked for myself", "got out of bed", "finished the book", "asked for a raise", "wore the red coat", "went the long way", "told the truth", "slept 8 hours", "started again", "let it go", "sang on the platform", "spoke up", "bought flowers for me", "made a friend"];
const FEEL = ["tired", "lonely", "hopeful", "angry", "a mess", "enough", "grateful", "nervous", "in love", "healing", "homesick", "different now", "lost", "brave", "late"];
const HOPE = ["you find your people", "it rains and then it doesn’t", "she’s ok", "we talk again", "you get the call", "the baby sleeps", "someone sings to you", "you never stop drawing", "we can all afford to stay", "you laugh today", "it was worth it", "he knows", "the world gets softer", "you get home safe"];

function pool(): string[] {
  const out = [...DEMO_NOTES];
  for (const n of NAMES) out.push(`I miss you, ${n}`, `${n} was here`, `${n}, call me`, `For ${n} ♥`);
  for (const d of DEEDS) out.push(`To whoever ${d}: thank you`, `Someone ${d} today`);
  for (const d of DID) out.push(`Today I ${d}`, `I ${d}!`);
  for (const f of FEEL) out.push(`I’m ${f} and that’s ok`, `Anyone else ${f}?`);
  for (const h of HOPE) out.push(`I hope ${h}`);
  for (const d of [1, 9, 30, 45, 60, 100, 200, 365, 500]) out.push(`${d} day${d === 1 ? "" : "s"} sober`);
  return [...new Set(out)];
}

/** Words or a quick drawing for each place on the wall, with the same words never closer than an arm's length. */
export function sampleNotes(at: { x: number; y: number }[]): { text?: string; doodle?: Doodle }[] {
  const r = seeded(33), words = pool(), out: { text?: string; doodle?: Doodle }[] = [];
  const used = new Map<string, { x: number; y: number }[]>();
  let bag: string[] = [];
  for (const p of at) {
    if (r() < 0.12) { out.push({ doodle: DOODLES[Math.floor(r() * DOODLES.length)] }); continue; }
    if (bag.length < 40) {
      const left = bag; bag = [...words]; for (let j = bag.length - 1; j > 0; j--) { const k = Math.floor(r() * (j + 1)); [bag[j], bag[k]] = [bag[k], bag[j]]; }
      bag = [...bag, ...left];
    }
    let k = bag.length - 1;
    while (k > 0 && used.get(bag[k])?.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < 1.2)) k--;
    const [text] = bag.splice(k, 1);
    used.set(text, [...(used.get(text) ?? []), p]); out.push({ text });
  }
  return out;
}
