/** Commission orders: fictional customers, constraints and fees, all derived from the order seed. */
import { mulberry32 } from '../util/prng';
import { generatePuzzle, type Generated } from './generator';
import type { OrderSeed } from './store';

interface Customer {
  who: string;
  item: string;
  line: string;
}

const CUSTOMERS: readonly Customer[] = [
  { who: 'Mrs. Hale', item: 'Shelf bracket', line: 'A shelf bracket for Mrs. Hale’s kitchen.' },
  { who: 'Mr. Okafor', item: 'Window sill', line: 'A new sill for Mr. Okafor’s bakery window.' },
  { who: 'The Lindqvists', item: 'Step stool', line: 'A little step for the Lindqvists’ youngest.' },
  { who: 'Priya', item: 'Plant stand', line: 'A stand for Priya’s fern. It’s getting tall.' },
  { who: 'Old Tom', item: 'Boat wedge', line: 'A wedge to steady Old Tom’s rowing boat.' },
  { who: 'Ms. Duarte', item: 'Picture frame', line: 'A frame for Ms. Duarte’s grandmother’s photo.' },
  { who: 'The Chens', item: 'Door stop', line: 'A door stop for the Chens’ draughty hallway.' },
  { who: 'Mr. Abernathy', item: 'Chess board tile', line: 'A spare tile for Mr. Abernathy’s chess set.' },
  { who: 'Nadia', item: 'Birdhouse roof', line: 'A roof for the birdhouse Nadia is building.' },
  { who: 'Mrs. Petrov', item: 'Cutting board', line: 'A small board for Mrs. Petrov’s market stall.' },
  { who: 'Dr. Mbeki', item: 'Book end', line: 'A book end for Dr. Mbeki’s crowded study.' },
  { who: 'The Ferris twins', item: 'Toy ramp', line: 'A ramp for the Ferris twins’ toy cars.' },
];

type Constraint = 'none' | 'par' | 'zerowaste';

export interface Order {
  seed: number;
  customer: Customer;
  difficulty: number;
  constraint: Constraint;
  puzzle: Generated;
}

export const CONSTRAINT_TEXT: Record<Constraint, string> = {
  none: '',
  par: 'Use no more cuts than par',
  zerowaste: 'Zero waste: use every piece',
};

/** Pure: the same order seed always yields the same puzzle, customer and constraint. */
export function makeOrder({ seed, difficulty }: OrderSeed): Order {
  const customer = CUSTOMERS[seed % CUSTOMERS.length];
  const puzzle = generatePuzzle(seed, difficulty, { name: customer.item, id: `commission-${seed}` });
  const r = mulberry32(seed ^ 0x9e3779b9);
  const roll = r();
  const constraint: Constraint = puzzle.zeroWaste && roll < 0.6 ? 'zerowaste' : roll < 0.4 ? 'par' : 'none';
  return { seed, customer, difficulty, constraint, puzzle };
}

/** Whether a finished level honours the order's constraint. */
export function constraintMet(order: Order, cuts: number, wasteArea: number): boolean {
  if (order.constraint === 'par') return cuts <= order.puzzle.level.parCuts;
  if (order.constraint === 'zerowaste') return wasteArea < 1e-6;
  return true;
}
