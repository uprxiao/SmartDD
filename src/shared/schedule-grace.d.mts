export type ScheduleGrace=0|10|60|180|300|480|720;
export const scheduleGraceOptions:readonly (readonly [ScheduleGrace,string])[];
export const scheduleGraceValues:readonly ScheduleGrace[];
export const defaultScheduleGrace:60;
