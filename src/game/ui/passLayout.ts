// Where the password card sits. On a touch screen the keyboard opens with it and covers the lower part of the
// picture: on an iPad held sideways only about the top 300 units of 720 stay in sight. So there the card goes to the
// very top and is drawn smaller, or she cannot see what she types or why it was not taken.

export interface PassLayout {
  top: number;
  height: number;
  /** the tops of the name, the question and the message, and the middle and half height of the letter boxes */
  head: number;
  sub: number;
  boxMid: number;
  boxHalf: number;
  msg: number;
  /** the line that says what to type; on touch it shares the message's place */
  help: number;
}

/** The lowest unit that the keyboard leaves in sight, with some room to spare. */
export const KEYBOARD_TOP = 280;

export function passLayout(touch: boolean): PassLayout {
  if (!touch) return { top: 260, height: 520, head: 290, sub: 370, boxMid: 500, boxHalf: 60, msg: 580, help: 680 };
  return { top: 4, height: 270, head: 12, sub: 78, boxMid: 170, boxHalf: 44, msg: 224, help: 224 };
}
