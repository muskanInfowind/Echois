import { Prompt } from '@/types/database'

export const MOCK_PROMPTS: Prompt[] = [
  // reflection
  { id: 'p1',  body: 'What made you smile today?', category: 'reflection', tier: 'free' },
  { id: 'p2',  body: 'Describe a moment you want to remember forever.', category: 'reflection', tier: 'free' },
  { id: 'p4',  body: "What's the best thing about this season of life?", category: 'reflection', tier: 'free' },
  { id: 'p5',  body: 'Capture something ordinary that feels extraordinary.', category: 'reflection', tier: 'free' },
  { id: 'p6',  body: 'What did today teach you that yesterday couldn\'t?', category: 'reflection', tier: 'free' },
  { id: 'p7',  body: 'What are you quietly proud of right now?', category: 'reflection', tier: 'free' },
  // family
  { id: 'p3',  body: "What did your child do today that surprised you?", category: 'family', tier: 'free' },
  { id: 'p8',  body: 'Write down something your child said that you never want to forget.', category: 'family', tier: 'free' },
  { id: 'p9',  body: 'What does a normal Tuesday at home actually look like?', category: 'family', tier: 'free' },
  { id: 'p10', body: 'Describe a moment of connection with someone you love this week.', category: 'family', tier: 'free' },
  { id: 'p11', body: 'What is something small your family does that you hope your kids remember?', category: 'family', tier: 'plus' },
  // gratitude
  { id: 'p12', body: 'Name three things in your life right now that you take for granted.', category: 'gratitude', tier: 'free' },
  { id: 'p13', body: 'Who helped you recently, and did you tell them?', category: 'gratitude', tier: 'free' },
  { id: 'p14', body: 'What about today — just today — deserves a thank you?', category: 'gratitude', tier: 'free' },
  // milestone
  { id: 'p15', body: 'What did you accomplish this week that you almost gave up on?', category: 'milestone', tier: 'free' },
  { id: 'p16', body: 'Describe the first time — first step, first word, first day.', category: 'milestone', tier: 'free' },
  { id: 'p17', body: 'What has changed in the last year that you didn\'t expect?', category: 'milestone', tier: 'plus' },
  // today
  { id: 'p18', body: 'Describe your morning in one paragraph — sights, sounds, feelings.', category: 'today', tier: 'free' },
  { id: 'p19', body: 'What did you eat, where, and with whom? Paint the scene.', category: 'today', tier: 'free' },
  { id: 'p20', body: 'What was the last thing that made you laugh out loud?', category: 'today', tier: 'free' },
  // creative
  { id: 'p21', body: 'Write this memory from the perspective of someone else in the room.', category: 'creative', tier: 'plus' },
  { id: 'p22', body: 'If this moment were a photograph, what would the caption be?', category: 'creative', tier: 'plus' },
  { id: 'p23', body: 'Describe the smell of a place you love.', category: 'creative', tier: 'plus' },
]
