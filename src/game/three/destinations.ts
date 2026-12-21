import { hasSet } from '../show/album.ts';
import { games, journeys, outings, type Visit } from '../viewMode.ts';

// The grid reads down each column. Keeping the destination alongside the
// label makes the preview, pointer and keyboard all open the same trip.
export type Page = 'visits' | 'places' | 'games';
type Choice = { label: string; visit?: Visit; next?: Page };

const cards: Record<Visit, [string, string]> = {
  bridge: ['Mend the bridge', 'Lay the planks and cross the river'],
  forest: ['The lantern wood', 'Clear the path with your bow'],
  train: ['A steam train ride', 'Ride the railway through the snow'],
  square: ['The Great Tree', hasSet() ? 'Pause → HUNTR/X concert' : 'Open a present under the lights'],
  home: ['Home Meadow', 'Head inside your snowy cottage'],
  fishing: ['Go fishing', 'Wait for the float to dip'],
  build: ['Furnish the cottage', 'Make a cosy room of your own'],
  falls: ['The secret cave', 'Step behind the waterfall'],
  mine: ['Down the mine', 'Swing your pickaxe at the ore'],
  playground: ['The playground', 'Hop on the swing with a friend'],
  cavern: ['The spider rider', 'Dodge the webs and take aim'],
  hall: ['The King’s Hall', 'Dodge the King’s attacks'],
  lighthouse: ['The lighthouse', 'Light the lamp above the sea'],
  greenhouse: ['The greenhouse', 'Plant a seed and watch it grow'],
  school: ['School quiz', 'Try the puzzles on the blackboard'],
  cafe: ['Tea at the café', 'Buy a biscuit and take a seat'],
  lookout: ['The lookout', 'Look through the telescope'],
  workshop: ['The workshop', 'Forge an iron sword'],
  trail: ['The web trail', 'Cut the webs and find your friend'],
  crater: ['Creeper Crater', 'Mine gold between the rocks'],
  treehouse: ['Koala treehouse', 'Build a home in the branches'],
  mill: ['Mend the mill', 'Get the sails turning again'],
  treasure: ['Treasure Island', 'Take the boat and dig at the cross'],
  fireworks: ['Fireworks', 'Help the King light up the sky'],
  keepy: ['Keepy Uppy', 'Keep the balloon in the air'],
  puddles: ['Puddle jump', 'Time your jumps and splash down'],
  hide: ['Hide and seek', 'Find your friends in the garden'],
  race: ['Cross-country race', 'Race round the pond'],
  claw: ['Claw machine', 'Line up the claw to win a toy'],
  snowball: ['Snowball fight', 'Dodge and throw snowballs'],
  minecart: ['Minecart ride', 'Collect gems and dodge the rocks'],
  targets: ['Archery', 'Aim for the golden targets'],
};

function grid(ids: readonly Visit[], next: Page, label: string): Choice[] {
  const rows: Choice[] = ids.map((visit) => ({ label: cards[visit][0], visit }));
  rows.splice(ids.length / 2, 0, { label, next });
  rows.push({ label: 'Back' });
  return rows;
}
export const pages = {
  visits: grid(journeys, 'places', 'More places'),
  places: grid(outings, 'visits', 'Previous page'),
  games: grid(games, 'visits', 'Explore the island'),
};
export function preview(page: Page, index: number): { visit: Visit; hint: string } | null {
  const choice = pages[page][index];
  if (choice?.visit) return { visit: choice.visit, hint: cards[choice.visit][1] };
  if (choice?.next === 'places') return { visit: 'fireworks', hint: '12 more places to explore' };
  if (choice?.next === 'visits') return { visit: 'bridge', hint: 'Visit the bridge and beyond' };
  return null;
}
