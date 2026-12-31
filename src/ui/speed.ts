// How fast the screen plays. Only a replay changes it.
let speed = 1;

export const setSpeed = (times: number) => void (speed = times);

/** A time at this speed. */
export const paced = (ms: number) => ms / speed;
