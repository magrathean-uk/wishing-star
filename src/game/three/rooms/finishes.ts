/** The cutaways share a construction grid. Choose paint, joinery and floor
 * by address, including the landing between the two lighthouse stairs. */
export type Floor =
  | { style: 'boards'; stain: number }
  | { style: 'squares' | 'diamonds' | 'octagons'; light: number; dark: number; inset: number; size: number };

export interface Finish {
  paper: number;
  cloth: number;
  dark: number;
  walnut: number;
  pine: number;
  edge: number;
  floor?: Floor;
  sky?: boolean;
}
const cottage: Finish = {
  paper: 0xd9ac78,
  cloth: 0x8c2e32,
  dark: 0x422720,
  walnut: 0x73402c,
  pine: 0x945e3c,
  edge: 0xb68551,
};
const boards = (stain: number): Floor => ({ style: 'boards', stain });
const deck: Finish = {
  paper: 0xf4f4e7,
  cloth: 0xb44232,
  dark: 0x172f44,
  walnut: 0x31556c,
  pine: 0x567f94,
  edge: 0xf7d697,
  floor: boards(0xb48460),
  sky: true,
};
const port: Finish = {
  ...deck,
  floor: { style: 'octagons', light: 0x74939d, dark: 0x688491, inset: 0xe1bb71, size: 0.614 },
};
const den: Finish = {
  ...cottage,
  paper: 0xbd935a,
  cloth: 0x35635e,
  walnut: 0x6b3723,
  pine: 0x995030,
  edge: 0xe5b962,
  floor: boards(0xad7849),
};
const cafe: Finish = {
  paper: 0xf5debb,
  cloth: 0xab3037,
  dark: 0x562424,
  walnut: 0x953738,
  pine: 0xd06d4c,
  edge: 0xffdd8d,
  floor: { style: 'diamonds', light: 0xd7bd91, dark: 0xa45d4d, inset: 0x7e4641, size: 0.537 },
};
const mill: Finish = {
  ...den,
  paper: 0xe1c398,
  cloth: 0x94453a,
  walnut: 0x743827,
  dark: 0x46251d,
  floor: boards(0x876751),
};
const finishes: Record<string, Finish> = {
  cottage,
  green_in: {
    paper: 0xa6d4b4,
    cloth: 0x226458,
    dark: 0x153e39,
    walnut: 0x1d604f,
    pine: 0x529881,
    edge: 0xb4d49a,
    sky: true,
    floor: { style: 'octagons', light: 0xc39870, dark: 0xc48d62, inset: 0x24736d, size: 0.486 },
  },
  lighthouse_in: port,
  keeper_in: { ...port, paper: 0xd9e7df, floor: boards(0x94745c) },
  lamp_in: { ...port, floor: { style: 'squares', light: 0x668594, dark: 0x627888, inset: 0xe1bb71, size: 0.64 } },
  lookout_in: { ...deck, walnut: 0x80452c, pine: 0xa66837, cloth: 0x416c73 },
  beacon_in: deck,
  tree_in: { ...den, sky: true },
  cafe_in: cafe,
  vh1_in: {
    ...cafe,
    cloth: 0x2b6c66,
    dark: 0x233f3c,
    walnut: 0x347069,
    pine: 0x649688,
    floor: { style: 'squares', light: 0xd5ba8a, dark: 0x7d9488, inset: 0x4c675b, size: 0.549 },
  },
  school_in: {
    ...deck,
    sky: false,
    paper: 0xf4d9a8,
    cloth: 0x14756e,
    dark: 0x153731,
    walnut: 0x286461,
    pine: 0x469081,
    floor: boards(0xc59966),
  },
  post_in: {
    ...cafe,
    dark: 0x273b4f,
    cloth: 0x95333d,
    pine: 0x485e71,
    walnut: 0x812632,
    floor: { style: 'octagons', light: 0xc2a180, dark: 0xb79a78, inset: 0x7f2f38, size: 0.601 },
  },
  mill_in: mill,
  vh3_in: { ...mill, paper: 0xc26646, pine: 0xb26541, floor: boards(0xae8152) },
  workshop_in: {
    ...mill,
    paper: 0x988572,
    dark: 0x31292b,
    walnut: 0x50504a,
    pine: 0x38615f,
    edge: 0xb78a48,
    cloth: 0x3b766e,
    floor: boards(0x896243),
  },
  vh4_in: {
    ...mill,
    paper: 0x9e998f,
    dark: 0x38373d,
    walnut: 0x494c53,
    pine: 0x767370,
    edge: 0xbcaa88,
    cloth: 0x375c76,
    floor: undefined,
  },
  village_in: { ...den, paper: 0xdfbc85, walnut: 0x446049, pine: 0x798549, cloth: 0x336455 },
  heeler_in: {
    ...deck,
    sky: false,
    paper: 0xadd9e5,
    walnut: 0x44718a,
    pine: 0x729caa,
    cloth: 0x397697,
    floor: boards(0xd1b38c),
  },
  peppa_in: { ...cafe, paper: 0xffdb96, walnut: 0xb54f5d, pine: 0xd88679, cloth: 0xbe405c, floor: boards(0xe2b188) },
  bing_in: { ...den, paper: 0xdbdc9a, walnut: 0x3b7463, pine: 0x78a470, cloth: 0x2a726b, floor: boards(0xc19668) },
  nook_in: { ...cottage, paper: 0x235064, cloth: 0x9e4146, walnut: 0x57392e, floor: boards(0x775043) },
  doll_in: {
    ...cafe,
    paper: 0xf8d5d8,
    dark: 0x6c394a,
    walnut: 0xa6496e,
    pine: 0xd08290,
    edge: 0xffecb5,
    cloth: 0xad4e71,
    floor: boards(0xd3a285),
  },
};
export function finish(id: string): Finish {
  return finishes[id] ?? cottage;
}
