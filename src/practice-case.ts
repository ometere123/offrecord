// The invented company in the practice line, and its brief. Not a real company.
export const PRACTICE = {
  company: 'Harbour Exchange',
  title: 'Who sold our customer list?',
  text: 'Harbour Exchange is an invented company. In this practice case its customer list was copied and sold on 3 March.\n\nWe want to know who copied it, and how you know. A name alone is not enough. Tell us where the proof is.',
  reward: 5,
} as const;
export const practiceBrief = `${PRACTICE.title}\n${PRACTICE.text}`;
